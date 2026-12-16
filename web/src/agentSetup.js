// Builds copy-ready MCP connection snippets for popular coding agents.
// `token` is optional: when given (pasted by the user, kept only in memory)
// it is inlined; otherwise snippets reference a DOCKET_TOKEN env variable.

const NAME = 'docket';
const ENV = 'DOCKET_TOKEN';

function json(obj) {
  return JSON.stringify(obj, null, 2);
}

function b64(str) {
  return btoa(unescape(encodeURIComponent(str)));
}

export function mcpUrlFor(origin) {
  return `${origin.replace(/\/+$/, '')}/mcp`;
}

/**
 * @param {{ url: string, authRequired: boolean, token?: string }} opts
 * @returns {Array<{ id, label, blurb, steps: Array<{ title, code?, href?, hrefLabel?, note? }> }>}
 */
export function buildClientSetups({ url, authRequired, token = '' }) {
  const t = token.trim();
  const hasAuth = Boolean(authRequired);
  // Value placed in config files that support env interpolation
  const bearer = (envRef) => `Bearer ${t || envRef}`;
  const exportLine = hasAuth ? `export ${ENV}=${t ? `'${t}'` : "'paste-your-token-here'"}\n` : '';
  const envNote = hasAuth
    ? t
      ? null
      : `Set ${ENV} in your shell profile (or paste your token above to inline it).`
    : null;

  const claudeHeader = hasAuth ? ` --header "Authorization: Bearer ${t || `$${ENV}`}"` : '';
  const claudeJson = {
    mcpServers: {
      [NAME]: {
        type: 'http',
        url,
        ...(hasAuth ? { headers: { Authorization: bearer(`\${${ENV}}`) } } : {}),
      },
    },
  };

  const codexToml = [
    `[mcp_servers.${NAME}]`,
    `url = "${url}"`,
    ...(hasAuth ? [`bearer_token_env_var = "${ENV}"`] : []),
  ].join('\n');

  const geminiJson = {
    mcpServers: {
      [NAME]: {
        httpUrl: url,
        ...(hasAuth ? { headers: { Authorization: bearer(`\${${ENV}}`) } } : {}),
      },
    },
  };

  const cursorServer = {
    url,
    ...(hasAuth ? { headers: { Authorization: bearer(`\${env:${ENV}}`) } } : {}),
  };
  const cursorLink = `cursor://anysphere.cursor-deeplink/mcp/install?name=${NAME}&config=${encodeURIComponent(
    b64(JSON.stringify(cursorServer))
  )}`;

  const vscodeInstall = {
    name: NAME,
    type: 'http',
    url,
    ...(hasAuth && t ? { headers: { Authorization: `Bearer ${t}` } } : {}),
  };
  const vscodeLink = `vscode:mcp/install?${encodeURIComponent(JSON.stringify(vscodeInstall))}`;
  const vscodeJson = {
    ...(hasAuth
      ? { inputs: [{ type: 'promptString', id: 'docket-token', description: 'Docket access token', password: true }] }
      : {}),
    servers: {
      [NAME]: {
        type: 'http',
        url,
        ...(hasAuth ? { headers: { Authorization: 'Bearer ${input:docket-token}' } } : {}),
      },
    },
  };

  const t3Json = {
    [NAME]: {
      url,
      headers: hasAuth ? { Authorization: `Bearer ${t || '<your token>'}` } : {},
    },
  };

  const genericJson = {
    mcpServers: {
      [NAME]: {
        type: 'http',
        url,
        ...(hasAuth ? { headers: { Authorization: `Bearer ${t || '<your token>'}` } } : {}),
      },
    },
  };

  return [
    {
      id: 'claude',
      label: 'Claude Code',
      blurb: 'Adds Docket for every project (user scope). Use a project .mcp.json to share it with a repo.',
      steps: [
        {
          title: 'Run in your terminal',
          code: `${exportLine}claude mcp add --transport http --scope user ${NAME} ${url}${claudeHeader}`,
          note: envNote,
        },
        { title: 'Or commit .mcp.json to a repo', code: json(claudeJson) },
      ],
    },
    {
      id: 'codex',
      label: 'Codex',
      blurb: 'Works for the Codex CLI and IDE extension; both read ~/.codex/config.toml.',
      steps: [
        {
          title: 'Run in your terminal',
          code: `${exportLine}codex mcp add ${NAME} --url ${url}${hasAuth ? ` --bearer-token-env-var ${ENV}` : ''}`,
          note: hasAuth ? `Codex reads the token from ${ENV} at startup, so keep it exported.` : null,
        },
        { title: 'Or add to ~/.codex/config.toml', code: codexToml },
      ],
    },
    {
      id: 'gemini',
      label: 'Gemini CLI',
      blurb: 'User scope makes Docket available in every folder.',
      steps: [
        {
          title: 'Run in your terminal',
          code: `${exportLine}gemini mcp add --scope user --transport http${claudeHeader} ${NAME} ${url}`,
          note: envNote,
        },
        { title: 'Or add to ~/.gemini/settings.json', code: json(geminiJson) },
      ],
    },
    {
      id: 'cursor',
      label: 'Cursor',
      blurb: 'One click opens Cursor and asks you to confirm.',
      steps: [
        {
          title: 'Install',
          href: cursorLink,
          hrefLabel: 'Add to Cursor',
          note: hasAuth && !t ? `The link references \${env:${ENV}}; paste your token above to inline it instead.` : null,
        },
        { title: 'Or add to ~/.cursor/mcp.json', code: json({ mcpServers: { [NAME]: cursorServer } }) },
      ],
    },
    {
      id: 'vscode',
      label: 'VS Code',
      blurb: 'For GitHub Copilot agent mode and other VS Code MCP clients.',
      steps: [
        {
          title: 'Install',
          href: vscodeLink,
          hrefLabel: 'Add to VS Code',
          note: hasAuth && !t ? 'Paste your token above first so the link includes it, or use the file below.' : null,
        },
        { title: 'Or add to .vscode/mcp.json (prompts for the token once)', code: json(vscodeJson) },
      ],
    },
    {
      id: 't3',
      label: 'T3 Code',
      blurb: "T3 Code keeps its own MCP server list and passes it to every agent it runs (Claude, Codex, …).",
      steps: [
        {
          title: "Add a server in T3 Code's MCP settings with these values",
          code: json(t3Json),
          note: 'Or ask any T3 Code agent to add it for you using the prompt under "Any other agent".',
        },
      ],
    },
    {
      id: 'other',
      label: 'Any other agent',
      blurb: 'Docket speaks standard MCP over Streamable HTTP, so any MCP client can connect.',
      steps: [
        {
          title: 'Ask your agent to set it up',
          code: `Add an MCP server named "${NAME}" using the Streamable HTTP transport at ${url}${
            hasAuth ? ` with the header "Authorization: Bearer ${t || '<your token>'}"` : ''
          } to your MCP configuration, then confirm it works by calling docket_list_projects.`,
        },
        { title: 'Generic mcpServers JSON', code: json(genericJson) },
      ],
    },
  ];
}

/**
 * Files a repo can commit so anyone who clones it (and has Docket access)
 * gets connected and knows which backlog belongs to the repo.
 * Tokens are always env references here, never inlined, since these get committed.
 */
export function buildRepoFiles({ url, authRequired, project }) {
  const key = project.key;
  const claude = {
    mcpServers: {
      [NAME]: {
        type: 'http',
        url,
        ...(authRequired ? { headers: { Authorization: `Bearer \${${ENV}}` } } : {}),
      },
    },
  };
  const codex = [
    `[mcp_servers.${NAME}]`,
    `url = "${url}"`,
    ...(authRequired ? [`bearer_token_env_var = "${ENV}"`] : []),
  ].join('\n');
  const agents = [
    '## Backlog (Docket)',
    '',
    `This repo's work items live in Docket under project key \`${key}\` (MCP server \`${NAME}\`).`,
    '- Before starting work, call `docket_resolve_project` with your working directory to confirm the project, then `docket_get_backlog` with `sprint="active"`.',
    '- Set an item to `in_progress` before you start it; when finished, post a short summary with `docket_add_comment` (files changed, tests run, commit) and set it to `in_review` or `done`.',
    '- Log follow-up bugs or tasks you discover with `docket_create_item`.',
    ...(authRequired ? [`- The Docket MCP server needs the \`${ENV}\` environment variable; ask the user for it if tools fail with 401.`] : []),
  ].join('\n');

  return [
    {
      id: 'agents',
      filename: 'AGENTS.md (append)',
      blurb: 'Read by Codex, Cursor, Gemini, T3 Code and others. For Claude Code, add a CLAUDE.md containing @AGENTS.md.',
      code: agents,
    },
    { id: 'mcp', filename: '.mcp.json', blurb: 'Project-scoped MCP config for Claude Code.', code: JSON.stringify(claude, null, 2) },
    { id: 'codex', filename: '.codex/config.toml', blurb: 'Project-scoped Codex config (trusted projects).', code: codex },
  ];
}
