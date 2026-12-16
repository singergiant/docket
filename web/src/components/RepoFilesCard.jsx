import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileCode2 } from 'lucide-react';
import { api, copyToClipboard } from '../api.js';
import { buildRepoFiles, mcpUrlFor } from '../agentSetup.js';

export function RepoFilesCard({ project, onToast }) {
  const [authRequired, setAuthRequired] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [open, setOpen] = useState('agents');

  useEffect(() => {
    api.health().then((h) => setAuthRequired(Boolean(h.auth_required))).catch(() => {});
  }, []);

  const files = useMemo(
    () => buildRepoFiles({ url: mcpUrlFor(window.location.origin), authRequired, project }),
    [authRequired, project]
  );
  const active = files.find((f) => f.id === open) || files[0];

  async function copy(f) {
    await copyToClipboard(f.code);
    setCopiedId(f.id);
    onToast?.(`Copied ${f.filename}`);
    setTimeout(() => setCopiedId(''), 1800);
  }

  return (
    <div className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-3">
      <div>
        <div className="text-sm font-semibold flex items-center gap-1.5">
          <FileCode2 size={15} className="text-indigo-400" />
          Agent files for this repo
        </div>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Commit these so anyone who clones the repo gets Docket connected and knows the backlog is{' '}
          <span className="font-mono text-[var(--text)]">{project.key}</span>.
          {authRequired && ' Tokens are referenced via DOCKET_TOKEN, never written into the files.'}
        </p>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {files.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setOpen(f.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono whitespace-nowrap border ${
              f.id === active.id
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            {f.filename}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-[var(--text-subtle)]">{active.blurb}</p>
        <button
          type="button"
          onClick={() => copy(active)}
          className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-xs flex items-center gap-1 hover:bg-[var(--surface-hover)] shrink-0"
        >
          {copiedId === active.id ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
          Copy
        </button>
      </div>
      <pre className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] font-mono text-[11px] leading-relaxed overflow-x-auto whitespace-pre max-h-72">
        {active.code}
      </pre>
    </div>
  );
}
