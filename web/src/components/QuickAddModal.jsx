import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Upload, X } from 'lucide-react';
import { ResponsiveSheet, SheetCancelButton, SheetSubmitButton } from './ResponsiveSheet.jsx';
import { ITEM_TYPES, MAX_TITLE_LENGTH, PRIORITIES } from '../constants.js';

export function QuickAddModal({
  projects,
  defaultProjectId,
  defaultQueue = 'backlog',
  onClose,
  onCreate,
  switcher,
}) {
  const [projectId, setProjectId] = useState(defaultProjectId || projects[0]?.id || '');
  const [queue, setQueue] = useState(defaultQueue);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [type, setType] = useState('feature');
  const [labelsRaw, setLabelsRaw] = useState('');
  const [pendingFiles, setPendingFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  const previews = pendingFiles.map((f) => ({
    file: f,
    url: URL.createObjectURL(f),
  }));

  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [pendingFiles]);

  function addFiles(fileList) {
    const imgs = Array.from(fileList || []).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|heic)$/i.test(f.name)
    );
    if (imgs.length > 0) {
      setPendingFiles((prev) => [...prev, ...imgs]);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!projectId) return setError('Please select a project');
    if (!title.trim()) return setError('Work item title is required');
    setSaving(true);
    setError('');
    try {
      const labels = labelsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onCreate(
        projectId,
        {
          title: title.trim().slice(0, MAX_TITLE_LENGTH),
          description: description.trim(),
          active: queue === 'active',
          priority,
          type,
          labels,
        },
        pendingFiles
      );
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveSheet
      title="New Work Item"
      onClose={onClose}
      onSubmit={handleSubmit}
      switcher={switcher}
      footer={
        <>
          <SheetCancelButton onClick={onClose} />
          <SheetSubmitButton disabled={saving}>
            {saving ? 'Adding...' : 'Add Work Item'}
          </SheetSubmitButton>
        </>
      }
    >
      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
            Project
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm focus:border-indigo-500 focus:outline-none"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.key})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
            Queue
          </label>
          <select
            value={queue}
            onChange={(e) => setQueue(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="backlog">Backlog</option>
            <option value="active">Active</option>
          </select>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-medium text-[var(--text-muted)]">
            Title *
          </label>
          {title.length >= 100 && (
            <span className="text-[11px] font-mono text-[var(--text-subtle)]">
              {title.length}/{MAX_TITLE_LENGTH}
            </span>
          )}
        </div>
        <input
          type="text"
          // Desktop only: on mobile, focusing pops the keyboard over the sheet
          autoFocus={window.matchMedia('(min-width: 768px)').matches}
          maxLength={MAX_TITLE_LENGTH}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What do you want built or fixed?"
          className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
          Details / Prompt Context (optional)
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add acceptance criteria, edge cases, or hints for your coding agent..."
          className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm resize-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
            Priority
          </label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm focus:border-indigo-500 focus:outline-none"
          >
            {PRIORITIES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
            Type
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm focus:border-indigo-500 focus:outline-none"
          >
            {ITEM_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
          Labels (comma-separated)
        </label>
        <input
          type="text"
          value={labelsRaw}
          onChange={(e) => setLabelsRaw(e.target.value)}
          placeholder="mobile, api, ui"
          className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
            <ImageIcon size={13} /> Images (optional)
          </label>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] hover:bg-[var(--surface-hover)] text-xs font-medium inline-flex items-center gap-1"
          >
            <Upload size={12} /> Attach
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => addFiles(e.target.files)}
          />
        </div>

        {previews.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {previews.map((p, idx) => (
              <div
                key={`${p.file.name}-${idx}`}
                className="relative w-16 h-16 rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-2)]"
              >
                <img src={p.url} alt={p.file.name} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() =>
                    setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center"
                >
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}
