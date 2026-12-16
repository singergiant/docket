<p align="center">
  <img src="web/public/icon.svg" width="72" alt="">
</p>

<h1 align="center">Docket</h1>

<p align="center">
  <b>Plan from anywhere. Ship with your agents.</b><br>
  A self-hosted backlog with a built-in MCP server. Create work items and put your agents to work.<br>
  Works with Claude Code, Codex, Gemini CLI, Cursor, VS Code, T3 Code and any MCP client.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/docket-mcp"><img src="https://img.shields.io/npm/v/docket-mcp?color=6366f1&label=npm" alt="npm"></a>
  <a href="https://github.com/singergiant/docket/pkgs/container/docket"><img src="https://img.shields.io/badge/docker-ghcr.io-2496ed?logo=docker&logoColor=white" alt="Docker image"></a>
  <a href="https://github.com/singergiant/docket/actions/workflows/docker.yml"><img src="https://github.com/singergiant/docket/actions/workflows/docker.yml/badge.svg" alt="Build"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#how-work-flows-active-not-sprints">How it works</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/agents.md">Connect your agent</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <img src="docs/images/item-dark.png" alt="Docket backlog with an item open, showing its checklist and status" width="100%">
</p>

Docket is a small web app for planning work: projects, an **Active** queue, a **Backlog**, and items with checklists, comments and screenshots. Its built-in [MCP](https://modelcontextprotocol.io) server lets your coding agent:

- find the right project automatically from the folder or git repo it's working in,
- pull the Active items, mark them in progress, and tick off checklists,
- post a summary comment and move the item to review or done,
- log follow-up bugs and tasks it finds along the way.

You queue the work from your phone or browser and watch the agents update it live.

```text
You:    "Work through the Active items in Docket."
Agent:  docket_resolve_project → LUM (Lumen)
        docket_get_backlog     → 4 active items
        docket_update_item     LUM-1 → in_progress
        …implements, runs tests…
        docket_add_comment     "Added offline queue in lib/offline/queue.ts, 142 tests pass"
        docket_update_item     LUM-1 → in_review
```

## How work flows: Active, not sprints

Docket has no sprints, story points or due dates. Those exist to plan a team's next two weeks, but agents don't need a timebox; they need to know what's ready to work on right now. So each project has just two lists:

| List | What it means |
|---|---|
| **Backlog** | Ideas, bugs and tasks you've captured but aren't ready to hand off yet. Agents leave these alone unless you ask about them. |
| **Active** | Work that's ready for your agent. Saying "work through the Active items" makes the agent pull this list in priority order. |

Moving an item between the two takes one click (the **Active** / **Backlog** button on each row), or you can quick-add straight into Active. As the agent works, it moves each item through `todo` → `in_progress` → `in_review` (or `done`), ticks off its checklist and leaves a comment saying what it changed. Finished items collapse under **Show Resolved**, so Active only ever shows what's left.

A typical loop:

1. Capture anything into the Backlog, from your phone or by asking an agent to log it.
2. When something is clear enough to hand off, add acceptance criteria and move it to **Active**.
3. Tell your agent to work the Active items, then review its comments and mark items done.

## Features

- **Agent-native:** a Streamable HTTP MCP endpoint at `/mcp` with 14 tools, plus built-in instructions that teach agents the workflow
- **Automatic project matching** by workspace path, git remote, alias or key, including inside git worktrees
- **Live updates** over Server-Sent Events, so agent changes appear right away
- **Mobile-first PWA:** installable, with dark and light themes
- **Screenshots on items** that agents can fetch and look at
- **Markdown briefs** at `/api/projects/KEY/brief.md` for agents without MCP
- **Tiny footprint:** a zero-dependency Node 22 server on built-in SQLite that idles at around 15 MB of RAM

## Quick start

Pick whichever fits. Both give you the same app at <http://localhost:8440>.

### Option A: on your computer, with Node (no Docker)

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npx docket-mcp service install
```

That one command installs Docket, starts it in the background, and has it start automatically whenever you log in. You never need to run it again. It works on macOS, Linux and Windows. Your data lives in `~/.docket`.

```bash
npx docket-mcp                 # or: just run it in this terminal until you press Ctrl+C
docket service status          # is it running?
docket service logs            # recent log output
docket service uninstall       # stop it and remove autostart (your data stays)
docket config set token auto   # require an access token, then: docket service restart
docket --help                  # everything else
```

By default Docket only listens on `127.0.0.1`, so only this computer can reach it. To use it from your phone or other machines, run `docket config set host 0.0.0.0` and set a token.

### Option B: on a server, with Docker

Best for a homelab or a shared machine that's always on, and for reaching Docket from your phone.

```bash
mkdir docket && cd docket
curl -fsSLO https://raw.githubusercontent.com/singergiant/docket/main/docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/singergiant/docket/main/.env.example -o .env
mkdir -p data
docker compose up -d          # edit .env first to set DOCKET_TOKEN if Docket is reachable beyond your network
```

To update later: `docker compose pull && docker compose up -d`. This always runs a released version; set `DOCKET_VERSION` in `.env` to pin one.

<details>
<summary>Or with a single <code>docker run</code></summary>

```bash
mkdir -p docket-data
docker run -d --name docket --restart unless-stopped -p 8440:8440 \
  -v "$PWD/docket-data:/data" \
  -e DOCKET_TOKEN="$(openssl rand -base64 32)" \
  ghcr.io/singergiant/docket:latest
docker exec docket printenv DOCKET_TOKEN   # the token for the UI and your agents
```

Images are built for `linux/amd64` and `linux/arm64`, so they also run on a Raspberry Pi or an Apple Silicon Mac. The container runs as uid 1000, so the data folder must be writable by that user.
</details>

<details>
<summary>From source</summary>

```bash
git clone https://github.com/singergiant/docket.git && cd docket
npm run build                  # builds the web UI
node bin/docket.js             # same CLI as the npm package
# or as a container:  docker build -t docket:local .
```

`main` may contain unreleased changes; check out a tag (for example `git checkout v1.0.0`) for a released version. See [docs/releasing.md](docs/releasing.md) for how releases work.
</details>

Then open <http://localhost:8440>, create a project, and click **Connect agent** in the header. It shows a ready-to-paste command for your agent, with your server's URL already filled in.

## Screenshots

| Desktop, dark | Desktop, light |
|---|---|
| <img src="docs/images/backlog-dark.png" alt="Backlog in dark mode"> | <img src="docs/images/item-light.png" alt="Item details in light mode"> |

| Connect an agent | Phone |
|---|---|
| <img src="docs/images/connect-dark.png" alt="Connect agent screen with per-client setup commands"> | <img src="docs/images/mobile-backlog-dark.png" alt="Backlog on a phone" width="45%"> <img src="docs/images/mobile-item-dark.png" alt="Item on a phone" width="45%"> |

## Connecting agents

The short version:

```bash
# Claude Code
claude mcp add --transport http --scope user docket http://localhost:8440/mcp

# Codex
codex mcp add docket --url http://localhost:8440/mcp

# Gemini CLI
gemini mcp add --scope user --transport http docket http://localhost:8440/mcp
```

See **[docs/agents.md](docs/agents.md)** for Cursor, VS Code, T3 Code, token auth, and per-repo config files. Then ask your agent something like:

> Check our Docket project and work through the Active items in priority order.

## Configuration

With the npm install, change these with `docket config set <port|host|token|dataDir> <value>`. With Docker, use environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `DOCKET_TOKEN` | *(empty)* | Shared access token. When set, the API and MCP endpoint require `Authorization: Bearer <token>`, and the web UI asks for it once. |
| `DOCKET_VERSION` | `latest` | Image tag `docker-compose.yml` runs: a release such as `1.0.0`, `latest`, or `edge` (unreleased builds of `main`) |
| `DOCKET_PORT` | `8440` | Host port published by `docker-compose.yml` |
| `ICON_SCAN_ROOTS` | *(empty)* | Comma-separated folders, as paths inside the container, that Docket may scan for project favicons. Mount them read-only first. |
| `DATA_DIR` | `/data` | Where `docket.db` is stored |
| `HOST` / `PORT` | `0.0.0.0` / `8440` | Address the server listens on inside the container |

Machine-specific changes, such as extra mounts, labels or networks, go in a `docker-compose.override.yml`. Compose merges it automatically, and it's git-ignored.

## Security

- **Set `DOCKET_TOKEN`** whenever Docket is reachable from anywhere other than your own machine or a private network such as a LAN or Tailscale. Without it, anyone who can reach the port can read and change your backlog.
- Put Docket behind HTTPS, for example with a reverse proxy or a Cloudflare or Tailscale tunnel, if you use it over the internet. The session cookie is marked `Secure` automatically behind an HTTPS proxy that sets `X-Forwarded-Proto`.
- The container runs read-only, as a non-root user, with all capabilities dropped.

## Stack

- **Server:** Node.js 22 (`node:http` with built-in `node:sqlite` in WAL mode), no runtime dependencies
- **Web:** React 19, Vite, Tailwind CSS v4 and Lucide icons
- **MCP:** JSON-RPC 2.0 over Streamable HTTP

## License

[MIT](LICENSE)
