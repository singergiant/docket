import fs from 'node:fs';
import {
  addAttachment,
  addComment,
  buildProjectMarkdownBrief,
  createItem,
  createProject,
  createSprint,
  deleteAttachment,
  deleteComment,
  deleteItem,
  deleteProject,
  deleteSprint,
  clearProjectIcon,
  detectProjectIcon,
  getProjectIconFile,
  setProjectIcon,
  getAttachmentWithFile,
  getItemByIdOrKey,
  getProjectByIdOrKey,
  getSprintById,
  listItems,
  listProjects,
  listSprints,
  reorderItems,
  resolveProject,
  updateItem,
  updateProject,
  updateSprint,
} from './db.js';
import { addSseClient, broadcast } from './events.js';
import { getMcpToolSummary } from './mcp.js';
import { authEnabled, checkToken, clearSessionCookie, isAuthorized, sessionCookie } from './auth.js';

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
  });
  res.end(text);
}

export async function handleApiRequest(req, res, url, readJsonBody) {
  const pathname = url.pathname;
  const method = req.method;

  try {
    // Health & metadata
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        service: 'docket',
        version: '1.0.0',
        mcp_endpoint: '/mcp',
        auth_required: authEnabled(),
        mcp_tools: getMcpToolSummary(),
      });
    }

    // --- Auth (only meaningful when DOCKET_TOKEN is set) ---
    if (pathname === '/api/auth/status' && method === 'GET') {
      return sendJson(res, 200, { auth_required: authEnabled(), authenticated: isAuthorized(req) });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      if (!authEnabled()) return sendJson(res, 200, { ok: true, auth_required: false });
      const body = await readJsonBody(req);
      if (!checkToken(body.token)) {
        await new Promise((r) => setTimeout(r, 750)); // slow down guessing
        return sendJson(res, 401, { error: 'Invalid token' });
      }
      res.setHeader('Set-Cookie', sessionCookie(req));
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      res.setHeader('Set-Cookie', clearSessionCookie());
      return sendJson(res, 200, { ok: true });
    }

    // Live SSE stream
    if (pathname === '/api/events' && method === 'GET') {
      return addSseClient(req, res);
    }

    // Project resolver endpoint (also handy for scripts / CLI)
    if (pathname === '/api/resolve' && method === 'GET') {
      const result = resolveProject({
        project: url.searchParams.get('project') || undefined,
        cwd: url.searchParams.get('cwd') || undefined,
        git_remote: url.searchParams.get('git_remote') || undefined,
        t3_project_id: url.searchParams.get('t3_project_id') || undefined,
      });
      return sendJson(res, 200, result);
    }

    // --- Projects ---
    if (pathname === '/api/projects' && method === 'GET') {
      const includeArchived = url.searchParams.get('include_archived') === 'true';
      return sendJson(res, 200, { projects: listProjects({ includeArchived }) });
    }

    if (pathname === '/api/projects' && method === 'POST') {
      const body = await readJsonBody(req);
      let project = createProject(body);
      try {
        project = detectProjectIcon(project.id).project || project;
      } catch {}
      broadcast('change', { entity: 'project', action: 'created', id: project.id });
      return sendJson(res, 201, { project });
    }

    // /api/projects/:key/brief.md
    let m = pathname.match(/^\/api\/projects\/([^/]+)\/brief\.md$/);
    if (m && method === 'GET') {
      const idOrKey = decodeURIComponent(m[1]);
      const md = buildProjectMarkdownBrief(idOrKey, {
        sprintFilter: url.searchParams.get('sprint') || 'active_and_backlog',
      });
      if (!md) return sendText(res, 404, 'Project not found');
      return sendText(res, 200, md, 'text/markdown; charset=utf-8');
    }

    // /api/projects/:id/icon  (GET image, PUT upload, DELETE remove, POST detect)
    m = pathname.match(/^\/api\/projects\/([^/]+)\/icon(\/detect)?$/);
    if (m) {
      const idOrKey = decodeURIComponent(m[1]);
      if (m[2]) {
        if (method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
        const result = detectProjectIcon(idOrKey, { force: true });
        if (!result.project) return sendJson(res, 404, { error: 'Project not found' });
        if (result.found) broadcast('change', { entity: 'project', action: 'updated', id: result.project.id });
        return sendJson(res, 200, { project: result.project, found: result.found });
      }
      if (method === 'GET' || method === 'HEAD') {
        const icon = getProjectIconFile(idOrKey);
        if (!icon) return sendJson(res, 404, { error: 'No icon' });
        res.writeHead(200, {
          'Content-Type': icon.mime_type,
          'Content-Length': icon.size_bytes,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
          // SVG icons are user-supplied: never let them run script if opened directly
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        });
        if (method === 'HEAD') return res.end();
        fs.createReadStream(icon.file_path).pipe(res);
        return;
      }
      if (method === 'PUT' || method === 'POST') {
        const body = await readJsonBody(req, 2 * 1024 * 1024);
        const project = setProjectIcon(idOrKey, body);
        broadcast('change', { entity: 'project', action: 'updated', id: project.id });
        return sendJson(res, 200, { project });
      }
      if (method === 'DELETE') {
        const project = clearProjectIcon(idOrKey);
        if (!project) return sendJson(res, 404, { error: 'Project not found' });
        broadcast('change', { entity: 'project', action: 'updated', id: project.id });
        return sendJson(res, 200, { project });
      }
    }

    // /api/projects/:id/sprints
    m = pathname.match(/^\/api\/projects\/([^/]+)\/sprints$/);
    if (m) {
      const project = getProjectByIdOrKey(decodeURIComponent(m[1]));
      if (!project) return sendJson(res, 404, { error: 'Project not found' });

      if (method === 'GET') {
        return sendJson(res, 200, { sprints: listSprints(project.id) });
      }
      if (method === 'POST') {
        const body = await readJsonBody(req);
        const sprint = createSprint(project.id, body);
        broadcast('change', { entity: 'sprint', action: 'created', projectId: project.id, id: sprint.id });
        return sendJson(res, 201, { sprint });
      }
    }

    // /api/projects/:id/items
    m = pathname.match(/^\/api\/projects\/([^/]+)\/items$/);
    if (m) {
      const project = getProjectByIdOrKey(decodeURIComponent(m[1]));
      if (!project) return sendJson(res, 404, { error: 'Project not found' });

      if (method === 'GET') {
        const items = listItems(project.id, {
          sprintId: url.searchParams.get('sprint') || 'all',
          status: url.searchParams.get('status') || undefined,
          priority: url.searchParams.get('priority') || undefined,
          type: url.searchParams.get('type') || undefined,
          label: url.searchParams.get('label') || undefined,
          search: url.searchParams.get('search') || undefined,
          includeDone: url.searchParams.get('include_done') !== 'false',
          includeArchived: url.searchParams.get('include_archived') === 'true',
        });
        return sendJson(res, 200, { items });
      }
      if (method === 'POST') {
        const body = await readJsonBody(req);
        const item = createItem(project.id, body);
        broadcast('change', { entity: 'item', action: 'created', projectId: project.id, id: item.id });
        return sendJson(res, 201, { item });
      }
    }

    // /api/projects/:id/reorder
    m = pathname.match(/^\/api\/projects\/([^/]+)\/reorder$/);
    if (m && method === 'POST') {
      const project = getProjectByIdOrKey(decodeURIComponent(m[1]));
      if (!project) return sendJson(res, 404, { error: 'Project not found' });
      const body = await readJsonBody(req);
      if (!Array.isArray(body.updates)) {
        return sendJson(res, 400, { error: 'updates array is required' });
      }
      reorderItems(body.updates);
      broadcast('change', { entity: 'item', action: 'reordered', projectId: project.id });
      return sendJson(res, 200, { ok: true });
    }

    // /api/projects/:id (single project)
    m = pathname.match(/^\/api\/projects\/([^/]+)$/);
    if (m) {
      const idOrKey = decodeURIComponent(m[1]);
      if (method === 'GET') {
        const project = getProjectByIdOrKey(idOrKey);
        if (!project) return sendJson(res, 404, { error: 'Project not found' });
        const sprints = listSprints(project.id);
        const items = listItems(project.id, { includeDone: true });
        return sendJson(res, 200, { project, sprints, items });
      }
      if (method === 'PATCH') {
        const body = await readJsonBody(req);
        let project = updateProject(idOrKey, body);
        if (!project) return sendJson(res, 404, { error: 'Project not found' });
        if (body.workspace_path !== undefined) {
          try {
            project = detectProjectIcon(project.id).project || project;
          } catch {}
        }
        broadcast('change', { entity: 'project', action: 'updated', id: project.id });
        return sendJson(res, 200, { project });
      }
      if (method === 'DELETE') {
        const ok = deleteProject(idOrKey);
        if (!ok) return sendJson(res, 404, { error: 'Project not found' });
        broadcast('change', { entity: 'project', action: 'deleted', id: idOrKey });
        return sendJson(res, 200, { ok: true });
      }
    }

    // --- Sprints ---
    m = pathname.match(/^\/api\/sprints\/([^/]+)$/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      if (method === 'GET') {
        const sprint = getSprintById(id);
        if (!sprint) return sendJson(res, 404, { error: 'Sprint not found' });
        return sendJson(res, 200, { sprint });
      }
      if (method === 'PATCH') {
        const body = await readJsonBody(req);
        const sprint = updateSprint(id, body);
        if (!sprint) return sendJson(res, 404, { error: 'Sprint not found' });
        broadcast('change', { entity: 'sprint', action: 'updated', projectId: sprint.project_id, id: sprint.id });
        return sendJson(res, 200, { sprint });
      }
      if (method === 'DELETE') {
        const existing = getSprintById(id);
        if (!existing) return sendJson(res, 404, { error: 'Sprint not found' });
        deleteSprint(id);
        broadcast('change', { entity: 'sprint', action: 'deleted', projectId: existing.project_id, id });
        return sendJson(res, 200, { ok: true });
      }
    }

    // --- Attachments (Images) ---
    m = pathname.match(/^\/api\/items\/([^/]+)\/attachments$/);
    if (m && method === 'POST') {
      const itemIdOrKey = decodeURIComponent(m[1]);
      const existing = getItemByIdOrKey(itemIdOrKey);
      if (!existing) return sendJson(res, 404, { error: 'Item not found' });
      const body = await readJsonBody(req, 22 * 1024 * 1024);
      const attachment = addAttachment(existing.id, {
        filename: body.filename,
        mime_type: body.mime_type,
        data_base64: body.data_base64,
      });
      broadcast('change', {
        entity: 'attachment',
        action: 'created',
        projectId: existing.project_id,
        itemId: existing.id,
      });
      return sendJson(res, 201, { attachment });
    }

    m = pathname.match(/^\/api\/attachments\/([^/]+)$/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      if (method === 'GET' || method === 'HEAD') {
        const att = getAttachmentWithFile(id);
        if (!att) return sendJson(res, 404, { error: 'Attachment not found' });
        res.writeHead(200, {
          'Content-Type': att.mime_type,
          'Content-Length': att.size_bytes,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Content-Disposition': `inline; filename="${att.filename.replace(/"/g, '')}"`,
        });
        if (method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(att.file_path).pipe(res);
        return;
      }
      if (method === 'DELETE') {
        const deleted = deleteAttachment(id);
        if (!deleted) return sendJson(res, 404, { error: 'Attachment not found' });
        broadcast('change', {
          entity: 'attachment',
          action: 'deleted',
          projectId: deleted.project_id,
          itemId: deleted.item_id,
        });
        return sendJson(res, 200, { ok: true });
      }
    }

    // --- Work Items ---
    m = pathname.match(/^\/api\/items\/([^/]+)\/comments$/);
    if (m && method === 'POST') {
      const itemIdOrKey = decodeURIComponent(m[1]);
      const existing = getItemByIdOrKey(itemIdOrKey);
      if (!existing) return sendJson(res, 404, { error: 'Item not found' });
      const body = await readJsonBody(req);
      const comment = addComment(existing.id, {
        body: body.body,
        author: body.author || 'You',
        author_type: body.author_type || 'human',
      });
      broadcast('change', {
        entity: 'comment',
        action: 'created',
        projectId: existing.project_id,
        itemId: existing.id,
      });
      return sendJson(res, 201, { comment });
    }

    m = pathname.match(/^\/api\/comments\/([^/]+)$/);
    if (m && method === 'DELETE') {
      const ok = deleteComment(decodeURIComponent(m[1]));
      if (!ok) return sendJson(res, 404, { error: 'Comment not found' });
      broadcast('change', { entity: 'comment', action: 'deleted' });
      return sendJson(res, 200, { ok: true });
    }

    m = pathname.match(/^\/api\/items\/([^/]+)$/);
    if (m) {
      const idOrKey = decodeURIComponent(m[1]);
      if (method === 'GET') {
        const item = getItemByIdOrKey(idOrKey);
        if (!item) return sendJson(res, 404, { error: 'Item not found' });
        return sendJson(res, 200, { item });
      }
      if (method === 'PATCH') {
        const body = await readJsonBody(req);
        const item = updateItem(idOrKey, body);
        if (!item) return sendJson(res, 404, { error: 'Item not found' });
        broadcast('change', { entity: 'item', action: 'updated', projectId: item.project_id, id: item.id });
        return sendJson(res, 200, { item });
      }
      if (method === 'DELETE') {
        const existing = getItemByIdOrKey(idOrKey);
        if (!existing) return sendJson(res, 404, { error: 'Item not found' });
        deleteItem(existing.id);
        broadcast('change', { entity: 'item', action: 'deleted', projectId: existing.project_id, id: existing.id });
        return sendJson(res, 200, { ok: true });
      }
    }

    return sendJson(res, 404, { error: `Unknown API route: ${method} ${pathname}` });
  } catch (err) {
    const status = /not found/i.test(err.message) ? 404 : 400;
    return sendJson(res, status, { error: err.message || 'Bad request' });
  }
}
