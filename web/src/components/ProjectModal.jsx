import React, { useState } from 'react';
import { FolderGit2 } from 'lucide-react';
import { ResponsiveSheet, SheetCancelButton, SheetSubmitButton } from './ResponsiveSheet.jsx';
import { PROJECT_COLORS } from '../constants.js';

export function ProjectModal({ project, onClose, onSave, switcher }) {
  const isEdit = Boolean(project);
  const [name, setName] = useState(project?.name || '');
  const [key, setKey] = useState(project?.key || '');
  const [description, setDescription] = useState(project?.description || '');
  const [color, setColor] = useState(project?.color || PROJECT_COLORS[0]);
  const [workspacePath, setWorkspacePath] = useState(project?.workspace_path || '');
  const [repoIdentity, setRepoIdentity] = useState(project?.repo_identity || '');
  const [t3ProjectId, setT3ProjectId] = useState(project?.t3_project_id || '');
  const [device, setDevice] = useState(project?.device || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleNameChange = (val) => {
    setName(val);
    if (!isEdit && !key) {
      // Auto-suggest key in placeholder only unless user types one
    }
  };

  const suggestedKey = (name || 'PROJ')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) return setError('Project name is required');
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        key: isEdit ? undefined : (key.trim() || suggestedKey),
        description: description.trim(),
        color,
        workspace_path: workspacePath.trim(),
        repo_identity: repoIdentity.trim(),
        t3_project_id: t3ProjectId.trim(),
        device: device.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveSheet
      title={isEdit ? `Edit ${project.name}` : 'New Project'}
      onClose={onClose}
      onSubmit={handleSubmit}
      switcher={switcher}
      footer={
        <>
          <SheetCancelButton onClick={onClose} />
          <SheetSubmitButton disabled={saving}>
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Project'}
          </SheetSubmitButton>
        </>
      }
    >
      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            Project Name *
          </label>
          <input
            type="text"
            // Desktop only: on mobile, focusing pops the keyboard over the sheet
            autoFocus={window.matchMedia('(min-width: 768px)').matches}
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g. Website, Mobile App, Dotfiles"
            className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            Key {isEdit && '(locked)'}
          </label>
          <input
            type="text"
            disabled={isEdit}
            value={key}
            onChange={(e) => setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
            placeholder={suggestedKey || 'PROJ'}
            className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm font-mono uppercase disabled:opacity-60"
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
          placeholder="What is this project about?"
          className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm resize-none"
        />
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
                color === c ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[var(--surface)]' : 'opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-[var(--border)] space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-400">
          <FolderGit2 size={15} />
          Agent Mapping (lets AI sessions auto-match this backlog)
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
            Device / Host
          </label>
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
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
            Workspace Path
          </label>
          <input
            type="text"
            value={workspacePath}
            onChange={(e) => setWorkspacePath(e.target.value)}
            placeholder="~/code/my-project"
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
              placeholder="github.com/user/repo"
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
      </div>
    </ResponsiveSheet>
  );
}
