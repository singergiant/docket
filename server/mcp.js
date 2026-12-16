import fs from 'node:fs';
import {
  VALID_PRIORITIES,
  VALID_SPRINT_STATUSES,
  VALID_STATUSES,
  VALID_TYPES,
  addComment,
  createItem,
  createProject,
  createSprint,
  detectProjectIcon,
  setProjectIcon,
  ensureActiveSprint,
  getAttachmentWithFile,
  getItemByIdOrKey,
  getProjectByIdOrKey,
  listItems,
  listProjects,
  listSprints,
  resolveProject,
  updateItem,
  updateProject,
  updateSprint,
} from './db.js';
import { broadcast } from './events.js';

const SERVER_INSTRUCTIONS = `Docket is the user's self-hosted project backlog and Active work queue hub.
When asked to check the backlog, work on Active items, or log work items for the current project:
1. Call docket_resolve_project with your current working directory (cwd), git remote URL (git_remote), and/or optional client project ID (t3_project_id) to find the matching Docket project automatically.
2. Call docket_get_backlog (pass sprint="active" for items queued in Active, "backlog" for Backlog items, or "all" for everything) to inspect the work items.
3. Before starting an item, call docket_update_item to set status="in_progress".
4. If an item has image attachments (check docket_get_item), call docket_get_attachment with the attachment_id to view the uploaded screenshots/images.
5. As you work or finish an item, update its checklist if present, post a concise summary (files changed, tests run, commit/PR) with docket_add_comment (author_type="agent"), and update status to "in_review" or "done".
6. If the resolved project has no icon_url and your workspace contains a favicon/app icon (e.g. public/favicon.svg, favicon.ico, icon.png), upload it once with docket_set_project_icon so Docket can show it.`;

const TOOLS = [
  {
    name: 'docket_resolve_project',
    description:
      'Automatically find which Docket project corresponds to the current coding-agent session using workspace path (cwd), git remote URL, client project ID, or project key/name. Works inside subdirectories and git worktrees.',
    inputSchema: {
      type: 'object',
      properties: {
        cwd: {
          type: 'string',
          description: 'Current working directory / workspace path of the current session.',
        },
        git_remote: {
          type: 'string',
          description: 'Git origin remote URL or canonical repo identity (e.g. github.com/owner/repo).',
        },
        t3_project_id: {
          type: 'string',
          description: 'Optional client-specific project ID (e.g. a T3 Code projectId) if known.',
        },
        project: {
          type: 'string',
          description: 'Optional Docket project ID, key (e.g. APP), or name.',
        },
      },
    },
  },
  {
    name: 'docket_list_projects',
    description:
      'List all projects in Docket along with their agent mappings (workspace_path, repo_identity, t3_project_id), active sprint, and open/done item counts.',
    inputSchema: {
      type: 'object',
      properties: {
        include_archived: {
          type: 'boolean',
          description: 'Include archived projects (default false).',
        },
      },
    },
  },
  {
    name: 'docket_get_backlog',
    description:
      'Read sprints and work items for a project. You can identify the project by key/id/name OR pass cwd / git_remote / t3_project_id to auto-resolve it.',
    inputSchema: {
      type: 'object',
      properties: {
        project: {
          type: 'string',
          description: 'Project ID, key (e.g. APP), or name.',
        },
        cwd: {
          type: 'string',
          description: 'Current working directory to auto-resolve the project if `project` is omitted.',
        },
        git_remote: {
          type: 'string',
          description: 'Git remote URL to auto-resolve the project if `project` is omitted.',
        },
        t3_project_id: {
          type: 'string',
          description: 'Client-specific project ID (e.g. T3 Code projectId) to auto-resolve the project if `project` is omitted.',
        },
        sprint: {
          type: 'string',
          description:
            'Filter by sprint: "active" (active sprint items), "backlog" (unscheduled items only), "all" (default, all sprints + backlog), a sprint ID, or a sprint name.',
        },
        status: {
          type: 'string',
          description: `Optional status filter (comma-separated allowed): ${VALID_STATUSES.join(', ')}.`,
        },
        priority: {
          type: 'string',
          enum: VALID_PRIORITIES,
          description: 'Optional priority filter.',
        },
        type: {
          type: 'string',
          enum: VALID_TYPES,
          description: 'Optional item type filter.',
        },
        label: {
          type: 'string',
          description: 'Optional label filter.',
        },
        include_done: {
          type: 'boolean',
          description: 'Whether to include items with status="done" (default true).',
        },
        search: {
          type: 'string',
          description: 'Optional search string matching title, description, key, or labels.',
        },
      },
    },
  },
  {
    name: 'docket_get_item',
    description:
      'Get full details of a single work item by its key (e.g. APP-4) or UUID, including description, checklist/acceptance criteria, sprint info, uploaded image attachments, and all human + agent comments.',
    inputSchema: {
      type: 'object',
      properties: {
        item: {
          type: 'string',
          description: 'Work item key (e.g. APP-4) or UUID.',
        },
      },
      required: ['item'],
    },
  },
  {
    name: 'docket_get_attachment',
    description:
      'Retrieve an uploaded image attachment from a work item so you can inspect screenshots or mockups directly.',
    inputSchema: {
      type: 'object',
      properties: {
        attachment_id: {
          type: 'string',
          description: 'Attachment UUID returned in docket_get_item().attachments[].id.',
        },
      },
      required: ['attachment_id'],
    },
  },
  {
    name: 'docket_create_item',
    description:
      'Create a new work item in a project backlog or inside a specific sprint (e.g. follow-up tasks or bugs discovered during development).',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Project ID, key, or name.' },
        cwd: { type: 'string', description: 'Optional cwd to auto-resolve project.' },
        git_remote: { type: 'string', description: 'Optional git remote to auto-resolve project.' },
        title: { type: 'string', description: 'Short, clear title of the work item.' },
        description: { type: 'string', description: 'Detailed markdown description / context.' },
        sprint: {
          type: 'string',
          description: 'Optional sprint ID, sprint name, or "active". Omit to place in Backlog.',
        },
        priority: { type: 'string', enum: VALID_PRIORITIES, description: 'Default: medium.' },
        type: { type: 'string', enum: VALID_TYPES, description: 'Default: feature.' },
        status: { type: 'string', enum: VALID_STATUSES, description: 'Default: todo.' },
        labels: { type: 'array', items: { type: 'string' }, description: 'Optional tags/labels.' },
        checklist: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional acceptance criteria checklist items.',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'docket_update_item',
    description:
      'Update a work item status, priority, description, sprint assignment, checklist items, labels, or append an agent note/comment.',
    inputSchema: {
      type: 'object',
      properties: {
        item: { type: 'string', description: 'Work item key (e.g. APP-4) or UUID.' },
        title: { type: 'string' },
        description: { type: 'string' },
        status: { type: 'string', enum: VALID_STATUSES },
        priority: { type: 'string', enum: VALID_PRIORITIES },
        type: { type: 'string', enum: VALID_TYPES },
        sprint: {
          type: 'string',
          description: 'Sprint ID, sprint name, "active", or "backlog" to move back to backlog.',
        },
        labels: { type: 'array', items: { type: 'string' } },
        checklist: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              text: { type: 'string' },
              done: { type: 'boolean' },
            },
            required: ['text'],
          },
          description: 'Full updated checklist array (include existing items to preserve them).',
        },
        comment: {
          type: 'string',
          description: 'Optional progress or completion note to record alongside this update.',
        },
        author: {
          type: 'string',
          description: 'Agent/author name for the optional comment (default: "Agent").',
        },
      },
      required: ['item'],
    },
  },
  {
    name: 'docket_add_comment',
    description:
      'Add a progress update, blocker question, or completion summary comment to a work item.',
    inputSchema: {
      type: 'object',
      properties: {
        item: { type: 'string', description: 'Work item key (e.g. APP-4) or UUID.' },
        body: { type: 'string', description: 'Markdown comment body.' },
        author: { type: 'string', description: 'Author label (default: "Agent").' },
        author_type: {
          type: 'string',
          enum: ['agent', 'human', 'system'],
          description: 'Default: "agent".',
        },
      },
      required: ['item', 'body'],
    },
  },
  {
    name: 'docket_list_sprints',
    description: 'List all sprints (active, planned, completed) for a project with progress stats.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Project ID, key, or name.' },
        cwd: { type: 'string' },
        git_remote: { type: 'string' },
      },
    },
  },
  {
    name: 'docket_create_sprint',
    description: 'Create a new sprint chunk inside a project.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Project ID, key, or name.' },
        cwd: { type: 'string' },
        git_remote: { type: 'string' },
        name: { type: 'string', description: 'Sprint name (e.g. "Sprint 2: Auth Polish").' },
        goal: { type: 'string', description: 'Optional sprint goal / focus summary.' },
        status: { type: 'string', enum: VALID_SPRINT_STATUSES, description: 'Default: planned.' },
      },
    },
  },
  {
    name: 'docket_update_sprint',
    description: 'Start, complete, or rename a sprint. When completing, can move unfinished items to backlog or another sprint.',
    inputSchema: {
      type: 'object',
      properties: {
        sprint_id: { type: 'string', description: 'Sprint UUID.' },
        name: { type: 'string' },
        goal: { type: 'string' },
        status: { type: 'string', enum: VALID_SPRINT_STATUSES },
        move_unfinished_to: {
          type: 'string',
          description: 'When completing a sprint: "backlog" or another sprint UUID.',
        },
      },
      required: ['sprint_id'],
    },
  },
  {
    name: 'docket_create_project',
    description: 'Create a new project in Docket and optionally link it to a workspace folder / git repo.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        key: { type: 'string', description: 'Short 2-8 char prefix for item keys (e.g. APP).' },
        description: { type: 'string' },
        color: { type: 'string' },
        t3_project_id: { type: 'string' },
        workspace_path: { type: 'string' },
        repo_identity: { type: 'string' },
        device: { type: 'string', description: 'Device/host label (e.g. Server, Desktop, Laptop).' },
      },
      required: ['name'],
    },
  },
  {
    name: 'docket_set_project_icon',
    description:
      "Upload a project's icon (e.g. the repo's favicon/app icon) so Docket shows it instead of the color dot. Use when the project has no icon_url and the workspace contains one. Max 1 MB; PNG, JPEG, WebP, GIF, AVIF, SVG or ICO.",
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Project ID or key.' },
        data_base64: { type: 'string', description: 'Base64-encoded file bytes (data: URL also accepted).' },
        mime_type: { type: 'string', description: 'e.g. image/svg+xml, image/png, image/x-icon.' },
        filename: { type: 'string', description: 'Original filename, used to infer the type if mime_type is omitted.' },
      },
      required: ['project', 'data_base64'],
    },
  },
  {
    name: 'docket_link_project',
    description:
      'Link or update a Docket project\'s agent mapping (t3_project_id, workspace_path, repo_identity, device, aliases) so future sessions auto-resolve it.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Project ID or key.' },
        t3_project_id: { type: 'string' },
        workspace_path: { type: 'string' },
        repo_identity: { type: 'string' },
        device: { type: 'string' },
        aliases: { type: 'array', items: { type: 'string' } },
      },
      required: ['project'],
    },
  },
];

function resolveProjectOrThrow(args = {}) {
  const result = resolveProject({
    project: args.project,
    cwd: args.cwd,
    workspace_path: args.workspace_path,
    git_remote: args.git_remote,
    repo_identity: args.repo_identity,
    t3_project_id: args.t3_project_id,
  });
  if (!result.project) {
    const existing = listProjects().map((p) => `${p.key} (${p.name})`).join(', ');
    throw new Error(
      `Could not match a Docket project from the supplied parameters. Available projects: ${existing || 'none'}`
    );
  }
  return result;
}

function resolveSprintForProject(projectId, sprintArg) {
  if (sprintArg === undefined || sprintArg === null || sprintArg === '') return undefined;
  if (sprintArg === 'backlog') return null;
  if (sprintArg === 'active') {
    return ensureActiveSprint(projectId).id;
  }
  const sprints = listSprints(projectId);
  const byId = sprints.find((s) => s.id === sprintArg);
  if (byId) return byId.id;
  const byName = sprints.find((s) => s.name.toLowerCase() === String(sprintArg).toLowerCase());
  if (byName) return byName.id;
  throw new Error(`Sprint "${sprintArg}" not found in project`);
}

function executeTool(name, args = {}) {
  switch (name) {
    case 'docket_resolve_project': {
      const res = resolveProject(args);
      if (!res.project) {
        return {
          matched: false,
          message: 'No Docket project matched those identifiers.',
          available_projects: listProjects().map((p) => ({
            id: p.id,
            key: p.key,
            name: p.name,
            workspace_path: p.workspace_path,
            repo_identity: p.repo_identity,
            t3_project_id: p.t3_project_id,
          })),
        };
      }
      return {
        matched: true,
        matched_by: res.matched_by,
        confidence: res.confidence,
        project: res.project,
      };
    }

    case 'docket_list_projects': {
      return {
        projects: listProjects({ includeArchived: Boolean(args.include_archived) }),
      };
    }

    case 'docket_get_backlog': {
      const { project, matched_by } = resolveProjectOrThrow(args);
      const sprints = listSprints(project.id);
      const sprintMode = args.sprint || 'all';

      let sprintFilter = 'all';
      let selectedSprint = null;
      if (sprintMode === 'backlog') {
        sprintFilter = 'backlog';
      } else if (sprintMode === 'active') {
        selectedSprint = sprints.find((s) => s.status === 'active') || null;
        if (!selectedSprint) {
          return {
            project,
            matched_by,
            active_sprint: null,
            message: 'No active sprint for this project. Try sprint="all" or sprint="backlog".',
            sprints,
            items: [],
          };
        }
        sprintFilter = selectedSprint.id;
      } else if (sprintMode !== 'all') {
        const resolvedId = resolveSprintForProject(project.id, sprintMode);
        sprintFilter = resolvedId;
        selectedSprint = sprints.find((s) => s.id === resolvedId) || null;
      }

      const items = listItems(project.id, {
        sprintId: sprintFilter,
        status: args.status,
        priority: args.priority,
        type: args.type,
        label: args.label,
        includeDone: args.include_done !== false,
        search: args.search,
      });

      const sprintMap = new Map(sprints.map((s) => [s.id, s]));
      const enrichedItems = items.map((it) => ({
        ...it,
        sprint_name: it.sprint_id ? sprintMap.get(it.sprint_id)?.name || null : null,
        sprint_status: it.sprint_id ? sprintMap.get(it.sprint_id)?.status || null : null,
      }));

      return {
        project: {
          id: project.id,
          key: project.key,
          name: project.name,
          description: project.description,
          workspace_path: project.workspace_path,
          repo_identity: project.repo_identity,
          t3_project_id: project.t3_project_id,
        },
        matched_by,
        filter_applied: { sprint: sprintMode, selected_sprint: selectedSprint },
        sprints,
        items: enrichedItems,
      };
    }

    case 'docket_get_item': {
      const item = getItemByIdOrKey(args.item);
      if (!item) throw new Error(`Work item "${args.item}" not found`);
      return item;
    }

    case 'docket_create_item': {
      const { project } = resolveProjectOrThrow(args);
      const sprintId =
        args.sprint !== undefined ? resolveSprintForProject(project.id, args.sprint) : null;
      const item = createItem(project.id, {
        title: args.title,
        description: args.description,
        sprint_id: sprintId,
        priority: args.priority,
        type: args.type,
        status: args.status,
        labels: args.labels,
        checklist: args.checklist,
      });
      broadcast('change', { entity: 'item', action: 'created', projectId: project.id, id: item.id });
      return item;
    }

    case 'docket_update_item': {
      const existing = getItemByIdOrKey(args.item);
      if (!existing) throw new Error(`Work item "${args.item}" not found`);
      const patch = {
        title: args.title,
        description: args.description,
        status: args.status,
        priority: args.priority,
        type: args.type,
        labels: args.labels,
        checklist: args.checklist,
        comment: args.comment,
        author: args.author || 'Agent',
        author_type: 'agent',
      };
      if (args.sprint !== undefined) {
        patch.sprint_id = resolveSprintForProject(existing.project_id, args.sprint);
      }
      const updated = updateItem(existing.id, patch);
      broadcast('change', {
        entity: 'item',
        action: 'updated',
        projectId: existing.project_id,
        id: updated.id,
      });
      return updated;
    }

    case 'docket_add_comment': {
      const existing = getItemByIdOrKey(args.item);
      if (!existing) throw new Error(`Work item "${args.item}" not found`);
      const comment = addComment(existing.id, {
        body: args.body,
        author: args.author || 'Agent',
        author_type: args.author_type || 'agent',
      });
      broadcast('change', {
        entity: 'comment',
        action: 'created',
        projectId: existing.project_id,
        itemId: existing.id,
      });
      return { item_key: existing.item_key, comment };
    }

    case 'docket_list_sprints': {
      const { project } = resolveProjectOrThrow(args);
      return {
        project: { id: project.id, key: project.key, name: project.name },
        sprints: listSprints(project.id),
      };
    }

    case 'docket_create_sprint': {
      const { project } = resolveProjectOrThrow(args);
      const sprint = createSprint(project.id, {
        name: args.name,
        goal: args.goal,
        status: args.status,
      });
      broadcast('change', { entity: 'sprint', action: 'created', projectId: project.id, id: sprint.id });
      return sprint;
    }

    case 'docket_update_sprint': {
      const updated = updateSprint(args.sprint_id, {
        name: args.name,
        goal: args.goal,
        status: args.status,
        move_unfinished_to: args.move_unfinished_to,
      });
      if (!updated) throw new Error(`Sprint "${args.sprint_id}" not found`);
      broadcast('change', {
        entity: 'sprint',
        action: 'updated',
        projectId: updated.project_id,
        id: updated.id,
      });
      return updated;
    }

    case 'docket_set_project_icon': {
      const existing = getProjectByIdOrKey(args.project);
      if (!existing) throw new Error(`Project "${args.project}" not found`);
      const updated = setProjectIcon(existing.id, args);
      broadcast('change', { entity: 'project', action: 'updated', id: updated.id });
      return updated;
    }

    case 'docket_create_project': {
      let project = createProject(args);
      try {
        project = detectProjectIcon(project.id).project || project;
      } catch {}
      broadcast('change', { entity: 'project', action: 'created', id: project.id });
      return project;
    }

    case 'docket_link_project': {
      const existing = getProjectByIdOrKey(args.project);
      if (!existing) throw new Error(`Project "${args.project}" not found`);
      let updated = updateProject(existing.id, {
        t3_project_id: args.t3_project_id,
        workspace_path: args.workspace_path,
        repo_identity: args.repo_identity,
        device: args.device,
        aliases: args.aliases,
      });
      try {
        updated = detectProjectIcon(updated.id).project || updated;
      } catch {}
      broadcast('change', { entity: 'project', action: 'updated', id: updated.id });
      return updated;
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function handleSingleJsonRpc(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    return {
      jsonrpc: '2.0',
      id: msg?.id ?? null,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
    };
  }

  const { id, method, params } = msg;

  // Notifications have no id -> no JSON-RPC response object
  if (id === undefined || id === null) {
    return null;
  }

  try {
    switch (method) {
      case 'initialize': {
        const clientVersion = params?.protocolVersion;
        const protocolVersion =
          typeof clientVersion === 'string' && clientVersion.trim()
            ? clientVersion
            : '2025-03-26';
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: {
              name: 'docket',
              version: '1.0.0',
            },
            instructions: SERVER_INSTRUCTIONS,
          },
        };
      }

      case 'ping': {
        return { jsonrpc: '2.0', id, result: {} };
      }

      case 'tools/list': {
        return {
          jsonrpc: '2.0',
          id,
          result: { tools: TOOLS },
        };
      }

      case 'tools/call': {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};
        try {
          if (toolName === 'docket_get_attachment') {
            const att = getAttachmentWithFile(toolArgs.attachment_id);
            if (!att) throw new Error(`Attachment "${toolArgs.attachment_id}" not found`);
            const data = fs.readFileSync(att.file_path).toString('base64');
            return {
              jsonrpc: '2.0',
              id,
              result: {
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify(
                      {
                        id: att.id,
                        item_id: att.item_id,
                        filename: att.filename,
                        mime_type: att.mime_type,
                        size_bytes: att.size_bytes,
                      },
                      null,
                      2
                    ),
                  },
                  {
                    type: 'image',
                    data,
                    mimeType: att.mime_type,
                  },
                ],
                isError: false,
              },
            };
          }
          const output = executeTool(toolName, toolArgs);
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
              isError: false,
            },
          };
        } catch (err) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify({ error: err.message }, null, 2) }],
              isError: true,
            },
          };
        }
      }

      case 'resources/list': {
        return { jsonrpc: '2.0', id, result: { resources: [] } };
      }

      case 'prompts/list': {
        return { jsonrpc: '2.0', id, result: { prompts: [] } };
      }

      default:
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        };
    }
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err.message || 'Internal error' },
    };
  }
}

export async function handleMcpRequest(req, res, readJsonBody) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'DELETE') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET') {
    // Streamable HTTP MCP: GET is optional server-initiated stream; return 405 when not needed
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Use POST /mcp for JSON-RPC requests' }));
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: `Parse error: ${err.message}` },
      })
    );
    return;
  }

  if (Array.isArray(body)) {
    const responses = body.map(handleSingleJsonRpc).filter(Boolean);
    if (responses.length === 0) {
      res.writeHead(202);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(responses));
    return;
  }

  const response = handleSingleJsonRpc(body);
  if (!response) {
    res.writeHead(202);
    res.end();
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(response));
}

export function getMcpToolSummary() {
  return TOOLS.map((t) => ({ name: t.name, description: t.description }));
}
