import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Check, Copy, Cpu, ExternalLink, KeyRound, Lock, X } from 'lucide-react';
import { api, copyToClipboard } from '../api.js';
import { buildClientSetups, mcpUrlFor } from '../agentSetup.js';

const TAB_KEY = 'docket_connect_tab';

function readTab() {
  try {
    return localStorage.getItem(TAB_KEY) || 'claude';
  } catch {
    return 'claude';
  }
}

function CopyButton({ id, text, copiedId, onCopy, label }) {
  return (
    <button
      type="button"
      onClick={() => onCopy(id, text)}
      className="px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs flex items-center gap-1 hover:bg-[var(--surface-hover)] shrink-0"
    >
      {copiedId === id ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
      {label || 'Copy'}
    </button>
  );
}

export function McpModal({ onClose, onToast }) {
  const [health, setHealth] = useState(null);
  const [copiedId, setCopiedId] = useState('');
  const [tab, setTab] = useState(readTab);
  const [token, setToken] = useState('');

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
  }, []);

  const mcpUrl = mcpUrlFor(window.location.origin);
  const authRequired = Boolean(health?.auth_required);

  const setups = useMemo(
    () => buildClientSetups({ url: mcpUrl, authRequired, token }),
    [mcpUrl, authRequired, token]
  );
  const active = setups.find((s) => s.id === tab) || setups[0];

  function pickTab(id) {
    setTab(id);
    try {
      localStorage.setItem(TAB_KEY, id);
    } catch {
      /* ignore */
    }
  }

  async function doCopy(id, text) {
    await copyToClipboard(text);
    setCopiedId(id);
    onToast?.('Copied to clipboard');
    setTimeout(() => setCopiedId(''), 1800);
  }

  const examplePrompts = [
    {
      id: 'active',
      label: 'Work through Active items',
      text: 'Check our Docket project and work through the Active items in priority order.',
    },
    {
      id: 'triage',
      label: 'Review backlog & triage into Active',
      text: 'Read our Docket backlog for this project, summarize open items, and suggest what we should move into Active.',
    },
    {
      id: 'single',
      label: 'Pull a specific item by key',
      text: 'Pull KEY-1 from Docket, mark it in_progress, implement it, post a summary comment, and mark it done.',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs pt-[max(1rem,env(safe-area-inset-top))] sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl bg-[var(--surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden max-h-[85dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
              <Bot size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold truncate">Connect a coding agent</h2>
              <p className="text-xs text-[var(--text-muted)] truncate">
                Claude Code, Codex, Gemini, Cursor, VS Code, T3 Code, or any MCP client
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="shrink-0 w-9 h-9 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text)] hover:bg-[var(--surface-hover)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-4 sm:p-5 space-y-5 overflow-y-auto text-sm">
          {/* Endpoint + auth */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              MCP endpoint (Streamable HTTP)
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
              <div className="font-mono text-xs truncate min-w-0">{mcpUrl}</div>
              <CopyButton id="url" text={mcpUrl} copiedId={copiedId} onCopy={doCopy} />
            </div>
            {health &&
              (authRequired ? (
                <div className="space-y-2">
                  <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                    <Lock size={12} className="text-amber-400" />
                    Token auth is on. Agents must send <code className="font-mono">Authorization: Bearer &lt;DOCKET_TOKEN&gt;</code>.
                  </p>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus-within:border-indigo-500">
                    <KeyRound size={14} className="text-[var(--text-subtle)] shrink-0" />
                    <input
                      type="password"
                      autoComplete="off"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder="Optional: paste your token to fill it into the snippets"
                      className="flex-1 min-w-0 bg-transparent outline-none text-xs font-mono"
                    />
                  </label>
                  <p className="text-[11px] text-[var(--text-subtle)]">
                    The token stays in this page only and isn&apos;t saved.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)] flex items-start gap-1.5">
                  <Lock size={12} className="text-[var(--text-subtle)] mt-0.5 shrink-0" />
                  <span>
                    No token required. Set <code className="font-mono">DOCKET_TOKEN</code> on the server if Docket is
                    reachable from outside a trusted network.
                  </span>
                </p>
              ))}
          </div>

          {/* Client tabs */}
          <div className="space-y-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
              {setups.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => pickTab(s.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border ${
                    s.id === active.id
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-[var(--text-muted)]">{active.blurb}</p>
            {active.steps.map((step, i) => {
              const stepId = `${active.id}-${i}`;
              return (
                <div key={stepId} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-medium">{step.title}</div>
                    {step.code && <CopyButton id={stepId} text={step.code} copiedId={copiedId} onCopy={doCopy} />}
                  </div>
                  {step.code && (
                    <pre className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] font-mono text-[11px] leading-relaxed overflow-x-auto whitespace-pre">
                      {step.code}
                    </pre>
                  )}
                  {step.href && (
                    <a
                      href={step.href}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                    >
                      {step.hrefLabel} <ExternalLink size={12} />
                    </a>
                  )}
                  {step.note && <p className="text-[11px] text-[var(--text-subtle)]">{step.note}</p>}
                </div>
              );
            })}
          </div>

          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-3">
            <Cpu size={18} className="text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold text-emerald-300 text-sm">Automatic project matching</p>
              <p className="text-[var(--text-muted)] mt-1">
                Once connected, agents call <code className="font-mono text-indigo-300">docket_resolve_project</code> with
                their working folder or git remote. Set each project&apos;s workspace path or repo in Project Settings and
                agents find the right backlog, even inside git worktrees.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              Example prompts
            </div>
            <div className="space-y-2">
              {examplePrompts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium">{p.label}</div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">&ldquo;{p.text}&rdquo;</p>
                  </div>
                  <CopyButton id={p.id} text={p.text} copiedId={copiedId} onCopy={doCopy} />
                </div>
              ))}
            </div>
          </div>

          {health?.mcp_tools && (
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                Available agent tools ({health.mcp_tools.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {health.mcp_tools.map((t) => (
                  <div key={t.name} className="px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)]">
                    <div className="font-mono text-xs text-indigo-400">{t.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-0.5">{t.description}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="text-xs text-[var(--text-subtle)] flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
            <span className="truncate">
              Markdown briefs: <code className="font-mono">/api/projects/KEY/brief.md</code>
            </span>
            <a
              href="/api/health"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-indigo-400 hover:underline shrink-0"
            >
              Health <ExternalLink size={12} />
            </a>
          </div>
        </div>

        <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-[var(--border)] bg-[var(--surface)] flex justify-end safe-bottom">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
