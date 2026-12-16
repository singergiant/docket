# Contributing to Docket

Thanks for helping! Bug reports, ideas and pull requests are all welcome.

## Development setup

You need Node.js 22.13+ (for the built-in `node:sqlite`).

```bash
git clone https://github.com/singergiant/docket.git
cd docket
npm run build                        # install web deps + build the UI into web/dist
DOCKET_HOME=./.dev node bin/docket.js   # server on http://127.0.0.1:8440, data in ./.dev
```

For UI work with hot reload, run the server as above and, in another terminal:

```bash
cd web && npx vite                   # proxies /api and /mcp to :8440 (see web/vite.config.js)
```

Want realistic data? `node scripts/seed-demo.mjs http://127.0.0.1:8440` fills a fresh instance with demo projects.

## Project layout

| Path | What's there |
|---|---|
| `server/` | Zero-dependency Node HTTP server: REST API (`api.js`), MCP server (`mcp.js`), SQLite data layer (`db.js`), auth (`auth.js`) |
| `web/` | React 19 + Vite + Tailwind v4 frontend |
| `bin/` | The `docket` CLI (npm package entry point and background service) |
| `scripts/` | Demo seed data and README screenshot capture |
| `docs/` | Agent setup guide and images |

## Guidelines

- **Keep the server dependency-free.** It only uses Node built-ins; that's what keeps the image small and installs instant.
- **MCP tools are an API.** Agents in the wild depend on tool names and argument shapes, so prefer adding optional fields over renaming or removing.
- **Test the thing you changed:** for server changes, hit the endpoint (`curl`) or call the MCP tool; for UI changes, check desktop and phone widths in both themes.
- Keep pull requests focused, and describe what you tested.

## Updating screenshots

```bash
docker build -t docket:local .
docker run -d --name docket-demo -p 127.0.0.1:8441:8440 docket:local
node scripts/seed-demo.mjs http://127.0.0.1:8441
docker run --rm --network container:docket-demo -v "$PWD:/repo" -w /repo \
  mcr.microsoft.com/playwright/python:v1.49.0-noble \
  sh -c "pip install -q playwright==1.49.0 && python scripts/screenshots.py http://localhost:8440"
```

## Reporting security issues

Please don't open a public issue for security problems. Use GitHub's **Report a vulnerability** button on the Security tab instead.
