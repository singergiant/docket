# Connecting coding agents to Docket

Docket's MCP server is at **`<your-docket-url>/mcp`** and uses the standard Streamable HTTP transport. Any MCP client that supports remote HTTP servers can connect to it.

> The quickest route is the **Connect agent** button in the Docket web UI. It generates every snippet below with your real URL filled in, and Cursor and VS Code get one-click install buttons.

The examples use `http://localhost:8440/mcp`. Replace that with your own URL, such as `https://docket.example.com/mcp`.

## If you set `DOCKET_TOKEN`

Agents must send `Authorization: Bearer <token>`. Export the token once in your shell profile, and the snippets below reference it:

```bash
export DOCKET_TOKEN='paste-your-token-here'
```

If you didn't set a token, leave out every `--header`, `headers` and `bearer_token_env_var` part below.

---

## Claude Code

```bash
claude mcp add --transport http --scope user docket http://localhost:8440/mcp \
  --header "Authorization: Bearer $DOCKET_TOKEN"
```

`--scope user` makes Docket available in every project. To share it through a repo instead, commit a `.mcp.json` file; Claude Code expands `${VAR}` in it:

```json
{
  "mcpServers": {
    "docket": {
      "type": "http",
      "url": "http://localhost:8440/mcp",
      "headers": { "Authorization": "Bearer ${DOCKET_TOKEN}" }
    }
  }
}
```

## Codex (CLI and IDE extension)

```bash
codex mcp add docket --url http://localhost:8440/mcp --bearer-token-env-var DOCKET_TOKEN
```

Or add it to `~/.codex/config.toml`, or to a project's `.codex/config.toml` if the project is trusted:

```toml
[mcp_servers.docket]
url = "http://localhost:8440/mcp"
bearer_token_env_var = "DOCKET_TOKEN"
```

## Gemini CLI

```bash
gemini mcp add --scope user --transport http \
  --header "Authorization: Bearer $DOCKET_TOKEN" docket http://localhost:8440/mcp
```

Or add it to `~/.gemini/settings.json`:

```json
{
  "mcpServers": {
    "docket": {
      "httpUrl": "http://localhost:8440/mcp",
      "headers": { "Authorization": "Bearer ${DOCKET_TOKEN}" }
    }
  }
}
```

## Cursor

Use **Connect agent → Cursor → Add to Cursor** in the web UI, or add this to `~/.cursor/mcp.json` (global) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "docket": {
      "url": "http://localhost:8440/mcp",
      "headers": { "Authorization": "Bearer ${env:DOCKET_TOKEN}" }
    }
  }
}
```

## VS Code (GitHub Copilot agent mode)

Use **Connect agent → VS Code → Add to VS Code**, or add this to `.vscode/mcp.json`. VS Code asks for the token once and stores it securely:

```json
{
  "inputs": [
    { "type": "promptString", "id": "docket-token", "description": "Docket access token", "password": true }
  ],
  "servers": {
    "docket": {
      "type": "http",
      "url": "http://localhost:8440/mcp",
      "headers": { "Authorization": "Bearer ${input:docket-token}" }
    }
  }
}
```

## T3 Code

T3 Code keeps its own list of MCP servers and passes it to every agent it runs, whether Claude, Codex or another. Add a server named `docket` there, with the URL above and an `Authorization` header if you use a token. You can also just ask a T3 Code agent to add it for you.

## Anything else

Paste this to your agent:

> Add an MCP server named "docket" using the Streamable HTTP transport at http://localhost:8440/mcp with the header "Authorization: Bearer &lt;token&gt;" to your MCP configuration, then confirm it works by calling docket_list_projects.

If your client only supports stdio servers, bridge it with [`mcp-remote`](https://www.npmjs.com/package/mcp-remote):

```json
{
  "mcpServers": {
    "docket": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:8440/mcp", "--header", "Authorization:${AUTH_HEADER}"],
      "env": { "AUTH_HEADER": "Bearer paste-your-token-here" }
    }
  }
}
```

---

## Making agents use the right backlog

Agents call `docket_resolve_project` with their working folder or git remote. For that to work, set each project's **workspace path** or **git repo** under **Project Settings → Agent Project Mapping**. Matching also works from subfolders and git worktrees.

Under **Project Settings → Agent files for this repo**, you can also copy files to commit:

- an **`AGENTS.md`** section, which tells any agent the project key and the Docket workflow,
- a **`.mcp.json`** for Claude Code and a **`.codex/config.toml`** for Codex, which connect anyone who clones the repo. Tokens are referenced through `DOCKET_TOKEN` and never written into these files.

## Example prompts

- "Check our Docket project and work through the Active items in priority order."
- "Read our Docket backlog, summarize the open items, and suggest what to move into Active."
- "Pull DOCK-12 from Docket, implement it, post a summary comment, and mark it done."

## Troubleshooting

| Symptom | Fix |
|---|---|
| `401 Unauthorized` | The token is missing or wrong. Check `echo $DOCKET_TOKEN` in the shell that launches the agent. |
| Agent says it has no Docket tools | Restart the agent after adding the server. Run `claude mcp list`, `codex mcp list` or `gemini mcp list` to confirm it's registered. |
| Wrong or no project found | Set the workspace path or git repo in Project Settings, or name the project key in your prompt. |
| Can't reach the server | Open `<url>/api/health` in a browser from the machine running the agent. |
