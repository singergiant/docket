import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const VALID_STATUSES = ['todo', 'in_progress', 'in_review', 'done', 'blocked'];
export const VALID_PRIORITIES = ['urgent', 'high', 'medium', 'low'];
export const VALID_TYPES = ['feature', 'bug', 'task', 'idea'];
export const VALID_SPRINT_STATUSES = ['planned', 'active', 'completed'];
export const MAX_TITLE_LENGTH = 140;

export function normalizeItemType(raw, fallback = 'feature') {
  if (!raw) return fallback;
  const s = String(raw).toLowerCase().trim();
  if (s === 'chore') return 'task';
  return VALID_TYPES.includes(s) ? s : fallback;
}

export const PROJECT_COLORS = [
  '#6366f1', // indigo
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#8b5cf6', // violet
  '#f97316', // orange
  '#ef4444', // rose/red
  '#3b82f6', // blue
  '#14b8a6', // teal
];

let db;
let uploadsDir = '/data/uploads';

const ALLOWED_IMAGE_MIMES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
};

const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;

export function getUploadsDir() {
  return uploadsDir;
}

export function getDb() {
  if (!db) {
    throw new Error('Database not initialized');
  }
  return db;
}

export function nowIso() {
  return new Date().toISOString();
}

export function newId() {
  return crypto.randomUUID();
}

export function normalizeRepo(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw.trim().toLowerCase();
  if (!s) return '';
  // Strip protocol, ssh git@, trailing .git, trailing slashes
  s = s.replace(/^https?:\/\//, '');
  s = s.replace(/^ssh:\/\//, '');
  s = s.replace(/^git@([^:]+):/, '$1/');
  s = s.replace(/\.git$/, '');
  s = s.replace(/\/+$/, '');
  return s;
}

export function normalizePath(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw.trim();
  if (!s) return '';
  s = s.replace(/\\/g, '/').replace(/\/+$/, '');
  return s || '/';
}

export function sanitizeProjectKey(raw, fallbackName = 'PROJ') {
  const source = (raw || fallbackName || 'PROJ').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const trimmed = source.slice(0, 8);
  return trimmed.length >= 2 ? trimmed : (trimmed + 'PR').slice(0, 4);
}

export function initDb(dbPath) {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });
  uploadsDir = path.join(dir, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      key TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#6366f1',
      icon TEXT NOT NULL DEFAULT 'folder',
      t3_project_id TEXT NOT NULL DEFAULT '',
      workspace_path TEXT NOT NULL DEFAULT '',
      repo_identity TEXT NOT NULL DEFAULT '',
      device TEXT NOT NULL DEFAULT '',
      aliases TEXT NOT NULL DEFAULT '[]',
      next_item_number INTEGER NOT NULL DEFAULT 1,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sprints (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      goal TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'planned',
      position INTEGER NOT NULL DEFAULT 0,
      started_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      sprint_id TEXT REFERENCES sprints(id) ON DELETE SET NULL,
      item_key TEXT UNIQUE NOT NULL,
      number INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      checklist TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'todo',
      priority TEXT NOT NULL DEFAULT 'medium',
      type TEXT NOT NULL DEFAULT 'feature',
      labels TEXT NOT NULL DEFAULT '[]',
      position REAL NOT NULL DEFAULT 1000,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      author TEXT NOT NULL DEFAULT 'user',
      author_type TEXT NOT NULL DEFAULT 'human',
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sprints_project ON sprints(project_id, position);
    CREATE INDEX IF NOT EXISTS idx_items_project ON items(project_id, sprint_id, position);
    CREATE INDEX IF NOT EXISTS idx_items_key ON items(item_key);
    CREATE INDEX IF NOT EXISTS idx_comments_item ON comments(item_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_attachments_item ON attachments(item_id, created_at);
  `);

  // Safe migration for existing databases lacking the `device` column
  const projCols = db.prepare('PRAGMA table_info(projects)').all();
  if (!projCols.some((c) => c.name === 'device')) {
    db.exec("ALTER TABLE projects ADD COLUMN device TEXT NOT NULL DEFAULT '';");
  }
  // Project icon image (DOCK-13): stored file name in uploads/ + where it came from
  if (!projCols.some((c) => c.name === 'icon_file')) {
    db.exec("ALTER TABLE projects ADD COLUMN icon_file TEXT NOT NULL DEFAULT '';");
  }
  if (!projCols.some((c) => c.name === 'icon_source')) {
    // '' = none, 'upload' = user uploaded, 'detected' = found in workspace folder, 'none' = user removed (don't auto-detect)
    db.exec("ALTER TABLE projects ADD COLUMN icon_source TEXT NOT NULL DEFAULT '';");
  }

  // Migrate legacy 'chore' item type to 'task'
  db.exec("UPDATE items SET type = 'task' WHERE type = 'chore';");

  return db;
}

// --- Row Mappers ---

function safeJsonParse(str, fallback) {
  try {
    const parsed = JSON.parse(str);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function mapProject(row) {
  if (!row) return null;
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    color: row.color,
    icon: row.icon,
    t3_project_id: row.t3_project_id,
    workspace_path: row.workspace_path,
    repo_identity: row.repo_identity,
    device: row.device || '',
    aliases: safeJsonParse(row.aliases, []),
    next_item_number: row.next_item_number,
    archived: Boolean(row.archived),
    icon_url: row.icon_file
      ? `/api/projects/${row.id}/icon?v=${encodeURIComponent(row.icon_file)}`
      : null,
    icon_source: row.icon_file ? row.icon_source || 'upload' : '',
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapSprint(row) {
  if (!row) return null;
  return {
    id: row.id,
    project_id: row.project_id,
    name: row.name,
    goal: row.goal,
    status: row.status,
    position: row.position,
    started_at: row.started_at || null,
    completed_at: row.completed_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    project_id: row.project_id,
    sprint_id: row.sprint_id || null,
    item_key: row.item_key,
    number: row.number,
    title: row.title,
    description: row.description,
    checklist: safeJsonParse(row.checklist, []),
    status: row.status,
    priority: row.priority,
    type: row.type,
    labels: safeJsonParse(row.labels, []),
    position: row.position,
    archived: Boolean(row.archived),
    created_at: row.created_at,
    updated_at: row.updated_at,
    completed_at: row.completed_at || null,
    comment_count: row.comment_count !== undefined ? Number(row.comment_count) : undefined,
    attachment_count: row.attachment_count !== undefined ? Number(row.attachment_count) : undefined,
  };
}

export function mapAttachment(row) {
  if (!row) return null;
  return {
    id: row.id,
    item_id: row.item_id,
    filename: row.filename,
    mime_type: row.mime_type,
    size_bytes: Number(row.size_bytes || 0),
    url: `/api/attachments/${row.id}`,
    created_at: row.created_at,
  };
}

export function mapComment(row) {
  if (!row) return null;
  return {
    id: row.id,
    item_id: row.item_id,
    author: row.author,
    author_type: row.author_type,
    body: row.body,
    created_at: row.created_at,
  };
}

// --- Project Queries & Smart Agent Project Resolver ---

export function listProjects({ includeArchived = false } = {}) {
  const database = getDb();
  const rows = database
    .prepare(
      `SELECT * FROM projects ${includeArchived ? '' : 'WHERE archived = 0'} ORDER BY archived ASC, created_at ASC`
    )
    .all();

  const statsRows = database
    .prepare(
      `SELECT project_id,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done,
              SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress,
              SUM(CASE WHEN status = 'in_review' THEN 1 ELSE 0 END) AS in_review,
              SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) AS blocked,
              SUM(CASE WHEN status = 'todo' THEN 1 ELSE 0 END) AS todo,
              SUM(CASE WHEN sprint_id IS NULL AND status != 'done' THEN 1 ELSE 0 END) AS backlog_open
       FROM items
       WHERE archived = 0
       GROUP BY project_id`
    )
    .all();

  const statsMap = new Map(statsRows.map((r) => [r.project_id, r]));

  const activeSprintRows = database
    .prepare(
      `SELECT s.*,
              (SELECT COUNT(*) FROM items i WHERE i.sprint_id = s.id AND i.archived = 0) AS total_items,
              (SELECT COUNT(*) FROM items i WHERE i.sprint_id = s.id AND i.archived = 0 AND i.status = 'done') AS done_items
       FROM sprints s
       WHERE s.status = 'active'
       ORDER BY s.position ASC`
    )
    .all();

  const activeSprintMap = new Map();
  for (const sr of activeSprintRows) {
    if (!activeSprintMap.has(sr.project_id)) {
      activeSprintMap.set(sr.project_id, {
        ...mapSprint(sr),
        total_items: Number(sr.total_items || 0),
        done_items: Number(sr.done_items || 0),
      });
    }
  }

  return rows.map((row) => {
    const p = mapProject(row);
    const st = statsMap.get(p.id);
    return {
      ...p,
      stats: {
        total: Number(st?.total || 0),
        done: Number(st?.done || 0),
        in_progress: Number(st?.in_progress || 0),
        in_review: Number(st?.in_review || 0),
        blocked: Number(st?.blocked || 0),
        todo: Number(st?.todo || 0),
        backlog_open: Number(st?.backlog_open || 0),
        open: Number(st?.total || 0) - Number(st?.done || 0),
      },
      active_sprint: activeSprintMap.get(p.id) || null,
    };
  });
}

export function getProjectByIdOrKey(idOrKey) {
  if (!idOrKey) return null;
  const database = getDb();
  const row = database
    .prepare('SELECT * FROM projects WHERE id = ? OR UPPER(key) = UPPER(?) LIMIT 1')
    .get(idOrKey, idOrKey);
  return mapProject(row);
}

/**
 * Resolves which Docket project corresponds to a coding-agent session.
 * Priority:
 *  1. Exact t3_project_id match
 *  2. Exact normalized repo_identity match (works across git worktrees & clones!)
 *  3. Exact or longest-prefix workspace_path match (handles subdirectories & worktrees)
 *  4. Exact project id or key match
 *  5. Case-insensitive name or alias match
 */
export function resolveProject({
  project,
  t3_project_id,
  workspace_path,
  cwd,
  git_remote,
  repo_identity,
  name,
  key,
} = {}) {
  const all = listProjects({ includeArchived: true });
  const active = all.filter((p) => !p.archived);
  const candidates = active.length > 0 ? active : all;

  const targetT3Id = (t3_project_id || '').trim();
  const targetRepo = normalizeRepo(repo_identity || git_remote || '');
  const targetPath = normalizePath(workspace_path || cwd || '');
  const targetQuery = (project || key || name || '').trim();

  // 1. Exact T3 Project ID
  if (targetT3Id) {
    const match = candidates.find(
      (p) => p.t3_project_id && p.t3_project_id.trim() === targetT3Id
    );
    if (match) return { project: match, matched_by: 't3_project_id', confidence: 'exact' };
  }

  // 2. Normalized Git repo identity
  if (targetRepo) {
    const match = candidates.find(
      (p) => p.repo_identity && normalizeRepo(p.repo_identity) === targetRepo
    );
    if (match) return { project: match, matched_by: 'repo_identity', confidence: 'exact' };
  }

  // 3. Project ID or Key directly supplied
  if (targetQuery) {
    const byIdOrKey = candidates.find(
      (p) => p.id === targetQuery || p.key.toUpperCase() === targetQuery.toUpperCase()
    );
    if (byIdOrKey) return { project: byIdOrKey, matched_by: 'id_or_key', confidence: 'exact' };
  }

  // 4. Workspace path exact or longest prefix match (so /home/me/app beats /home/me)
  if (targetPath) {
    const isWinPath = (s) => /^[a-zA-Z]:\//.test(s);
    const cmpPath = (s) => (isWinPath(s) ? s.toLowerCase() : s);
    const cmpTarget = cmpPath(targetPath);

    let bestMatch = null;
    let bestLen = -1;
    let bestKind = 'workspace_path';

    for (const p of candidates) {
      const pathsToCheck = [
        { val: p.workspace_path, kind: 'workspace_path' },
        ...(p.aliases || []).map((a) => ({ val: a, kind: 'alias_path' })),
      ];
      for (const entry of pathsToCheck) {
        const norm = normalizePath(entry.val);
        if (!norm || norm === '/') continue;
        const cmpNorm = cmpPath(norm);
        if (cmpTarget === cmpNorm || cmpTarget.startsWith(cmpNorm + '/')) {
          if (norm.length > bestLen) {
            bestLen = norm.length;
            bestMatch = p;
            bestKind = entry.kind;
          }
        }
      }
    }
    if (bestMatch) {
      return {
        project: bestMatch,
        matched_by: bestKind,
        confidence:
          cmpTarget === cmpPath(normalizePath(bestMatch.workspace_path)) ? 'exact' : 'prefix',
      };
    }

    // Also try matching repo name or folder basename against worktree paths like ~/.t3/worktrees/<project-slug>/...
    const segments = targetPath.toLowerCase().split('/').filter(Boolean);
    for (const p of candidates) {
      const repoSlug = normalizeRepo(p.repo_identity).split('/').pop();
      const wsNorm = normalizePath(p.workspace_path).toLowerCase();
      // A home folder's basename is the username, which appears in nearly every path: never fuzzy-match it.
      const isHomeDir = /^(\/(home|users)\/[^/]+|\/root|[a-z]:\/users\/[^/]+)$/.test(wsNorm);
      const wsSlug = isHomeDir ? '' : wsNorm.split('/').pop();
      const keySlug = p.key.toLowerCase();
      if (
        (repoSlug && segments.includes(repoSlug)) ||
        (wsSlug && segments.includes(wsSlug)) ||
        segments.includes(keySlug)
      ) {
        return { project: p, matched_by: 'path_segment', confidence: 'fuzzy' };
      }
    }
  }

  // 5. Name or alias fuzzy match
  if (targetQuery) {
    const q = targetQuery.toLowerCase();
    const exactName = candidates.find(
      (p) =>
        p.name.toLowerCase() === q ||
        (p.aliases || []).some((a) => String(a).toLowerCase() === q)
    );
    if (exactName) return { project: exactName, matched_by: 'name', confidence: 'exact' };

    const partialName = candidates.find(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        q.includes(p.name.toLowerCase()) ||
        (p.aliases || []).some((a) => String(a).toLowerCase().includes(q))
    );
    if (partialName) return { project: partialName, matched_by: 'name_partial', confidence: 'fuzzy' };
  }

  return { project: null, matched_by: null, confidence: 'none' };
}

export function createProject(data) {
  const database = getDb();
  const id = newId();
  const now = nowIso();
  const name = String(data.name || '').trim();
  if (!name) throw new Error('Project name is required');

  let baseKey = sanitizeProjectKey(data.key, name);
  let key = baseKey;
  let suffix = 2;
  while (database.prepare('SELECT 1 FROM projects WHERE UPPER(key) = UPPER(?)').get(key)) {
    key = `${baseKey.slice(0, 6)}${suffix}`;
    suffix += 1;
  }

  const color = data.color || PROJECT_COLORS[Math.floor(Math.random() * PROJECT_COLORS.length)];
  const aliases = Array.isArray(data.aliases)
    ? data.aliases.map((a) => String(a).trim()).filter(Boolean)
    : [];

  database
    .prepare(
      `INSERT INTO projects
       (id, key, name, description, color, icon, t3_project_id, workspace_path, repo_identity, device, aliases, next_item_number, archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
    )
    .run(
      id,
      key,
      name,
      String(data.description || '').trim(),
      color,
      String(data.icon || 'folder').trim(),
      String(data.t3_project_id || '').trim(),
      normalizePath(data.workspace_path || ''),
      normalizeRepo(data.repo_identity || ''),
      String(data.device || '').trim(),
      JSON.stringify(aliases),
      now,
      now
    );

  return getProjectByIdOrKey(id);
}

export function updateProject(idOrKey, patch) {
  const existing = getProjectByIdOrKey(idOrKey);
  if (!existing) return null;

  const database = getDb();
  let nextKey = existing.key;
  if (patch.key !== undefined && String(patch.key).trim() !== '') {
    const cleaned = String(patch.key).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (cleaned.length < 2) {
      throw new Error('Project key must be 2-8 letters or numbers');
    }
    if (cleaned !== existing.key) {
      const clash = database
        .prepare('SELECT id FROM projects WHERE UPPER(key) = UPPER(?) AND id != ?')
        .get(cleaned, existing.id);
      if (clash) {
        throw new Error(`Project key "${cleaned}" is already in use`);
      }
      nextKey = cleaned;
    }
  }

  const next = {
    key: nextKey,
    name: patch.name !== undefined ? String(patch.name).trim() : existing.name,
    description:
      patch.description !== undefined ? String(patch.description).trim() : existing.description,
    color: patch.color !== undefined ? String(patch.color).trim() : existing.color,
    icon: patch.icon !== undefined ? String(patch.icon).trim() : existing.icon,
    t3_project_id:
      patch.t3_project_id !== undefined
        ? String(patch.t3_project_id).trim()
        : existing.t3_project_id,
    workspace_path:
      patch.workspace_path !== undefined
        ? normalizePath(patch.workspace_path)
        : existing.workspace_path,
    repo_identity:
      patch.repo_identity !== undefined
        ? normalizeRepo(patch.repo_identity)
        : existing.repo_identity,
    device: patch.device !== undefined ? String(patch.device).trim() : existing.device || '',
    aliases:
      patch.aliases !== undefined
        ? Array.isArray(patch.aliases)
          ? patch.aliases.map((a) => String(a).trim()).filter(Boolean)
          : existing.aliases
        : existing.aliases,
    archived: patch.archived !== undefined ? (patch.archived ? 1 : 0) : existing.archived ? 1 : 0,
    updated_at: nowIso(),
  };

  if (!next.name) throw new Error('Project name cannot be empty');

  database.exec('BEGIN IMMEDIATE');
  try {
    database
      .prepare(
        `UPDATE projects
         SET key = ?, name = ?, description = ?, color = ?, icon = ?, t3_project_id = ?,
             workspace_path = ?, repo_identity = ?, device = ?, aliases = ?, archived = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        next.key,
        next.name,
        next.description,
        next.color,
        next.icon,
        next.t3_project_id,
        next.workspace_path,
        next.repo_identity,
        next.device,
        JSON.stringify(next.aliases),
        next.archived,
        next.updated_at,
        existing.id
      );

    if (next.key !== existing.key) {
      database
        .prepare("UPDATE items SET item_key = ? || '-' || number, updated_at = ? WHERE project_id = ?")
        .run(next.key, next.updated_at, existing.id);
    }

    database.exec('COMMIT');
  } catch (err) {
    database.exec('ROLLBACK');
    throw err;
  }

  return getProjectByIdOrKey(existing.id);
}

export function deleteProject(idOrKey) {
  const existing = getProjectByIdOrKey(idOrKey);
  if (!existing) return false;
  const files = getDb()
    .prepare(
      `SELECT a.stored_name FROM attachments a
       JOIN items i ON i.id = a.item_id
       WHERE i.project_id = ?`
    )
    .all(existing.id);
  const iconRow = getDb().prepare('SELECT icon_file FROM projects WHERE id = ?').get(existing.id);
  if (iconRow?.icon_file) files.push({ stored_name: iconRow.icon_file });
  getDb().prepare('DELETE FROM projects WHERE id = ?').run(existing.id);
  for (const f of files) {
    try {
      fs.unlinkSync(path.join(uploadsDir, f.stored_name));
    } catch {}
  }
  return true;
}

// --- Sprint Queries ---

export function listSprints(projectId) {
  const database = getDb();
  const rows = database
    .prepare(
      `SELECT s.*,
              (SELECT COUNT(*) FROM items i WHERE i.sprint_id = s.id AND i.archived = 0) AS total_items,
              (SELECT COUNT(*) FROM items i WHERE i.sprint_id = s.id AND i.archived = 0 AND i.status = 'done') AS done_items,
              (SELECT COUNT(*) FROM items i WHERE i.sprint_id = s.id AND i.archived = 0 AND i.status = 'in_progress') AS in_progress_items
       FROM sprints s
       WHERE s.project_id = ?
       ORDER BY
         CASE s.status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
         s.position ASC,
         s.created_at ASC`
    )
    .all(projectId);

  return rows.map((r) => ({
    ...mapSprint(r),
    stats: {
      total: Number(r.total_items || 0),
      done: Number(r.done_items || 0),
      in_progress: Number(r.in_progress_items || 0),
      open: Number(r.total_items || 0) - Number(r.done_items || 0),
    },
  }));
}

export function getSprintById(id) {
  if (!id) return null;
  const row = getDb().prepare('SELECT * FROM sprints WHERE id = ?').get(id);
  return mapSprint(row);
}

export function ensureActiveSprint(projectId) {
  const database = getDb();
  const project = getProjectByIdOrKey(projectId);
  if (!project) throw new Error('Project not found');
  const existing = database
    .prepare("SELECT * FROM sprints WHERE project_id = ? AND status = 'active' ORDER BY position ASC LIMIT 1")
    .get(project.id);
  if (existing) return mapSprint(existing);
  return createSprint(project.id, { name: 'Active', status: 'active' });
}

export function createSprint(projectId, data) {
  const database = getDb();
  const project = getProjectByIdOrKey(projectId);
  if (!project) throw new Error('Project not found');

  const countRow = database
    .prepare('SELECT COUNT(*) AS cnt, COALESCE(MAX(position), 0) AS max_pos FROM sprints WHERE project_id = ?')
    .get(project.id);
  const defaultName = `Sprint ${Number(countRow.cnt || 0) + 1}`;
  const name = String(data.name || defaultName).trim() || defaultName;
  const status = VALID_SPRINT_STATUSES.includes(data.status) ? data.status : 'planned';
  const now = nowIso();
  const id = newId();

  database
    .prepare(
      `INSERT INTO sprints (id, project_id, name, goal, status, position, started_at, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      project.id,
      name,
      String(data.goal || '').trim(),
      status,
      Number(countRow.max_pos || 0) + 10,
      status === 'active' ? now : null,
      status === 'completed' ? now : null,
      now,
      now
    );

  return getSprintById(id);
}

export function updateSprint(id, patch) {
  const existing = getSprintById(id);
  if (!existing) return null;

  const database = getDb();
  const now = nowIso();
  const nextStatus =
    patch.status && VALID_SPRINT_STATUSES.includes(patch.status) ? patch.status : existing.status;

  let startedAt = existing.started_at;
  let completedAt = existing.completed_at;
  if (nextStatus === 'active' && !startedAt) startedAt = now;
  if (nextStatus === 'completed' && !completedAt) completedAt = now;
  if (nextStatus !== 'completed') completedAt = null;

  const name = patch.name !== undefined ? String(patch.name).trim() : existing.name;
  const goal = patch.goal !== undefined ? String(patch.goal).trim() : existing.goal;
  const position = patch.position !== undefined ? Number(patch.position) : existing.position;

  if (!name) throw new Error('Sprint name cannot be empty');

  // If completing sprint and move_unfinished_to is specified ('backlog' or a sprint id)
  if (nextStatus === 'completed' && patch.move_unfinished_to !== undefined) {
    const destSprintId =
      patch.move_unfinished_to === 'backlog' || !patch.move_unfinished_to
        ? null
        : patch.move_unfinished_to;
    database
      .prepare(
        `UPDATE items
         SET sprint_id = ?, updated_at = ?
         WHERE sprint_id = ? AND status != 'done' AND archived = 0`
      )
      .run(destSprintId, now, existing.id);
  }

  database
    .prepare(
      `UPDATE sprints
       SET name = ?, goal = ?, status = ?, position = ?, started_at = ?, completed_at = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(name, goal, nextStatus, position, startedAt, completedAt, now, existing.id);

  return getSprintById(existing.id);
}

export function deleteSprint(id) {
  const existing = getSprintById(id);
  if (!existing) return false;
  // ON DELETE SET NULL returns items gracefully to backlog
  getDb().prepare('DELETE FROM sprints WHERE id = ?').run(existing.id);
  return true;
}

// --- Work Item Queries ---

export function listItems(projectId, filters = {}) {
  const database = getDb();
  const clauses = ['i.project_id = ?'];
  const params = [projectId];

  if (!filters.includeArchived) {
    clauses.push('i.archived = 0');
  }
  if (filters.sprintId === 'backlog' || filters.sprintId === null) {
    clauses.push('i.sprint_id IS NULL');
  } else if (filters.sprintId && filters.sprintId !== 'all') {
    clauses.push('i.sprint_id = ?');
    params.push(filters.sprintId);
  }
  if (filters.status) {
    const statuses = Array.isArray(filters.status)
      ? filters.status
      : String(filters.status).split(',').map((s) => s.trim()).filter(Boolean);
    if (statuses.length > 0) {
      clauses.push(`i.status IN (${statuses.map(() => '?').join(',')})`);
      params.push(...statuses);
    }
  }
  if (filters.priority) {
    clauses.push('i.priority = ?');
    params.push(filters.priority);
  }
  if (filters.type) {
    clauses.push('i.type = ?');
    params.push(filters.type);
  }
  if (filters.includeDone === false) {
    clauses.push("i.status != 'done'");
  }
  if (filters.search) {
    const like = `%${filters.search.trim()}%`;
    clauses.push('(i.title LIKE ? OR i.description LIKE ? OR i.item_key LIKE ? OR i.labels LIKE ?)');
    params.push(like, like, like, like);
  }

  const sql = `
    SELECT i.*,
           (SELECT COUNT(*) FROM comments c WHERE c.item_id = i.id) AS comment_count,
           (SELECT COUNT(*) FROM attachments a WHERE a.item_id = i.id) AS attachment_count
    FROM items i
    WHERE ${clauses.join(' AND ')}
    ORDER BY i.position ASC, i.created_at ASC
  `;

  let items = database.prepare(sql).all(...params).map(mapItem);

  if (filters.label) {
    const targetLabel = String(filters.label).toLowerCase();
    items = items.filter((item) =>
      item.labels.some((l) => String(l).toLowerCase() === targetLabel)
    );
  }

  return items;
}

export function getItemByIdOrKey(idOrKey) {
  if (!idOrKey) return null;
  const database = getDb();
  const row = database
    .prepare(
      `SELECT i.*,
              (SELECT COUNT(*) FROM comments c WHERE c.item_id = i.id) AS comment_count,
              (SELECT COUNT(*) FROM attachments a WHERE a.item_id = i.id) AS attachment_count
       FROM items i
       WHERE i.id = ? OR UPPER(i.item_key) = UPPER(?)
       LIMIT 1`
    )
    .get(idOrKey, idOrKey);
  if (!row) return null;

  const item = mapItem(row);
  const comments = database
    .prepare('SELECT * FROM comments WHERE item_id = ? ORDER BY created_at ASC')
    .all(item.id)
    .map(mapComment);
  const attachments = database
    .prepare('SELECT * FROM attachments WHERE item_id = ? ORDER BY created_at ASC')
    .all(item.id)
    .map(mapAttachment);
  const project = getProjectByIdOrKey(item.project_id);
  const sprint = item.sprint_id ? getSprintById(item.sprint_id) : null;

  return {
    ...item,
    comments,
    attachments,
    project: project ? { id: project.id, key: project.key, name: project.name, color: project.color } : null,
    sprint: sprint ? { id: sprint.id, name: sprint.name, status: sprint.status } : null,
  };
}

function normalizeChecklist(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (typeof entry === 'string') {
        const text = entry.trim();
        return text ? { id: newId(), text, done: false } : null;
      }
      if (entry && typeof entry === 'object') {
        const text = String(entry.text || '').trim();
        if (!text) return null;
        return {
          id: entry.id || newId(),
          text,
          done: Boolean(entry.done),
        };
      }
      return null;
    })
    .filter(Boolean);
}

function normalizeLabels(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const l of raw) {
    const clean = String(l).trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  }
  return out;
}

export function createItem(projectIdOrKey, data) {
  const database = getDb();
  const project = getProjectByIdOrKey(projectIdOrKey);
  if (!project) throw new Error('Project not found');

  const title = String(data.title || '').trim().slice(0, MAX_TITLE_LENGTH);
  if (!title) throw new Error('Item title is required');

  const status = VALID_STATUSES.includes(data.status) ? data.status : 'todo';
  const priority = VALID_PRIORITIES.includes(data.priority) ? data.priority : 'medium';
  const type = normalizeItemType(data.type, 'feature');

  let sprintId = null;
  if (data.active === true || data.sprint_id === 'active') {
    sprintId = ensureActiveSprint(project.id).id;
  } else if (data.active === false || data.sprint_id === 'backlog' || !data.sprint_id) {
    sprintId = null;
  } else {
    const sp = getSprintById(data.sprint_id);
    if (!sp || sp.project_id !== project.id) {
      throw new Error('Sprint does not belong to this project');
    }
    sprintId = sp.id;
  }

  const now = nowIso();
  const id = newId();
  const checklist = normalizeChecklist(data.checklist || []);
  const labels = normalizeLabels(data.labels || []);

  // Atomically allocate next item number & append position
  database.exec('BEGIN IMMEDIATE');
  try {
    const pRow = database
      .prepare('SELECT key, next_item_number FROM projects WHERE id = ?')
      .get(project.id);
    const num = Number(pRow.next_item_number || 1);
    const itemKey = `${pRow.key}-${num}`;

    database
      .prepare('UPDATE projects SET next_item_number = ?, updated_at = ? WHERE id = ?')
      .run(num + 1, now, project.id);

    const posRow = sprintId
      ? database
          .prepare('SELECT COALESCE(MAX(position), 0) AS max_pos FROM items WHERE project_id = ? AND sprint_id = ?')
          .get(project.id, sprintId)
      : database
          .prepare('SELECT COALESCE(MAX(position), 0) AS max_pos FROM items WHERE project_id = ? AND sprint_id IS NULL')
          .get(project.id);

    const position =
      data.position !== undefined ? Number(data.position) : Number(posRow.max_pos || 0) + 1000;

    database
      .prepare(
        `INSERT INTO items
         (id, project_id, sprint_id, item_key, number, title, description, checklist, status, priority, type, labels, position, archived, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
      )
      .run(
        id,
        project.id,
        sprintId,
        itemKey,
        num,
        title,
        String(data.description || '').trim(),
        JSON.stringify(checklist),
        status,
        priority,
        type,
        JSON.stringify(labels),
        position,
        now,
        now,
        status === 'done' ? now : null
      );

    database.exec('COMMIT');
  } catch (err) {
    database.exec('ROLLBACK');
    throw err;
  }

  return getItemByIdOrKey(id);
}

export function updateItem(idOrKey, patch) {
  const existing = getItemByIdOrKey(idOrKey);
  if (!existing) return null;

  const database = getDb();
  const now = nowIso();

  const title =
    patch.title !== undefined
      ? String(patch.title).trim().slice(0, MAX_TITLE_LENGTH)
      : existing.title;
  if (!title) throw new Error('Item title cannot be empty');

  const description =
    patch.description !== undefined ? String(patch.description) : existing.description;
  const status =
    patch.status && VALID_STATUSES.includes(patch.status) ? patch.status : existing.status;
  const priority =
    patch.priority && VALID_PRIORITIES.includes(patch.priority) ? patch.priority : existing.priority;
  const type = patch.type ? normalizeItemType(patch.type, existing.type) : existing.type;
  const checklist =
    patch.checklist !== undefined ? normalizeChecklist(patch.checklist) : existing.checklist;
  const labels = patch.labels !== undefined ? normalizeLabels(patch.labels) : existing.labels;
  const archived =
    patch.archived !== undefined ? (patch.archived ? 1 : 0) : existing.archived ? 1 : 0;

  let sprintId = existing.sprint_id;
  if (patch.active !== undefined) {
    sprintId = patch.active ? ensureActiveSprint(existing.project_id).id : null;
  } else if (patch.sprint_id !== undefined) {
    if (patch.sprint_id === null || patch.sprint_id === '' || patch.sprint_id === 'backlog') {
      sprintId = null;
    } else if (patch.sprint_id === 'active') {
      sprintId = ensureActiveSprint(existing.project_id).id;
    } else {
      const sp = getSprintById(patch.sprint_id);
      if (!sp || sp.project_id !== existing.project_id) {
        throw new Error('Target sprint does not belong to this project');
      }
      sprintId = sp.id;
    }
  }

  const position = patch.position !== undefined ? Number(patch.position) : existing.position;

  let completedAt = existing.completed_at;
  if (status === 'done' && !completedAt) completedAt = now;
  if (status !== 'done') completedAt = null;

  database
    .prepare(
      `UPDATE items
       SET sprint_id = ?, title = ?, description = ?, checklist = ?, status = ?,
           priority = ?, type = ?, labels = ?, position = ?, archived = ?,
           updated_at = ?, completed_at = ?
       WHERE id = ?`
    )
    .run(
      sprintId,
      title,
      description,
      JSON.stringify(checklist),
      status,
      priority,
      type,
      JSON.stringify(labels),
      position,
      archived,
      now,
      completedAt,
      existing.id
    );

  // Optional convenience: if agent/user passes `note` or `comment`, record it too
  if (patch.comment && String(patch.comment).trim()) {
    addComment(existing.id, {
      body: String(patch.comment).trim(),
      author: patch.author || 'user',
      author_type: patch.author_type || 'human',
    });
  }

  return getItemByIdOrKey(existing.id);
}

export function reorderItems(updates) {
  const database = getDb();
  const now = nowIso();
  database.exec('BEGIN IMMEDIATE');
  try {
    const stmt = database.prepare(
      'UPDATE items SET sprint_id = ?, position = ?, status = COALESCE(?, status), updated_at = ? WHERE id = ?'
    );
    for (const u of updates) {
      if (!u.id) continue;
      const sprintId = u.sprint_id === '' || u.sprint_id === 'backlog' ? null : u.sprint_id ?? null;
      const status = u.status && VALID_STATUSES.includes(u.status) ? u.status : null;
      stmt.run(sprintId, Number(u.position), status, now, u.id);
    }
    database.exec('COMMIT');
  } catch (err) {
    database.exec('ROLLBACK');
    throw err;
  }
}

export function deleteItem(idOrKey) {
  const existing = getItemByIdOrKey(idOrKey);
  if (!existing) return false;
  const files = getDb()
    .prepare('SELECT stored_name FROM attachments WHERE item_id = ?')
    .all(existing.id);
  getDb().prepare('DELETE FROM items WHERE id = ?').run(existing.id);
  for (const f of files) {
    try {
      fs.unlinkSync(path.join(uploadsDir, f.stored_name));
    } catch {}
  }
  return true;
}

// --- Attachments (Images) ---

export function addAttachment(itemIdOrKey, { filename, mime_type, data_base64 }) {
  const item = getItemByIdOrKey(itemIdOrKey);
  if (!item) throw new Error('Work item not found');

  const mime = String(mime_type || '').toLowerCase().trim();
  const ext = ALLOWED_IMAGE_MIMES[mime];
  if (!ext) {
    throw new Error(`Unsupported image type "${mime}". Allowed: PNG, JPEG, WebP, GIF, AVIF.`);
  }

  let b64 = String(data_base64 || '').trim();
  const dataUrlMatch = b64.match(/^data:[^;]+;base64,(.*)$/s);
  if (dataUrlMatch) b64 = dataUrlMatch[1];
  if (!b64) throw new Error('Image data is required');

  const buf = Buffer.from(b64, 'base64');
  if (buf.length === 0) throw new Error('Empty image file');
  if (buf.length > MAX_ATTACHMENT_BYTES) {
    throw new Error('Image exceeds 15 MB limit');
  }

  const id = newId();
  const now = nowIso();
  const storedName = `${id}${ext}`;
  const cleanName = path.basename(String(filename || `image${ext}`)).replace(/[^\w.\- ()]/g, '_').slice(0, 140) || `image${ext}`;

  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.writeFileSync(path.join(uploadsDir, storedName), buf);

  getDb()
    .prepare(
      `INSERT INTO attachments (id, item_id, filename, stored_name, mime_type, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, item.id, cleanName, storedName, mime === 'image/jpg' ? 'image/jpeg' : mime, buf.length, now);

  getDb().prepare('UPDATE items SET updated_at = ? WHERE id = ?').run(now, item.id);

  return mapAttachment(getDb().prepare('SELECT * FROM attachments WHERE id = ?').get(id));
}

export function getAttachmentWithFile(attachmentId) {
  const row = getDb().prepare('SELECT * FROM attachments WHERE id = ?').get(attachmentId);
  if (!row) return null;
  const filePath = path.join(uploadsDir, row.stored_name);
  if (!fs.existsSync(filePath)) return null;
  return {
    ...mapAttachment(row),
    stored_name: row.stored_name,
    file_path: filePath,
  };
}

export function deleteAttachment(attachmentId) {
  const row = getDb().prepare('SELECT * FROM attachments WHERE id = ?').get(attachmentId);
  if (!row) return null;
  getDb().prepare('DELETE FROM attachments WHERE id = ?').run(attachmentId);
  try {
    fs.unlinkSync(path.join(uploadsDir, row.stored_name));
  } catch {}
  const item = getDb().prepare('SELECT project_id FROM items WHERE id = ?').get(row.item_id);
  return { id: row.id, item_id: row.item_id, project_id: item?.project_id || null };
}

// --- Comments ---

export function addComment(itemIdOrKey, { body, author = 'user', author_type = 'human' }) {
  const item = getItemByIdOrKey(itemIdOrKey);
  if (!item) throw new Error('Work item not found');
  const text = String(body || '').trim();
  if (!text) throw new Error('Comment body is required');

  const id = newId();
  const now = nowIso();
  const safeType = ['human', 'agent', 'system'].includes(author_type) ? author_type : 'human';

  getDb()
    .prepare(
      'INSERT INTO comments (id, item_id, author, author_type, body, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(id, item.id, String(author || 'user').trim(), safeType, text, now);

  getDb().prepare('UPDATE items SET updated_at = ? WHERE id = ?').run(now, item.id);

  return mapComment(getDb().prepare('SELECT * FROM comments WHERE id = ?').get(id));
}

export function deleteComment(commentId) {
  const res = getDb().prepare('DELETE FROM comments WHERE id = ?').run(commentId);
  return res.changes > 0;
}

// --- Markdown Brief Generator (for curl / clipboard / non-MCP fallback) ---

export function buildProjectMarkdownBrief(projectIdOrKey, { sprintFilter = 'active_and_backlog' } = {}) {
  const project = getProjectByIdOrKey(projectIdOrKey);
  if (!project) return null;

  const sprints = listSprints(project.id);
  const allItems = listItems(project.id, { includeDone: true });
  const lines = [];

  lines.push(`# ${project.name} (${project.key})`);
  if (project.description) lines.push(`\n${project.description}`);
  lines.push('');
  if (project.workspace_path) lines.push(`- **Workspace:** \`${project.workspace_path}\``);
  if (project.repo_identity) lines.push(`- **Repo:** \`${project.repo_identity}\``);
  if (project.t3_project_id) lines.push(`- **Client Project ID:** \`${project.t3_project_id}\``);
  lines.push('');

  const formatItem = (it) => {
    const statusBox = it.status === 'done' ? '[x]' : '[ ]';
    const meta = [it.status, it.priority, it.type, ...(it.labels || [])].join(' · ');
    const out = [`- ${statusBox} **${it.item_key}**: ${it.title} _(${meta})_`];
    if (it.description) {
      out.push(`  > ${it.description.replace(/\n/g, '\n  > ')}`);
    }
    if (it.checklist && it.checklist.length > 0) {
      for (const c of it.checklist) {
        out.push(`  - [${c.done ? 'x' : ' '}] ${c.text}`);
      }
    }
    return out.join('\n');
  };

  const activeItems = allItems.filter((i) => i.sprint_id && i.status !== 'done');
  const backlogItems = allItems.filter((i) => !i.sprint_id && i.status !== 'done');
  const resolvedItems = allItems.filter((i) => i.status === 'done');

  lines.push(`## Active (${activeItems.length})`);
  lines.push('');
  if (activeItems.length === 0) {
    lines.push('_No active work items._');
  } else {
    for (const it of activeItems) lines.push(formatItem(it));
  }
  lines.push('');

  lines.push(`## Backlog (${backlogItems.length})`);
  lines.push('');
  if (backlogItems.length === 0) {
    lines.push('_Backlog is empty._');
  } else {
    for (const it of backlogItems) lines.push(formatItem(it));
  }

  if (resolvedItems.length > 0) {
    lines.push('');
    lines.push(`## Resolved (${resolvedItems.length})`);
    lines.push('');
    for (const it of resolvedItems) lines.push(formatItem(it));
  }

  return lines.join('\n');
}

// --- Project Icons (DOCK-13) ---

export const ICON_MIMES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'image/svg+xml': '.svg',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
};
const ICON_EXT_MIMES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
const MAX_ICON_BYTES = 1024 * 1024;

function writeProjectIcon(project, buf, ext, source) {
  const storedName = `project-icon-${project.id}-${Date.now().toString(36)}${ext}`;
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.writeFileSync(path.join(uploadsDir, storedName), buf);
  const prev = getDb().prepare('SELECT icon_file FROM projects WHERE id = ?').get(project.id);
  getDb()
    .prepare('UPDATE projects SET icon_file = ?, icon_source = ?, updated_at = ? WHERE id = ?')
    .run(storedName, source, nowIso(), project.id);
  if (prev?.icon_file && prev.icon_file !== storedName) {
    try {
      fs.unlinkSync(path.join(uploadsDir, prev.icon_file));
    } catch {}
  }
  return getProjectByIdOrKey(project.id);
}

export function setProjectIcon(idOrKey, { mime_type, data_base64, filename } = {}) {
  const project = getProjectByIdOrKey(idOrKey);
  if (!project) throw new Error('Project not found');
  let mime = String(mime_type || '').toLowerCase().trim();
  if (!mime && filename) mime = ICON_EXT_MIMES[path.extname(String(filename)).toLowerCase()] || '';
  const ext = ICON_MIMES[mime];
  if (!ext) throw new Error(`Unsupported icon type "${mime}". Allowed: PNG, JPEG, WebP, GIF, AVIF, SVG, ICO.`);
  let b64 = String(data_base64 || '').trim();
  const m = b64.match(/^data:[^;]+;base64,(.*)$/s);
  if (m) b64 = m[1];
  const buf = Buffer.from(b64, 'base64');
  if (buf.length === 0) throw new Error('Icon data is required');
  if (buf.length > MAX_ICON_BYTES) throw new Error('Icon exceeds 1 MB limit');
  return writeProjectIcon(project, buf, ext, 'upload');
}

export function clearProjectIcon(idOrKey) {
  const project = getProjectByIdOrKey(idOrKey);
  if (!project) return null;
  const row = getDb().prepare('SELECT icon_file FROM projects WHERE id = ?').get(project.id);
  getDb()
    .prepare("UPDATE projects SET icon_file = '', icon_source = 'none', updated_at = ? WHERE id = ?")
    .run(nowIso(), project.id);
  if (row?.icon_file) {
    try {
      fs.unlinkSync(path.join(uploadsDir, row.icon_file));
    } catch {}
  }
  return getProjectByIdOrKey(project.id);
}

export function getProjectIconFile(idOrKey) {
  const project = getProjectByIdOrKey(idOrKey);
  if (!project) return null;
  const row = getDb().prepare('SELECT icon_file FROM projects WHERE id = ?').get(project.id);
  if (!row?.icon_file) return null;
  const filePath = path.join(uploadsDir, row.icon_file);
  if (!fs.existsSync(filePath)) return null;
  const mime = ICON_EXT_MIMES[path.extname(row.icon_file).toLowerCase()] || 'application/octet-stream';
  return { file_path: filePath, mime_type: mime, size_bytes: fs.statSync(filePath).size };
}

// Well-known icon locations, most specific/high-quality first.
const ICON_CANDIDATE_DIRS = [
  '',
  'public',
  'web/public',
  'app/public',
  'client/public',
  'frontend/public',
  'static',
  'web/static',
  'web',
  'src',
  'web/src',
  'src/app',
  'app',
  'assets',
  'src/assets',
  'public/icons',
  'icons',
  'resources',
  'build',
  'images',
];
const ICON_CANDIDATE_NAMES = [
  'favicon.svg',
  'icon.svg',
  'logo.svg',
  'apple-touch-icon.png',
  'icon-512.png',
  'icon-192.png',
  'icon.png',
  'logo.png',
  'favicon.png',
  'favicon.ico',
  'icon.ico',
];

// Folders the server process can read. Workspace paths outside these roots (e.g. Windows
// desktop paths) can't be scanned server-side; agents can push them with docket_set_project_icon.
function iconScanRoots() {
  const raw = process.env.ICON_SCAN_ROOTS;
  if (raw === undefined) return null; // no restriction (dev / bare metal)
  return raw
    .split(',')
    .map((r) => r.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function findWorkspaceIcon(workspacePath) {
  const base = String(workspacePath || '').trim();
  if (!base || !path.isAbsolute(base)) return null;
  const roots = iconScanRoots();
  const resolvedBase = path.resolve(base);
  if (roots && !roots.some((r) => resolvedBase === r || resolvedBase.startsWith(`${r}/`))) {
    return null;
  }
  try {
    if (!fs.statSync(resolvedBase).isDirectory()) return null;
  } catch {
    return null;
  }
  for (const dir of ICON_CANDIDATE_DIRS) {
    for (const name of ICON_CANDIDATE_NAMES) {
      const candidate = path.join(resolvedBase, dir, name);
      try {
        const st = fs.statSync(candidate);
        if (st.isFile() && st.size > 0 && st.size <= MAX_ICON_BYTES) return candidate;
      } catch {}
    }
  }
  return null;
}

/**
 * Try to pick up a favicon/icon from the project's workspace folder. Never overrides an
 * uploaded icon or one the user explicitly removed unless `force` is set.
 */
export function detectProjectIcon(idOrKey, { force = false } = {}) {
  const project = getProjectByIdOrKey(idOrKey);
  if (!project) return { project: null, found: false };
  const row = getDb().prepare('SELECT icon_file, icon_source FROM projects WHERE id = ?').get(project.id);
  if (!force && (row.icon_source === 'upload' || row.icon_source === 'none')) {
    return { project, found: Boolean(row.icon_file), skipped: true };
  }
  const file = findWorkspaceIcon(project.workspace_path);
  if (!file) return { project, found: false };
  const ext = path.extname(file).toLowerCase();
  const buf = fs.readFileSync(file);
  if (row.icon_file && row.icon_source === 'detected') {
    try {
      const current = fs.readFileSync(path.join(uploadsDir, row.icon_file));
      if (current.equals(buf)) return { project, found: true, unchanged: true, path: file };
    } catch {}
  }
  return { project: writeProjectIcon(project, buf, ext, 'detected'), found: true, path: file };
}

export function detectAllProjectIcons() {
  let found = 0;
  for (const p of listProjects({ includeArchived: true })) {
    try {
      const r = detectProjectIcon(p.id);
      if (r.found && !r.skipped && !r.unchanged) found += 1;
    } catch {}
  }
  return found;
}
