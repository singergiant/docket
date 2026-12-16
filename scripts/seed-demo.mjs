#!/usr/bin/env node
// Fills a Docket instance with realistic demo data (for screenshots and trying things out).
//   node scripts/seed-demo.mjs [baseUrl]        default http://127.0.0.1:8440
//   DOCKET_TOKEN=... node scripts/seed-demo.mjs  when token auth is on
// Use a throwaway instance: it adds projects, it doesn't clean up.

const BASE = (process.argv[2] || 'http://127.0.0.1:8440').replace(/\/+$/, '');
const headers = { 'Content-Type': 'application/json' };
if (process.env.DOCKET_TOKEN) headers.Authorization = `Bearer ${process.env.DOCKET_TOKEN}`;

async function call(method, path, body) {
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${data.error || ''}`);
  return data;
}

const done = (text) => ({ text, done: true });

const PROJECTS = [
  {
    project: {
      name: 'Lumen',
      key: 'LUM',
      description: 'Photo journaling web app — Next.js + Postgres.',
      color: '#6366f1',
      workspace_path: '~/code/lumen',
      repo_identity: 'github.com/acme/lumen',
      device: 'MacBook',
    },
    items: [
      {
        title: 'Offline mode for the journal editor',
        type: 'feature',
        priority: 'high',
        status: 'in_progress',
        active: true,
        labels: ['editor', 'pwa'],
        description:
          'Entries written without a connection should save locally and sync when back online.\n\n- Queue writes in IndexedDB\n- Show a subtle "offline" pill in the toolbar\n- Resolve conflicts by last-write-wins per field',
        checklist: [done('IndexedDB write queue'), done('Offline indicator in toolbar'), 'Background sync on reconnect', 'Conflict handling tests'],
        comments: [
          { author: 'Claude Code', author_type: 'agent', body: 'Started on this. Write queue lives in `lib/offline/queue.ts`; toolbar pill added. Next: background sync via the `online` event.' },
        ],
      },
      {
        title: 'Images upload twice on slow connections',
        type: 'bug',
        priority: 'urgent',
        status: 'in_review',
        active: true,
        labels: ['uploads'],
        description: 'Retry logic fires before the first request times out, so large photos get duplicated.',
        checklist: [done('Reproduce with network throttling'), done('Add idempotency key to upload API'), done('Regression test')],
        comments: [
          { author: 'Codex', author_type: 'agent', body: 'Fixed in `api/upload.ts` with an idempotency key; added `upload.retry.test.ts`. All 142 tests pass. Commit `a1c9e2f`.' },
          { author: 'you', author_type: 'human', body: 'Looks good, will verify on my phone tonight.' },
        ],
      },
      {
        title: 'Weekly "on this day" email digest',
        type: 'feature',
        priority: 'medium',
        status: 'todo',
        active: true,
        labels: ['email'],
        checklist: ['Template with 3 photo highlights', 'Unsubscribe link', 'Cron job + rate limiting'],
      },
      {
        title: 'Upgrade to React 19 compiler',
        type: 'task',
        priority: 'medium',
        status: 'todo',
        active: true,
        labels: ['deps'],
      },
      {
        title: 'Shared albums with comments',
        type: 'idea',
        priority: 'low',
        labels: ['social'],
        description: 'Let a journal be shared with family; each photo gets a comment thread.',
      },
      { title: 'Dark mode for the public share page', type: 'feature', priority: 'low', labels: ['ui'] },
      { title: 'Export journal as PDF book', type: 'feature', priority: 'medium', labels: ['export'] },
      { title: 'Search is slow above 5k entries', type: 'bug', priority: 'high', labels: ['perf', 'search'] },
      { title: 'Migrate image storage to R2', type: 'task', priority: 'medium', status: 'done', active: true, labels: ['infra'] },
      { title: 'Tag autocomplete in editor', type: 'feature', priority: 'medium', status: 'done', active: true, labels: ['editor'] },
    ],
  },
  {
    project: {
      name: 'Harbor CLI',
      key: 'HRB',
      description: 'Rust CLI for managing container deployments.',
      color: '#10b981',
      workspace_path: '~/code/harbor',
      repo_identity: 'github.com/acme/harbor',
      device: 'Linux',
    },
    items: [
      { title: 'harbor logs --follow across replicas', type: 'feature', priority: 'high', status: 'in_progress', active: true, checklist: [done('Multiplex streams'), 'Color by replica', 'Docs'] },
      { title: 'Panic when config file is empty', type: 'bug', priority: 'urgent', active: true },
      { title: 'Shell completions for zsh and fish', type: 'task', priority: 'medium', active: true },
      { title: 'Plugin system for custom deploy targets', type: 'idea', priority: 'low' },
      { title: 'Publish Homebrew formula', type: 'task', priority: 'medium' },
    ],
  },
  {
    project: {
      name: 'Field Notes',
      key: 'FN',
      description: 'iOS app for birdwatchers — SwiftUI.',
      color: '#f59e0b',
      workspace_path: '~/code/field-notes',
      repo_identity: 'github.com/acme/field-notes',
      device: 'MacBook',
    },
    items: [
      { title: 'Sightings map with clustering', type: 'feature', priority: 'high', active: true, status: 'in_progress' },
      { title: 'Widget: today’s sightings count', type: 'feature', priority: 'medium', active: true },
      { title: 'Crash when denying location permission', type: 'bug', priority: 'high', active: true, status: 'blocked' },
      { title: 'Bird call recognition (on-device)', type: 'idea', priority: 'low' },
    ],
  },
  {
    project: {
      name: 'Dotfiles',
      key: 'DOT',
      description: 'Personal shell, editor and machine setup.',
      color: '#ec4899',
      workspace_path: '~/dotfiles',
      device: 'Linux',
    },
    items: [
      { title: 'Bootstrap script for a fresh Mac', type: 'task', priority: 'medium', active: true },
      { title: 'Switch prompt to starship', type: 'task', priority: 'low', status: 'done', active: true },
    ],
  },
];

async function main() {
  await call('GET', '/api/health');
  for (const { project, items } of PROJECTS) {
    const { project: p } = await call('POST', '/api/projects', project);
    for (const { comments = [], ...item } of items) {
      const { item: created } = await call('POST', `/api/projects/${p.id}/items`, item);
      for (const c of comments) await call('POST', `/api/items/${created.id}/comments`, c);
    }
    console.log(`Seeded ${p.key} (${items.length} items)`);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
