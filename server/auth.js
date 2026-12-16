// Optional shared-token auth (DOCKET_TOKEN).
//
// When DOCKET_TOKEN is unset, Docket is open (intended for private networks
// such as a LAN or Tailscale). When it is set, /mcp and /api/* require either:
//   - `Authorization: Bearer <token>`  (coding agents, scripts), or
//   - the HttpOnly `docket_session` cookie set by POST /api/auth/login (web UI;
//     a cookie lets <img>, EventSource and plain links work without headers).
import crypto from 'node:crypto';

const TOKEN = (process.env.DOCKET_TOKEN || '').trim();
const COOKIE_NAME = 'docket_session';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

// The cookie holds a derived value, not the raw token, so it is never echoed back.
const SESSION_VALUE = TOKEN
  ? crypto.createHmac('sha256', TOKEN).update('docket-session-v1').digest('base64url')
  : '';

// Endpoints reachable without credentials even when auth is on.
const PUBLIC_API_PATHS = new Set(['/api/health', '/api/auth/login', '/api/auth/logout', '/api/auth/status']);

export function authEnabled() {
  return Boolean(TOKEN);
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function checkToken(candidate) {
  if (!TOKEN) return true;
  return typeof candidate === 'string' && safeEqual(candidate.trim(), TOKEN);
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (k) out[k] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

export function isAuthorized(req) {
  if (!TOKEN) return true;
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (match && checkToken(match[1])) return true;
  const cookie = parseCookies(req.headers.cookie)[COOKIE_NAME];
  return Boolean(cookie) && safeEqual(cookie, SESSION_VALUE);
}

export function requiresAuth(pathname) {
  if (!TOKEN) return false;
  if (pathname === '/mcp') return true;
  if (pathname.startsWith('/api/')) return !PUBLIC_API_PATHS.has(pathname);
  return false; // static frontend bundle is public; it holds no data
}

function isHttps(req) {
  return String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || Boolean(req.socket?.encrypted);
}

export function sessionCookie(req) {
  const parts = [
    `${COOKIE_NAME}=${SESSION_VALUE}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${COOKIE_MAX_AGE}`,
  ];
  if (isHttps(req)) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
}

export function sendUnauthorized(req, res, pathname) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'WWW-Authenticate': 'Bearer realm="docket"',
  };
  if (pathname === '/mcp') {
    headers['Access-Control-Allow-Origin'] = '*';
    res.writeHead(401, headers);
    res.end(
      JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32001, message: 'Unauthorized: send "Authorization: Bearer <DOCKET_TOKEN>"' },
      })
    );
    return;
  }
  res.writeHead(401, headers);
  res.end(JSON.stringify({ error: 'Unauthorized', auth_required: true }));
}
