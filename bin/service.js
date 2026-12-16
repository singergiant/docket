// `docket service ...` — keep Docket running in the background, started at login.
//   Linux:   systemd user unit   ~/.config/systemd/user/docket.service
//   macOS:   LaunchAgent         ~/Library/LaunchAgents/dev.docket.server.plist
//   Windows: hidden launcher in the Startup folder (Docket.vbs)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { docketHome, logPath, readConfig, resolveSettings, writeConfig, browserHost } from './config.js';

const LABEL = 'dev.docket.server';
const PID_FILE = () => path.join(docketHome(), 'docket.pid');

function sh(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}

function trySh(cmd, args) {
  try {
    return { ok: true, out: sh(cmd, args) };
  } catch (err) {
    return { ok: false, out: `${err.stdout || ''}${err.stderr || err.message}` };
  }
}

function paths() {
  const home = os.homedir();
  return {
    systemd: path.join(home, '.config', 'systemd', 'user', 'docket.service'),
    launchd: path.join(home, 'Library', 'LaunchAgents', `${LABEL}.plist`),
    winStartup: path.join(
      process.env.APPDATA || path.join(home, 'AppData', 'Roaming'),
      'Microsoft',
      'Windows',
      'Start Menu',
      'Programs',
      'Startup',
      'Docket.vbs'
    ),
  };
}

function readPid() {
  try {
    const pid = Number(fs.readFileSync(PID_FILE(), 'utf8').trim());
    if (!pid) return null;
    process.kill(pid, 0); // throws if not running
    return pid;
  } catch {
    return null;
  }
}

function stopPid() {
  const pid = readPid();
  if (!pid) return;
  try {
    process.kill(pid);
  } catch {
    /* already gone */
  }
}

/**
 * The service must point at a stable copy of Docket. A copy run through `npx` lives in npm's
 * cache, which can be cleared at any time, so install it globally first.
 */
function stableScript(root, pkg) {
  const local = path.join(root, 'bin', 'docket.js');
  if (!root.split(path.sep).includes('_npx')) return local;

  const spec = `${pkg.name}@${pkg.version}`;
  console.log(`Running from the npx cache, so installing ${spec} globally first (npm install -g ${spec})...`);
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const res = spawnSyncInherit(npm, ['install', '-g', spec]);
  if (res !== 0) {
    console.error(
      `\nGlobal install failed. Install it yourself, then re-run the service command:\n` +
        `  npm install -g ${spec}\n  docket service install`
    );
    process.exit(1);
  }
  const prefix = sh(npm, ['prefix', '-g'], { shell: process.platform === 'win32' }).trim();
  const script =
    process.platform === 'win32'
      ? path.join(prefix, 'node_modules', pkg.name, 'bin', 'docket.js')
      : path.join(prefix, 'lib', 'node_modules', pkg.name, 'bin', 'docket.js');
  if (!fs.existsSync(script)) {
    console.error(`Installed, but could not find ${script}. Run "docket service install" from the global install.`);
    process.exit(1);
  }
  return script;
}

function spawnSyncInherit(cmd, args) {
  try {
    execFileSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
    return 0;
  } catch (err) {
    return err.status ?? 1;
  }
}

// ---------- Linux (systemd --user) ----------
function linuxInstall(node, script) {
  if (!trySh('systemctl', ['--user', '--version']).ok) {
    throw new Error(
      'systemd user services are not available here (common in WSL or containers).\n' +
        'Run "docket start" in a terminal multiplexer, or use the Docker image instead.'
    );
  }
  const unit = `[Unit]
Description=Docket backlog and MCP server
After=network-online.target

[Service]
ExecStart="${node}" "${script}" start --log-file "${logPath()}"
Environment=DOCKET_HOME=${docketHome()}
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
`;
  const file = paths().systemd;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, unit);
  sh('systemctl', ['--user', 'daemon-reload']);
  sh('systemctl', ['--user', 'enable', 'docket.service']);
  sh('systemctl', ['--user', 'restart', 'docket.service']);
  const linger = trySh('loginctl', ['show-user', os.userInfo().username, '--property=Linger']);
  if (linger.ok && !/Linger=yes/.test(linger.out)) {
    console.log(
      'Tip: Docket starts when you log in. To start it at boot without logging in, run:\n' +
        `  sudo loginctl enable-linger ${os.userInfo().username}`
    );
  }
}

function linuxUninstall() {
  trySh('systemctl', ['--user', 'disable', '--now', 'docket.service']);
  fs.rmSync(paths().systemd, { force: true });
  trySh('systemctl', ['--user', 'daemon-reload']);
}

// ---------- macOS (launchd) ----------
function xml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function macInstall(node, script) {
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(node)}</string>
    <string>${xml(script)}</string>
    <string>start</string>
    <string>--log-file</string>
    <string>${xml(logPath())}</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict><key>DOCKET_HOME</key><string>${xml(docketHome())}</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
</dict>
</plist>
`;
  const file = paths().launchd;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, plist);
  const domain = `gui/${process.getuid()}`;
  trySh('launchctl', ['bootout', `${domain}/${LABEL}`]);
  sh('launchctl', ['bootstrap', domain, file]);
}

function macUninstall() {
  trySh('launchctl', ['bootout', `gui/${process.getuid()}/${LABEL}`]);
  fs.rmSync(paths().launchd, { force: true });
}

// ---------- Windows (Startup folder) ----------
function winInstall(node, script) {
  const q = (s) => `""${s}""`; // a quoted argument inside a VBScript string literal
  const cmd = `${q(node)} ${q(script)} start --log-file ${q(logPath())}`;
  const vbs = `' Starts Docket hidden at login. Remove with: docket service uninstall
Set env = CreateObject("WScript.Shell").Environment("PROCESS")
env("DOCKET_HOME") = "${docketHome()}"
CreateObject("WScript.Shell").Run "${cmd}", 0, False
`;
  const file = paths().winStartup;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, vbs);
  stopPid();
  spawn('wscript.exe', [file], { detached: true, stdio: 'ignore' }).unref();
}

function winUninstall() {
  fs.rmSync(paths().winStartup, { force: true });
  stopPid();
}

// ---------- shared ----------
function installedFile() {
  const p = paths();
  return process.platform === 'darwin' ? p.launchd : process.platform === 'win32' ? p.winStartup : p.systemd;
}

function tail(file, lines = 40) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    return text.split('\n').slice(-lines - 1).join('\n');
  } catch {
    return '(no log yet)';
  }
}

async function waitForHealth(url, ms = 8000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

export async function run(action, { overrides, root, pkg }) {
  const platform = process.platform;
  if (!['linux', 'darwin', 'win32'].includes(platform)) throw new Error(`service is not supported on ${platform}`);

  switch (action) {
    case 'install': {
      if (Object.keys(overrides).length) writeConfig({ ...readConfig(), ...overrides });
      const s = resolveSettings();
      fs.mkdirSync(docketHome(), { recursive: true });
      const script = stableScript(root, pkg);
      const node = process.execPath;
      if (platform === 'linux') linuxInstall(node, script);
      else if (platform === 'darwin') macInstall(node, script);
      else winInstall(node, script);

      const base = `http://${browserHost(s.host)}:${s.port}`;
      const up = await waitForHealth(base);
      console.log(
        up
          ? `\nDocket is running in the background and will start automatically when you log in.\n  Web UI: ${base}\n  MCP:    ${base}/mcp`
          : `\nService installed, but Docket did not answer at ${base} yet. Check: docket service logs`
      );
      if (s.token) console.log('  Token auth is on ("docket config get token" shows it).');
      console.log('Stop and remove it with: docket service uninstall');
      return;
    }
    case 'uninstall':
    case 'remove': {
      if (platform === 'linux') linuxUninstall();
      else if (platform === 'darwin') macUninstall();
      else winUninstall();
      console.log(`Docket background service removed. Your data in ${resolveSettings().dataDir} is untouched.`);
      return;
    }
    case 'status': {
      const installed = fs.existsSync(installedFile());
      const s = resolveSettings();
      const base = `http://${browserHost(s.host)}:${s.port}`;
      const up = await waitForHealth(base, 1200);
      console.log(`Service:  ${installed ? `installed (${installedFile()})` : 'not installed'}`);
      console.log(`Server:   ${up ? `running at ${base}` : 'not responding'}`);
      console.log(`Logs:     ${logPath()}`);
      return;
    }
    case 'logs':
      console.log(tail(logPath()));
      return;
    case 'restart': {
      if (!fs.existsSync(installedFile())) throw new Error('service not installed. Run "docket service install".');
      return run('install', { overrides: {}, root, pkg });
    }
    default:
      console.log('Usage: docket service <install | uninstall | status | logs | restart>');
      process.exit(action ? 1 : 0);
  }
}
