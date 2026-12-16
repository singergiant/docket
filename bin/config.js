// Persistent CLI settings for `docket` installs (not used by the Docker image).
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULTS = { port: 8440, host: '127.0.0.1', token: '' };
export const KEYS = ['port', 'host', 'token', 'dataDir'];

export function docketHome() {
  return path.resolve(process.env.DOCKET_HOME || path.join(os.homedir(), '.docket'));
}

export function configPath() {
  return path.join(docketHome(), 'config.json');
}

export function logPath() {
  return path.join(docketHome(), 'docket.log');
}

export function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath(), 'utf8'));
  } catch {
    return {};
  }
}

export function writeConfig(cfg) {
  fs.mkdirSync(docketHome(), { recursive: true, mode: 0o700 });
  const clean = Object.fromEntries(Object.entries(cfg).filter(([, v]) => v !== undefined && v !== ''));
  fs.writeFileSync(configPath(), `${JSON.stringify(clean, null, 2)}\n`, { mode: 0o600 });
  try {
    fs.chmodSync(configPath(), 0o600); // tighten if the file already existed
  } catch {
    /* not supported on Windows */
  }
}

export function generateToken() {
  return crypto.randomBytes(24).toString('base64url');
}

/** Effective settings: defaults < config file < explicit overrides. */
export function resolveSettings(overrides = {}) {
  const cfg = readConfig();
  const pick = (k) => (overrides[k] !== undefined ? overrides[k] : cfg[k] !== undefined ? cfg[k] : DEFAULTS[k]);
  return {
    port: Number(pick('port')),
    host: String(pick('host')),
    token: String(pick('token') || ''),
    dataDir: path.resolve(String(pick('dataDir') || docketHome())),
  };
}

export function isLoopback(host) {
  return host === 'localhost' || host === '::1' || /^127\./.test(host);
}

export function browserHost(host) {
  return host === '0.0.0.0' || host === '::' ? 'localhost' : host;
}
