import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectAllProjectIcons, initDb } from './db.js';
import { handleApiRequest } from './api.js';
import { handleMcpRequest } from './mcp.js';
import { authEnabled, isAuthorized, requiresAuth, sendUnauthorized } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 8440);
const DATA_DIR = process.env.DATA_DIR || '/data';
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'docket.db');
const STATIC_DIR = process.env.STATIC_DIR || path.resolve(__dirname, '../web/dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error(`Invalid JSON: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end();
    return;
  }

  let safePath = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (!safePath) safePath = 'index.html';

  const resolved = path.resolve(STATIC_DIR, safePath);
  if (!resolved.startsWith(STATIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let targetFile = resolved;
  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    // SPA fallback to index.html
    targetFile = path.join(STATIC_DIR, 'index.html');
  }

  if (!fs.existsSync(targetFile)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend bundle not found. Run web build.');
    return;
  }

  const ext = path.extname(targetFile).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isHashedAsset = targetFile.includes(`${path.sep}assets${path.sep}`);

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  fs.createReadStream(targetFile).pipe(res);
}

initDb(DB_PATH);
try {
  const found = detectAllProjectIcons();
  if (found) console.log(`[docket] Detected ${found} project icon(s) from workspace folders`);
} catch (err) {
  console.warn('[docket] Icon detection failed:', err.message);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (req.method !== 'OPTIONS' && requiresAuth(url.pathname) && !isAuthorized(req)) {
      return sendUnauthorized(req, res, url.pathname);
    }

    if (url.pathname === '/mcp') {
      return await handleMcpRequest(req, res, readJsonBody);
    }

    if (url.pathname.startsWith('/api/')) {
      return await handleApiRequest(req, res, url, readJsonBody);
    }

    return serveStatic(req, res, url.pathname);
  } catch (err) {
    console.error('[docket] Unhandled error:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[docket] Port ${PORT} is already in use. Is Docket already running? Use a different port with --port or PORT.`);
  } else if (err.code === 'EACCES') {
    console.error(`[docket] No permission to listen on ${HOST}:${PORT}.`);
  } else {
    console.error('[docket] Server error:', err);
  }
  process.exit(1);
});

let markReady;
// Resolves once the server is listening (used by the CLI to print its banner at the right time).
export const ready = new Promise((resolve) => {
  markReady = resolve;
});

server.listen(PORT, HOST, () => {
  markReady();
  console.log(`[docket] Listening on http://${HOST}:${PORT}`);
  console.log(`[docket] Database: ${DB_PATH}`);
  console.log(`[docket] MCP endpoint: http://${HOST}:${PORT}/mcp`);
  console.log(
    authEnabled()
      ? '[docket] Auth: DOCKET_TOKEN set — API and MCP require a bearer token'
      : '[docket] Auth: disabled (DOCKET_TOKEN unset) — only expose Docket on a trusted network'
  );
});

function shutdown(signal) {
  console.log(`[docket] Received ${signal}, shutting down...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
