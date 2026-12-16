#!/usr/bin/env node
// Docket CLI: run the Docket server locally without Docker.
//   npx docket-mcp                 start in the foreground
//   docket service install         keep it running in the background at login
//   docket config set token auto   turn on token auth
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const MIN_NODE = [22, 13];

function nodeTooOld() {
  const [maj, min] = process.versions.node.split('.').map(Number);
  return maj < MIN_NODE[0] || (maj === MIN_NODE[0] && min < MIN_NODE[1]);
}

const HELP = `Docket ${PKG.version} — self-hosted backlog with an MCP server for coding agents

Usage
  docket [start] [options]     Run Docket in the foreground (default)
  docket service <cmd>         install | uninstall | status | logs  — run in the background at login
  docket config [get|set|unset] [key] [value]
                               Show or change saved settings (port, host, token, dataDir)
  docket url                   Print the web UI and MCP URLs

Options for start / service install
  -p, --port <n>       Port (default 8440)
      --host <addr>    Address to listen on (default 127.0.0.1; use 0.0.0.0 to allow other devices)
      --token <t>      Require this access token ("auto" generates one)
      --data-dir <d>   Where docket.db lives (default ~/.docket)
      --open           Open the web UI in your browser after starting
  -h, --help           Show this help
  -v, --version        Show the version

Settings passed to "service install" are saved to ~/.docket/config.json.
Docs: ${PKG.homepage || 'https://github.com/singergiant/docket'}`;

const OPTIONS = {
  port: { type: 'string', short: 'p' },
  host: { type: 'string' },
  token: { type: 'string' },
  'data-dir': { type: 'string' },
  open: { type: 'boolean' },
  'log-file': { type: 'string' }, // used by the background service
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
};

function fail(msg) {
  console.error(`docket: ${msg}`);
  process.exit(1);
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({ options: OPTIONS, allowPositionals: true, strict: true });
  } catch (err) {
    fail(`${err.message}\nRun "docket --help" for usage.`);
  }
  const { values, positionals } = parsed;
  if (values.version) return console.log(PKG.version);
  if (values.help) return console.log(HELP);

  const [cmd = 'start', ...rest] = positionals;
  const cfgMod = await import('./config.js');

  const overrides = {};
  if (values.port !== undefined) {
    const n = Number(values.port);
    if (!Number.isInteger(n) || n < 1 || n > 65535) fail(`invalid port "${values.port}"`);
    overrides.port = n;
  }
  if (values.host !== undefined) overrides.host = values.host;
  if (values.token !== undefined) overrides.token = values.token === 'auto' ? cfgMod.generateToken() : values.token;
  if (values['data-dir'] !== undefined) overrides.dataDir = path.resolve(values['data-dir']);

  switch (cmd) {
    case 'start':
      return start(cfgMod, overrides, values.open, values['log-file']);
    case 'service': {
      const svc = await import('./service.js');
      return svc.run(rest[0], { overrides, root: ROOT, pkg: PKG });
    }
    case 'config':
      return config(cfgMod, rest);
    case 'url': {
      const s = cfgMod.resolveSettings(overrides);
      const base = `http://${cfgMod.browserHost(s.host)}:${s.port}`;
      console.log(`Web UI:  ${base}\nMCP:     ${base}/mcp`);
      return;
    }
    default:
      fail(`unknown command "${cmd}". Run "docket --help".`);
  }
}

function redirectToLog(file, home) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const out = fs.createWriteStream(file, { flags: 'a' });
  const write = (level) => (...args) =>
    out.write(`${new Date().toISOString()} ${level} ${args.map((a) => (typeof a === 'string' ? a : a?.stack || JSON.stringify(a))).join(' ')}\n`);
  console.log = write('info');
  console.warn = write('warn');
  console.error = write('error');
  process.on('uncaughtException', (err) => {
    console.error('Uncaught:', err);
    out.end(() => process.exit(1));
  });
  const pidFile = path.join(home, 'docket.pid');
  fs.writeFileSync(pidFile, String(process.pid));
  process.on('exit', () => {
    try {
      if (fs.readFileSync(pidFile, 'utf8').trim() === String(process.pid)) fs.rmSync(pidFile);
    } catch {
      /* ignore */
    }
  });
}

async function start(cfgMod, overrides, open, logFile) {
  if (logFile) redirectToLog(path.resolve(logFile), cfgMod.docketHome());
  if (nodeTooOld()) {
    fail(
      `Docket needs Node.js ${MIN_NODE.join('.')} or newer (built-in SQLite); you have ${process.versions.node}.\n` +
        'Install a current Node from https://nodejs.org, or run the Docker image instead.'
    );
  }
  const s = cfgMod.resolveSettings(overrides);
  fs.mkdirSync(s.dataDir, { recursive: true });

  process.env.HOST = s.host;
  process.env.PORT = String(s.port);
  process.env.DATA_DIR = s.dataDir;
  process.env.STATIC_DIR = path.join(ROOT, 'web', 'dist');
  if (s.token) process.env.DOCKET_TOKEN = s.token;

  if (!fs.existsSync(path.join(process.env.STATIC_DIR, 'index.html'))) {
    console.warn('[docket] Web UI bundle missing (web/dist). Run "npm run build" if you are working from source.');
  }

  // node:sqlite is stable in practice but still flagged experimental; keep the console clean.
  process.removeAllListeners('warning');
  process.on('warning', (w) => {
    if (w.name !== 'ExperimentalWarning') console.warn(w);
  });

  const server = await import('../server/index.js');
  await server.ready;

  const base = `http://${cfgMod.browserHost(s.host)}:${s.port}`;
  console.log(`\n  Docket is running:  ${base}\n  MCP endpoint:       ${base}/mcp`);
  if (overrides.token && overrides.token !== cfgMod.readConfig().token) {
    console.log(`  Access token:       ${s.token}`);
  }
  if (!cfgMod.isLoopback(s.host) && !s.token) {
    console.warn(
      '\n  WARNING: listening on a network address with no access token. Anyone who can reach this port can\n' +
        '  read and change your backlog. Set one with: docket config set token auto'
    );
  }
  if (!logFile) {
    console.log('  Press Ctrl+C to stop, or run "docket service install" to keep it running in the background.\n');
  }
  if (open) openBrowser(base);
}

function openBrowser(url) {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]];
  try {
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  } catch {
    /* no browser available */
  }
}

function config(cfgMod, [action = 'get', key, value]) {
  const cfg = cfgMod.readConfig();
  if (action === 'get') {
    if (key) {
      const v = cfgMod.resolveSettings()[key];
      if (v === undefined) fail(`unknown key "${key}" (keys: ${cfgMod.KEYS.join(', ')})`);
      return console.log(v);
    }
    const s = cfgMod.resolveSettings();
    console.log(`Config file: ${cfgMod.configPath()}`);
    for (const k of cfgMod.KEYS) {
      const shown = k === 'token' ? (s.token ? `${s.token.slice(0, 4)}… (set; "docket config get token" to show)` : '(none — auth off)') : s[k];
      console.log(`  ${k.padEnd(8)} ${shown}${cfg[k] === undefined ? '  [default]' : ''}`);
    }
    return;
  }
  if (!cfgMod.KEYS.includes(key)) fail(`unknown key "${key}" (keys: ${cfgMod.KEYS.join(', ')})`);
  if (action === 'set') {
    if (value === undefined) fail(`usage: docket config set ${key} <value>`);
    let v = value;
    if (key === 'port') {
      v = Number(value);
      if (!Number.isInteger(v) || v < 1 || v > 65535) fail(`invalid port "${value}"`);
    }
    if (key === 'token' && value === 'auto') v = cfgMod.generateToken();
    if (key === 'dataDir') v = path.resolve(value);
    cfgMod.writeConfig({ ...cfg, [key]: v });
    console.log(key === 'token' ? `Saved. Access token: ${v}` : `Saved ${key} = ${v}`);
  } else if (action === 'unset') {
    delete cfg[key];
    cfgMod.writeConfig(cfg);
    console.log(`Removed ${key}`);
  } else {
    fail(`unknown config action "${action}" (get, set, unset)`);
  }
  console.log('Restart Docket for changes to take effect ("docket service install" restarts the background service).');
}

main().catch((err) => fail(process.env.DOCKET_DEBUG ? err.stack : err.message));
