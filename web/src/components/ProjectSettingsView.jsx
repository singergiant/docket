import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  Copy,
  FileText,
  FolderGit2,
  ScanSearch,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, copyToClipboard } from '../api.js';
import { PROJECT_COLORS } from '../constants.js';
import { ProjectIcon } from './Badges.jsx';
import { RepoFilesCard } from './RepoFilesCard.jsx';

export function ProjectSettingsView({
  project,
  onUpdateProject,
  onDeleteProject,
  onProjectChanged,
  onToast,
}) {
  const iconInputRef = useRef(null);
  const [iconBusy, setIconBusy] = useState(false);

  async function runIconAction(fn, successMsg) {
    setIconBusy(true);
    try {
      const result = await fn();
      await onProjectChanged?.();
      const msg = typeof successMsg === 'function' ? successMsg(result) : successMsg;
      if (msg) onToast?.(msg.text || msg, msg.tone);
    } catch (err) {
      onToast?.(err.message, 'error');
    } finally {
      setIconBusy(false);
    }
  }

  const [name, setName] = useState(project.name);
  const [key, setKey] = useState(project.key);
  const [description, setDescription] = useState(project.description || '');
  const [color, setColor] = useState(project.color || PROJECT_COLORS[0]);
  const [workspacePath, setWorkspacePath] = useState(project.workspace_path || '');
  const [repoIdentity, setRepoIdentity] = useState(project.repo_identity || '');
  const [t3ProjectId, setT3ProjectId] = useState(project.t3_project_id || '');
  const [device, setDevice] = useState(project.device || '');
  const [aliasesRaw, setAliasesRaw] = useState((project.aliases || []).join(', '));
  const [saving, setSaving] = useState(false);

  // In-app Markdown Brief viewer modal (so mobile PWA always has a clear close button)
  const [briefOpen, setBriefOpen] = useState(false);
  const [briefText, setBriefText] = useState('');
  const [briefLoading, setBriefLoading] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);

  useEffect(() => {
    setName(project.name);
    setKey(project.key);
    setDescription(project.description || '');
    setColor(project.color || PROJECT_COLORS[0]);
    setWorkspacePath(project.workspace_path || '');
    setRepoIdentity(project.repo_identity || '');
    setT3ProjectId(project.t3_project_id || '');
    setDevice(project.device || '');
    setAliasesRaw((project.aliases || []).join(', '));
  }, [project.id, project.updated_at]);

  async function handleSave(e) {
    e.preventDefault();
    const cleanedKey = key.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (cleanedKey.length < 2) {
      onToast?.('Project key must be 2-8 letters or numbers', 'error');
      return;
    }
    setSaving(true);
    try {
      const aliases = aliasesRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onUpdateProject(project.id, {
        name: name.trim(),
        key: cleanedKey,
        description: description.trim(),
        color,
        workspace_path: workspacePath.trim(),
        repo_identity: repoIdentity.trim(),
        t3_project_id: t3ProjectId.trim(),
        device: device.trim(),
        aliases,
      });
      onToast?.('Project settings saved');
    } catch (err) {
      onToast?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function openBriefPreview() {
    setBriefOpen(true);
    setBriefLoading(true);
    try {
      const md = await api.getBriefMarkdown(project.key);
      setBriefText(md);
    } catch (err) {
      setBriefText(`Error loading brief: ${err.message}`);
    } finally {
      setBriefLoading(false);
    }
  }

  async function copyBriefMarkdown() {
    await copyToClipboard(briefText);
    setCopiedBrief(true);
    onToast?.('Copied Markdown brief');
    setTimeout(() => setCopiedBrief(false), 1800);
  }

  const briefUrl = `${window.location.origin}/api/projects/${encodeURIComponent(project.key)}/brief.md`;

  return (
    <div className="max-w-2xl space-y-6">
      <form
        onSubmit={handleSave}
        className="p-5 sm:p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold">Project Details</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Changing the project key automatically updates all existing work item keys (e.g.{' '}
            <span className="font-mono text-[var(--text)]">{project.key}-1</span>).
          </p>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Project Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Project Key
              </label>
              <input
                type="text"
                value={key}
                maxLength={8}
                onChange={(e) =>
                  setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))
                }
                placeholder="PROJ"
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-2">
              Project Icon
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0">
                <ProjectIcon project={{ ...project, color }} size={28} />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  ref={iconInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml,image/x-icon,.ico,.svg"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) runIconAction(() => api.setProjectIcon(project.id, file), 'Project icon updated');
                  }}
                />
                <button
                  type="button"
                  disabled={iconBusy}
                  onClick={() => iconInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] hover:bg-[var(--surface-hover)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Upload size={13} />
                  Upload
                </button>
                {project.workspace_path && (
                  <button
                    type="button"
                    disabled={iconBusy}
                    title="Look for favicon / icon files in the workspace folder"
                    onClick={() =>
                      runIconAction(
                        () => api.detectProjectIcon(project.id),
                        (r) =>
                          r?.found
                            ? 'Found an icon in the workspace folder'
                            : {
                                text: 'No icon found (folder may not be reachable from the server)',
                                tone: 'error',
                              }
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] hover:bg-[var(--surface-hover)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <ScanSearch size={13} />
                    Detect from folder
                  </button>
                )}
                {project.icon_url && (
                  <button
                    type="button"
                    disabled={iconBusy}
                    onClick={() =>
                      runIconAction(() => api.clearProjectIcon(project.id), 'Icon removed, using accent color')
                    }
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 text-[var(--text-muted)] hover:text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                  >
                    <X size={13} />
                    Remove
                  </button>
                )}
              </div>
            </div>
            <p className="text-[11px] text-[var(--text-subtle)] mt-1.5">
              {project.icon_url
                ? project.icon_source === 'detected'
                  ? 'Picked up automatically from the workspace folder.'
                  : 'Uploaded icon.'
                : 'No icon: the accent color is used. Favicons in the workspace folder are picked up automatically.'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-2">
              Accent Color
            </label>
            <div className="flex flex-wrap gap-2">
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    color === c
                      ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[var(--surface)]'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="pt-5 border-t border-[var(--border)] space-y-4">
          <div className="flex items-center gap-2">
            <FolderGit2 size={16} className="text-indigo-400" />
            <div>
              <h3 className="text-sm font-semibold">Agent Project Mapping</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Coding agents match against these values to automatically find this backlog.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Device / Host
            </label>
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              {['Server', 'Desktop', 'Laptop'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDevice(d)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                    device === d
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                      : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={device}
              onChange={(e) => setDevice(e.target.value)}
              placeholder="Server, Desktop, Laptop..."
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Workspace Root Path
            </label>
            <input
              type="text"
              value={workspacePath}
              onChange={(e) => setWorkspacePath(e.target.value)}
              placeholder="~/code/my-app"
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-xs font-mono"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Git Repo Identity
              </label>
              <input
                type="text"
                value={repoIdentity}
                onChange={(e) => setRepoIdentity(e.target.value)}
                placeholder="github.com/owner/repo"
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Client Project ID (optional, e.g. T3 Code)
              </label>
              <input
                type="text"
                value={t3ProjectId}
                onChange={(e) => setT3ProjectId(e.target.value)}
                placeholder="mcp:..."
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Extra Aliases / Paths (comma-separated)
            </label>
            <input
              type="text"
              value={aliasesRaw}
              onChange={(e) => setAliasesRaw(e.target.value)}
              placeholder="my-app, website"
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-xs font-mono"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save size={15} />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      <RepoFilesCard project={project} onToast={onToast} />

      {/* Plain Markdown Brief Export (opens cleanly in an in-app modal on mobile & desktop) */}
      <div className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold">Plain Markdown Brief</div>
          <button
            type="button"
            onClick={openBriefPreview}
            className="px-3 py-1.5 rounded-xl bg-indigo-500/15 text-indigo-400 hover:bg-indigo-500/25 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <FileText size={13} />
            View Brief
          </button>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Quick curl / shareable Markdown view of this project&apos;s Active queue and Backlog:
        </p>
        <div className="flex items-center gap-2">
          <code className="flex-1 px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-mono truncate">
            {briefUrl}
          </code>
          <button
            type="button"
            title="Copy URL"
            onClick={async () => {
              await copyToClipboard(briefUrl);
              onToast?.('Copied Markdown brief URL');
            }}
            className="p-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:bg-[var(--surface-hover)] shrink-0"
          >
            <Copy size={14} />
          </button>
        </div>
      </div>

      {/* Archive */}
      <div className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold">
            {project.archived ? 'Project archived' : 'Archive Project'}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {project.archived
              ? 'Hidden from the main project list and switcher. Items are kept.'
              : 'Hide this project from the main list and switcher. Nothing is deleted.'}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await onUpdateProject(project.id, { archived: !project.archived });
              onToast?.(project.archived ? `Restored ${project.name}` : `Archived ${project.name}`);
            } catch (err) {
              onToast?.(err.message, 'error');
            }
          }}
          className="px-3.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:bg-[var(--surface-hover)] text-xs font-medium inline-flex items-center gap-1.5"
        >
          {project.archived ? (
            <ArchiveRestore size={14} className="text-emerald-400" />
          ) : (
            <Archive size={14} className="text-amber-400" />
          )}
          {project.archived ? 'Unarchive' : 'Archive'}
        </button>
      </div>

      {/* Danger Zone */}
      <div className="p-5 rounded-2xl bg-red-500/5 border border-red-500/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-red-400">Delete Project</div>
          <p className="text-xs text-[var(--text-muted)]">
            Permanently removes this project and all its work items.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (confirm(`Permanently delete project "${project.name}" and all its items?`)) {
              onDeleteProject(project.id);
            }
          }}
          className="px-3.5 py-2 rounded-xl bg-red-600/90 hover:bg-red-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
        >
          <Trash2 size={14} />
          Delete Project
        </button>
      </div>

      {/* In-App Markdown Brief Modal */}
      {briefOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs pt-[max(1rem,env(safe-area-inset-top))] sm:p-4"
          onClick={() => setBriefOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl bg-[var(--surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden max-h-[85dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-[var(--border)]">
              <div className="flex items-center gap-2 min-w-0">
                <FileText size={16} className="text-indigo-400 shrink-0" />
                <h3 className="text-sm sm:text-base font-semibold truncate">
                  {project.name} ({project.key}) Brief
                </h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={briefLoading || !briefText}
                  onClick={copyBriefMarkdown}
                  className="px-2.5 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:bg-[var(--surface-hover)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  {copiedBrief ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                  Copy
                </button>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setBriefOpen(false)}
                  className="w-9 h-9 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text)] hover:bg-[var(--surface-hover)]"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
              {briefLoading ? (
                <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                  Loading Markdown brief...
                </div>
              ) : (
                <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-[var(--text)]/90 bg-[var(--surface-2)] border border-[var(--border)] rounded-xl p-4">
                  {briefText}
                </pre>
              )}
            </div>

            <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-[var(--border)] bg-[var(--surface)] flex justify-end safe-bottom">
              <button
                type="button"
                onClick={() => setBriefOpen(false)}
                className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
