import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bot,
  CheckSquare,
  Copy,
  Image as ImageIcon,
  Loader2,
  Plus,
  Send,
  Square,
  Tag,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { api, copyToClipboard } from '../api.js';
import { ITEM_TYPES, MAX_TITLE_LENGTH, PRIORITIES, STATUSES } from '../constants.js';
import { formatRelativeTime } from './Badges.jsx';

export function ItemDrawer({
  itemId,
  project,
  mode = 'overlay',
  externalUpdatedAt,
  onClose,
  onUpdated,
  onDeleted,
  onToast,
}) {
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newCheckText, setNewCheckText] = useState('');
  const [editingCheckId, setEditingCheckId] = useState(null);
  const [editingCheckText, setEditingCheckText] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [lightboxImg, setLightboxImg] = useState(null);
  const fileInputRef = useRef(null);
  const titleRef = useRef(null);
  const descRef = useRef(null);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [title, loading]);

  async function loadItem({ silent = false } = {}) {
    if (!itemId) return;
    try {
      const data = await api.getItem(itemId);
      setItem(data.item);
      if (!silent || document.activeElement !== titleRef.current) {
        setTitle(data.item.title);
      }
      if (!silent || document.activeElement !== descRef.current) {
        setDescription(data.item.description || '');
      }
    } catch (err) {
      if (!silent) {
        onToast?.(err.message, 'error');
        onClose();
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    setEditingCheckId(null);
    setEditingCheckText('');
    loadItem();
  }, [itemId]);

  useEffect(() => {
    if (!externalUpdatedAt || !item || item.id !== itemId) return;
    if (externalUpdatedAt !== item.updated_at) {
      loadItem({ silent: true });
    }
  }, [externalUpdatedAt]);

  // Support pasting screenshots directly from clipboard while drawer is open
  useEffect(() => {
    function onPaste(e) {
      const files = Array.from(e.clipboardData?.files || []).filter((f) =>
        f.type.startsWith('image/')
      );
      if (files.length > 0 && item) {
        e.preventDefault();
        handleUploadFiles(files);
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [item?.id]);

  async function handleUploadFiles(fileList) {
    if (!item || !fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|heic)$/i.test(f.name));
    if (files.length === 0) {
      onToast?.('Please choose image files (PNG, JPG, WebP, GIF)', 'error');
      return;
    }
    setUploading(true);
    try {
      for (const f of files) {
        await api.uploadAttachment(item.id, f);
      }
      await loadItem();
      onUpdated?.();
      onToast?.(files.length === 1 ? 'Image uploaded' : `Uploaded ${files.length} images`);
    } catch (err) {
      onToast?.(err.message, 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleDeleteAttachment(att) {
    if (!confirm(`Remove image "${att.filename}"?`)) return;
    try {
      await api.deleteAttachment(att.id);
      if (lightboxImg?.id === att.id) setLightboxImg(null);
      await loadItem();
      onUpdated?.();
      onToast?.('Image removed');
    } catch (err) {
      onToast?.(err.message, 'error');
    }
  }

  async function patchItem(patch) {
    if (!item) return;
    try {
      const data = await api.updateItem(item.id, patch);
      setItem(data.item);
      setTitle(data.item.title);
      setDescription(data.item.description || '');
      onUpdated?.(data.item);
    } catch (err) {
      onToast?.(err.message, 'error');
    }
  }

  async function handleTitleBlur() {
    if (item && title.trim() && title.trim() !== item.title) {
      await patchItem({ title: title.trim() });
    }
  }

  async function handleDescBlur() {
    if (item && description !== (item.description || '')) {
      await patchItem({ description });
    }
  }

  async function handleAddCheck(e) {
    e.preventDefault();
    if (!newCheckText.trim() || !item) return;
    const next = [...(item.checklist || []), { text: newCheckText.trim(), done: false }];
    setNewCheckText('');
    await patchItem({ checklist: next });
  }

  async function toggleCheck(checkId) {
    if (!item) return;
    const next = (item.checklist || []).map((c) =>
      c.id === checkId ? { ...c, done: !c.done } : c
    );
    await patchItem({ checklist: next });
  }

  async function removeCheck(checkId) {
    if (!item) return;
    if (editingCheckId === checkId) {
      setEditingCheckId(null);
      setEditingCheckText('');
    }
    const next = (item.checklist || []).filter((c) => c.id !== checkId);
    await patchItem({ checklist: next });
  }

  function startEditCheck(c) {
    setEditingCheckId(c.id);
    setEditingCheckText(c.text);
  }

  async function saveEditCheck(checkId) {
    if (!item || editingCheckId !== checkId) return;
    const trimmed = editingCheckText.trim();
    setEditingCheckId(null);
    setEditingCheckText('');
    if (!trimmed) return;
    const current = (item.checklist || []).find((c) => c.id === checkId);
    if (!current || current.text === trimmed) return;
    const next = (item.checklist || []).map((c) =>
      c.id === checkId ? { ...c, text: trimmed } : c
    );
    await patchItem({ checklist: next });
  }

  function cancelEditCheck() {
    setEditingCheckId(null);
    setEditingCheckText('');
  }

  async function handleAddLabel(e) {
    e.preventDefault();
    if (!newLabel.trim() || !item) return;
    const next = [...(item.labels || []), newLabel.trim()];
    setNewLabel('');
    await patchItem({ labels: next });
  }

  async function removeLabel(label) {
    if (!item) return;
    const next = (item.labels || []).filter((l) => l !== label);
    await patchItem({ labels: next });
  }

  async function handlePostComment(e) {
    e.preventDefault();
    if (!commentText.trim() || !item) return;
    setPostingComment(true);
    try {
      await api.addComment(item.id, { body: commentText.trim(), author: 'You', author_type: 'human' });
      setCommentText('');
      await loadItem();
      onUpdated?.();
    } catch (err) {
      onToast?.(err.message, 'error');
    } finally {
      setPostingComment(false);
    }
  }

  async function handleDelete() {
    if (!item) return;
    if (!confirm(`Delete ${item.item_key} ("${item.title}")?`)) return;
    try {
      await api.deleteItem(item.id);
      onToast?.(`Deleted ${item.item_key}`);
      onDeleted?.(item.id);
      onClose();
    } catch (err) {
      onToast?.(err.message, 'error');
    }
  }

  async function copyKey() {
    if (!item) return;
    await copyToClipboard(item.item_key);
    onToast?.(`Copied ${item.item_key}`);
  }

  const checkDone = (item?.checklist || []).filter((c) => c.done).length;
  const checkTotal = (item?.checklist || []).length;
  const isPanel = mode === 'panel';

  const drawerInner = (
    <div
      className={
        isPanel
          ? 'w-full h-full bg-[var(--surface)] flex flex-col overflow-hidden'
          : 'w-full max-w-xl h-full bg-[var(--surface)] border-l border-[var(--border-strong)] shadow-2xl flex flex-col overflow-hidden'
      }
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top bar */}
      <div
        className={`flex items-center justify-between gap-2 px-4 sm:px-5 border-b border-[var(--border)] shrink-0 ${
          isPanel ? 'py-3' : 'pb-3.5 safe-top'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {item && (
            <button
              onClick={copyKey}
              title="Copy key"
              className="font-mono text-xs font-semibold px-2 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] hover:border-indigo-500/50 flex items-center gap-1.5"
            >
              {item.item_key}
              <Copy size={11} className="text-[var(--text-subtle)]" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleDelete}
            title="Delete work item"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-400 hover:bg-red-500/10"
          >
            <Trash2 size={16} />
          </button>
          <button
            onClick={onClose}
            title="Close details (Esc)"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {loading || !item ? (
        <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-muted)]">
          Loading work item...
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto sidebar-scroll p-4 sm:p-5 pb-[calc(env(safe-area-inset-bottom,0px)+2.75rem)] space-y-5">
          {/* Title (wraps across lines, capped at MAX_TITLE_LENGTH) */}
          <div>
            <textarea
              ref={titleRef}
              rows={1}
              maxLength={MAX_TITLE_LENGTH}
              value={title}
              onChange={(e) => setTitle(e.target.value.replace(/\r?\n/g, ' '))}
              onBlur={handleTitleBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              className="w-full text-lg font-semibold leading-snug bg-transparent border border-transparent focus:border-[var(--border-strong)] focus:bg-[var(--surface-2)] rounded-xl px-2 py-1 -mx-2 focus:outline-none resize-none overflow-hidden break-words"
            />
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-subtle)] mt-1">
              <span>
                Created {formatRelativeTime(item.created_at)} · Updated {formatRelativeTime(item.updated_at)}
              </span>
              {title.length >= 100 && (
                <span
                  className={`font-mono ${
                    title.length >= MAX_TITLE_LENGTH ? 'text-amber-400' : ''
                  }`}
                >
                  {title.length}/{MAX_TITLE_LENGTH}
                </span>
              )}
            </div>
          </div>

          {/* Metadata grid */}
          <div className={`grid gap-2.5 ${isPanel ? 'grid-cols-2 xl:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'}`}>
            <div>
              <label className="block text-[11px] text-[var(--text-subtle)] mb-1">Status</label>
              <select
                value={item.status}
                onChange={(e) => patchItem({ status: e.target.value })}
                className="w-full px-2.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium focus:border-indigo-500 focus:outline-none"
              >
                {STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-subtle)] mb-1">Priority</label>
              <select
                value={item.priority}
                onChange={(e) => patchItem({ priority: e.target.value })}
                className="w-full px-2.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium focus:border-indigo-500 focus:outline-none"
              >
                {PRIORITIES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-subtle)] mb-1">Type</label>
              <select
                value={item.type === 'chore' ? 'task' : item.type}
                onChange={(e) => patchItem({ type: e.target.value })}
                className="w-full px-2.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium focus:border-indigo-500 focus:outline-none"
              >
                {ITEM_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-subtle)] mb-1">Queue</label>
              <select
                value={item.sprint_id ? 'active' : 'backlog'}
                onChange={(e) => patchItem({ active: e.target.value === 'active' })}
                className="w-full px-2.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium focus:border-indigo-500 focus:outline-none"
              >
                <option value="backlog">Backlog</option>
                <option value="active">Active</option>
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">
              Description & Context
            </label>
            <textarea
              ref={descRef}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={handleDescBlur}
              placeholder="Describe what needs to be done, requirements, file paths, or hints for your coding agent..."
              className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-sm leading-relaxed resize-y"
            />
          </div>

            {/* Images / Screenshots */}
            <div
              className="space-y-2"
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleUploadFiles(e.dataTransfer.files);
              }}
            >
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                  <ImageIcon size={13} />
                  Images {(item.attachments || []).length > 0 && `(${item.attachments.length})`}
                </label>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] hover:bg-[var(--surface-hover)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {uploading ? (
                    <>
                      <Loader2 size={12} className="animate-spin" /> Uploading...
                    </>
                  ) : (
                    <>
                      <Upload size={12} /> Add Image
                    </>
                  )}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleUploadFiles(e.target.files)}
                />
              </div>

              {(item.attachments || []).length > 0 ? (
                <div
                  className={`grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-1 rounded-xl transition ${
                    dragActive ? 'ring-2 ring-indigo-500 bg-indigo-500/10' : ''
                  }`}
                >
                  {(item.attachments || []).map((att) => (
                    <div
                      key={att.id}
                      className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-[var(--surface-2)] border border-[var(--border)]"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxImg(att)}
                        className="w-full h-full block focus:outline-none"
                      >
                        <img
                          src={att.url}
                          alt={att.filename}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition"
                        />
                      </button>
                      <button
                        type="button"
                        title="Remove image"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAttachment(att);
                        }}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white hover:bg-red-600 flex items-center justify-center sm:opacity-0 group-hover:opacity-100 transition"
                      >
                        <X size={12} />
                      </button>
                      <div className="absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/80 to-transparent text-[10px] text-white/90 truncate pointer-events-none">
                        {att.filename}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className={`w-full py-4 px-3 rounded-xl border border-dashed text-xs text-[var(--text-subtle)] hover:text-[var(--text-muted)] hover:border-indigo-500/50 transition flex items-center justify-center gap-2 ${
                    dragActive
                      ? 'border-indigo-500 bg-indigo-500/10 text-indigo-300'
                      : 'border-[var(--border-strong)] bg-[var(--surface-2)]/40'
                  }`}
                >
                  <ImageIcon size={15} />
                  <span>Tap to upload, drop images here, or paste a screenshot</span>
                </button>
              )}
            </div>

            {/* Acceptance Criteria / Checklist */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--text-muted)]">
                  Acceptance Criteria / Checklist
                </label>
                {checkTotal > 0 && (
                  <span className="text-[11px] font-mono text-[var(--text-subtle)]">
                    {checkDone}/{checkTotal} done
                  </span>
                )}
              </div>

              {checkTotal > 0 && (
                <div className="h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.round((checkDone / checkTotal) * 100)}%` }}
                  />
                </div>
              )}

              <div className="space-y-1">
                {(item.checklist || []).map((c) => {
                  const isEditing = editingCheckId === c.id;
                  return (
                    <div
                      key={c.id}
                      className="group flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]"
                    >
                      <button
                        type="button"
                        onClick={() => toggleCheck(c.id)}
                        className="text-[var(--text-muted)] hover:text-emerald-400 shrink-0"
                      >
                        {c.done ? (
                          <CheckSquare size={16} className="text-emerald-400" />
                        ) : (
                          <Square size={16} />
                        )}
                      </button>
                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingCheckText}
                          onChange={(e) => setEditingCheckText(e.target.value)}
                          onBlur={() => saveEditCheck(c.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              saveEditCheck(c.id);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              cancelEditCheck();
                            }
                          }}
                          className="flex-1 min-w-0 px-2 py-0.5 rounded-lg bg-[var(--surface)] border border-indigo-500 text-sm focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditCheck(c)}
                          title="Tap to edit"
                          className={`flex-1 min-w-0 text-left text-sm break-words rounded px-1 -mx-1 hover:bg-[var(--surface-hover)] transition ${
                            c.done ? 'line-through text-[var(--text-subtle)]' : ''
                          }`}
                        >
                          {c.text}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeCheck(c.id)}
                        className="opacity-60 sm:opacity-0 group-hover:opacity-100 p-1 text-[var(--text-subtle)] hover:text-red-400 shrink-0"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleAddCheck} className="flex gap-2">
                <input
                  type="text"
                  value={newCheckText}
                  onChange={(e) => setNewCheckText(e.target.value)}
                  placeholder="Add acceptance criterion..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-xs"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:bg-[var(--surface-hover)] text-xs font-medium flex items-center gap-1"
                >
                  <Plus size={14} />
                  Add
                </button>
              </form>
            </div>

            {/* Labels */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                <Tag size={13} /> Labels
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {(item.labels || []).map((l) => (
                  <span
                    key={l}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[var(--surface-2)] border border-[var(--border)]"
                  >
                    {l}
                    <button
                      onClick={() => removeLabel(l)}
                      className="text-[var(--text-subtle)] hover:text-red-400"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
                <form onSubmit={handleAddLabel} className="inline-flex">
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="+ label"
                    className="w-24 focus:w-32 transition-all px-2.5 py-1 rounded-full bg-transparent border border-dashed border-[var(--border-strong)] focus:border-indigo-500 focus:outline-none text-xs"
                  />
                </form>
              </div>
            </div>

            {/* Activity & Agent Notes */}
            <div className="space-y-3 pt-2 border-t border-[var(--border)]">
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                Activity & Agent Notes ({(item.comments || []).length})
              </div>

              {(item.comments || []).length === 0 ? (
                <p className="text-xs text-[var(--text-subtle)] italic">
                  No notes yet. When a coding agent works on this item, its updates appear here automatically.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(item.comments || []).map((c) => {
                    const isAgent = c.author_type === 'agent';
                    return (
                      <div
                        key={c.id}
                        className={`p-3 rounded-xl border text-xs leading-relaxed ${
                          isAgent
                            ? 'bg-indigo-500/8 border-indigo-500/25'
                            : 'bg-[var(--surface-2)] border-[var(--border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            {isAgent ? (
                              <Bot size={13} className="text-indigo-400" />
                            ) : (
                              <User size={13} className="text-[var(--text-muted)]" />
                            )}
                            <span className={isAgent ? 'text-indigo-300' : ''}>{c.author}</span>
                            {isAgent && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/20 text-indigo-300">
                                AI
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-[var(--text-subtle)]">
                            {formatRelativeTime(c.created_at)}
                          </span>
                        </div>
                        <div className="whitespace-pre-wrap text-[var(--text)]/90">{c.body}</div>
                      </div>
                    );
                  })}
                </div>
              )}

              <form onSubmit={handlePostComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Leave a note or instruction..."
                  className="flex-1 px-3 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-xs"
                />
                <button
                  type="submit"
                  disabled={postingComment || !commentText.trim()}
                  className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-40 flex items-center gap-1.5"
                >
                  <Send size={13} />
                </button>
              </form>
            </div>
          </div>
        )}
    </div>
  );

  const lightbox =
    lightboxImg &&
    createPortal(
      <div
        className="fixed inset-0 z-[80] bg-black/90 backdrop-blur-xs flex flex-col items-center justify-center p-4 safe-top safe-bottom"
        onClick={(e) => {
          e.stopPropagation();
          setLightboxImg(null);
        }}
      >
        <div
          className="w-full max-w-4xl flex items-center justify-between gap-3 mb-3 text-white"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-xs font-mono truncate opacity-85">{lightboxImg.filename}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDeleteAttachment(lightboxImg)}
              className="px-2.5 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-xs font-medium inline-flex items-center gap-1"
            >
              <Trash2 size={13} /> Delete
            </button>
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <X size={18} />
            </button>
          </div>
        </div>
        <img
          src={lightboxImg.url}
          alt={lightboxImg.filename}
          onClick={(e) => e.stopPropagation()}
          className="max-w-full max-h-[80dvh] object-contain rounded-xl shadow-2xl"
        />
      </div>,
      document.body
    );

  if (isPanel) {
    return (
      <>
        {drawerInner}
        {lightbox}
      </>
    );
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end bg-black/45" onClick={onClose}>
        {drawerInner}
      </div>
      {lightbox}
    </>
  );
}
