import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DndContext, DragOverlay, useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  Flame,
  Image as ImageIcon,
  MessageSquare,
  PanelRightOpen,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { copyToClipboard } from '../api.js';
import { ITEM_TYPES, MAX_TITLE_LENGTH, PRIORITIES, STATUSES, nextQuickStatus } from '../constants.js';
import { PriorityIcon, StatusIcon, TypeBadge } from './Badges.jsx';
import { useBacklogDrag, zoneItems } from '../useBacklogDrag.js';

function ItemContextMenu({ menu, onClose, onSelectItem, onUpdateItem, onDeleteItem, onToast }) {
  const menuRef = useRef(null);
  const [pos, setPos] = useState({ left: menu.x, top: menu.y, ready: false });
  const [tagsOpen, setTagsOpen] = useState(false);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 10;
    const left = Math.max(pad, Math.min(menu.x, window.innerWidth - rect.width - pad));
    const top = Math.max(pad, Math.min(menu.y, window.innerHeight - rect.height - pad));
    setPos({ left, top, ready: true });
  }, [menu.x, menu.y, menu.item.id, tagsOpen]);

  useEffect(() => {
    function handlePointerDown(e) {
      if (menuRef.current?.contains(e.target)) return;
      onClose();
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    }
    function handleDismiss(e) {
      if (menuRef.current?.contains(e.target)) return;
      onClose();
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [onClose]);

  const { item } = menu;
  const isDone = item.status === 'done';
  const isActive = Boolean(item.sprint_id) && !isDone;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
      style={{
        left: pos.left,
        top: pos.top,
        opacity: pos.ready ? 1 : 0,
      }}
      className="fixed z-[75] w-60 max-h-[calc(100dvh-20px)] overflow-y-auto rounded-2xl bg-[var(--surface)] border border-[var(--border-strong)] shadow-2xl py-1.5 text-xs select-none"
    >
      {/* Item header preview */}
      <div className="px-3 py-1.5 border-b border-[var(--border)] mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[10px] font-semibold text-indigo-400 shrink-0">
            {item.item_key}
          </span>
          <span className="text-[11px] text-[var(--text-muted)] truncate">{item.title}</span>
        </div>
      </div>

      {item.labels?.length > 0 && (
        <div className="px-1.5 pb-1 mb-1 border-b border-[var(--border)]">
          <button
            type="button"
            aria-expanded={tagsOpen}
            onClick={() => setTagsOpen((v) => !v)}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text)] hover:bg-[var(--surface-hover)] transition text-left"
          >
            <Tag size={14} className="text-[var(--text-muted)] shrink-0" />
            <span className="flex-1">Tags ({item.labels.length})</span>
            {tagsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {tagsOpen && (
            <div className="flex flex-wrap gap-1 px-2.5 py-1">
              {item.labels.map((l) => (
                <span
                  key={l}
                  className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-muted)]"
                >
                  {l}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Primary actions */}
      <div className="px-1.5 space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onSelectItem(item.id);
            onClose();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text)] hover:bg-[var(--surface-hover)] transition text-left"
        >
          <PanelRightOpen size={14} className="text-[var(--text-muted)] shrink-0" />
          <span>Open details</span>
        </button>

        {isDone ? (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onUpdateItem(item.id, { status: 'todo', active: true });
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/10 transition text-left"
            >
              <ArrowUpFromLine size={14} className="shrink-0" />
              <span>Reopen to Active</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onUpdateItem(item.id, { status: 'todo', active: false });
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text)] hover:bg-[var(--surface-hover)] transition text-left"
            >
              <RotateCcw size={14} className="text-[var(--text-muted)] shrink-0" />
              <span>Reopen to Backlog</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onUpdateItem(item.id, { active: !isActive });
                onClose();
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition text-left ${
                isActive
                  ? 'text-[var(--text)] hover:bg-[var(--surface-hover)]'
                  : 'text-emerald-400 hover:bg-emerald-500/10'
              }`}
            >
              {isActive ? (
                <>
                  <ArrowDownToLine size={14} className="text-[var(--text-muted)] shrink-0" />
                  <span>Move to Backlog</span>
                </>
              ) : (
                <>
                  <ArrowUpFromLine size={14} className="shrink-0" />
                  <span>Move to Active</span>
                </>
              )}
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onUpdateItem(item.id, { status: 'done' });
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text)] hover:bg-[var(--surface-hover)] transition text-left"
            >
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
              <span>Mark as Done</span>
            </button>
          </>
        )}
      </div>

      {/* Quick Status picker */}
      <div className="my-1.5 border-t border-[var(--border)]" />
      <div className="px-3 py-1">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)] mb-1.5">
          Status
        </div>
        <div className="grid grid-cols-5 gap-1">
          {STATUSES.map((s) => {
            const active = item.status === s.id;
            return (
              <button
                key={s.id}
                type="button"
                title={s.label}
                onClick={() => {
                  if (!active) onUpdateItem(item.id, { status: s.id });
                  onClose();
                }}
                className={`flex items-center justify-center py-1.5 rounded-lg border transition ${
                  active
                    ? 'bg-[var(--accent-soft)] border-indigo-500/50'
                    : 'bg-[var(--surface-2)]/70 border-transparent hover:bg-[var(--surface-hover)]'
                }`}
              >
                <StatusIcon status={s.id} size={15} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Priority picker */}
      <div className="px-3 py-1">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)] mb-1.5">
          Priority
        </div>
        <div className="grid grid-cols-4 gap-1">
          {PRIORITIES.map((p) => {
            const active = item.priority === p.id;
            const shortLabel = p.id === 'medium' ? 'Med' : p.label;
            return (
              <button
                key={p.id}
                type="button"
                title={`Priority: ${p.label}`}
                onClick={() => {
                  if (!active) onUpdateItem(item.id, { priority: p.id });
                  onClose();
                }}
                className={`flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-lg border text-[10px] font-medium transition ${
                  active
                    ? 'bg-[var(--accent-soft)] border-indigo-500/50 text-[var(--text)]'
                    : 'bg-[var(--surface-2)]/70 border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]'
                }`}
              >
                <PriorityIcon priority={p.id} size={13} />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Utilities */}
      <div className="my-1.5 border-t border-[var(--border)]" />
      <div className="px-1.5 space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={async () => {
            await copyToClipboard(item.item_key);
            onToast?.(`Copied ${item.item_key}`);
            onClose();
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text)] hover:bg-[var(--surface-hover)] transition text-left"
        >
          <Copy size={14} className="text-[var(--text-muted)] shrink-0" />
          <span>Copy key ({item.item_key})</span>
        </button>
      </div>

      {/* Danger zone */}
      <div className="my-1.5 border-t border-[var(--border)]" />
      <div className="px-1.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onDeleteItem?.(item);
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-red-400 hover:bg-red-500/15 transition text-left font-medium"
        >
          <Trash2 size={14} className="shrink-0" />
          <span>Delete item</span>
        </button>
      </div>
    </div>,
    document.body
  );
}

function SortableRow({ id, droppable = true, children }) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: { droppable: !droppable },
  });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`border-b border-[var(--border)] last:border-b-0 select-none [-webkit-touch-callout:none] ${
        isDragging ? 'opacity-35' : ''
      }`}
    >
      {children}
    </div>
  );
}

function DropSection({ id, children, ...props }) {
  const { setNodeRef } = useDroppable({ id });
  return (
    <section ref={setNodeRef} {...props}>
      {children}
    </section>
  );
}

function SwipeableRow({ onDelete, dragLock, children }) {
  const rowRef = useRef(null);
  const touchRef = useRef(null);
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const getFullSwipeThreshold = () => {
    const w = rowRef.current?.offsetWidth || 340;
    return Math.min(165, Math.max(125, w * 0.44));
  };

  function handleTouchStart(e) {
    if (deleting || e.touches.length !== 1) return;
    if (e.target.closest('select')) return;
    const t = e.touches[0];
    touchRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      baseOffset: offsetX,
      locked: null,
      moved: false,
    };
  }

  function handleTouchMove(e) {
    const state = touchRef.current;
    if (!state || deleting) return;
    if (dragLock.current) {
      touchRef.current = null;
      setDragging(false);
      setOffsetX(0);
      return;
    }
    const t = e.touches[0];
    const dx = t.clientX - state.startX;
    const dy = t.clientY - state.startY;

    if (!state.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      state.locked = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'h' : 'v';
    }
    if (state.locked !== 'h') return;

    const next = Math.min(0, state.baseOffset + dx);
    if (next < 0 || state.baseOffset < 0) {
      state.moved = true;
      setDragging(true);
      setOffsetX(next);
    }
  }

  function finishSwipe() {
    const state = touchRef.current;
    touchRef.current = null;
    if (!state || !state.moved) {
      setDragging(false);
      return;
    }
    setDragging(false);

    const fullThreshold = getFullSwipeThreshold();
    if (Math.abs(offsetX) >= fullThreshold) {
      setDeleting(true);
      setOffsetX(-(rowRef.current?.offsetWidth || 400));
      setTimeout(() => onDelete?.(), 170);
      return;
    }

    if (Math.abs(offsetX) >= 64) {
      setOffsetX(-88);
    } else {
      setOffsetX(0);
    }
  }

  const fullThreshold = getFullSwipeThreshold();
  const pastFull = Math.abs(offsetX) >= fullThreshold;

  return (
    <div ref={rowRef} className="relative overflow-hidden">
      <div
        className={`absolute inset-0 flex items-center justify-end pr-4 transition-colors ${
          pastFull ? 'bg-red-600' : 'bg-red-600/85'
        } text-white`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDeleting(true);
            onDelete?.();
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-1"
        >
          <Trash2 size={15} />
          <span>{pastFull ? 'Release to delete' : 'Delete'}</span>
        </button>
      </div>

      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={finishSwipe}
        onTouchCancel={finishSwipe}
        onClickCapture={(e) => {
          if (offsetX < -10) {
            e.stopPropagation();
            setOffsetX(0);
          }
        }}
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: dragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative bg-[var(--surface)]"
      >
        {children}
      </div>
    </div>
  );
}

export function BacklogView({
  project,
  items,
  selectedItemId,
  searchInputRef,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onReorderItems,
  onSelectItem,
  onToast,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [activeCollapsed, setActiveCollapsed] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const [quickTitles, setQuickTitles] = useState({ active: '', backlog: '' });
  const [contextMenu, setContextMenu] = useState(null);

  const openStatuses = STATUSES.filter((s) => s.id !== 'done');

  const matchesFilters = (it, { ignoreStatus = false } = {}) => {
    const q = search.trim().toLowerCase();
    if (!ignoreStatus && statusFilter !== 'all' && it.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && it.priority !== priorityFilter) return false;
    if (typeFilter !== 'all' && (it.type === 'chore' ? 'task' : it.type) !== typeFilter) return false;
    if (q) {
      const hay = `${it.item_key} ${it.title} ${it.description} ${(it.labels || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const { activeItems, backlogItems, resolvedItems, rawActiveCount, rawBacklogCount, rawResolvedCount } =
    useMemo(() => {
      const rawActive = zoneItems(items, 'active');
      const rawBacklog = zoneItems(items, 'backlog');
      const rawResolved = items
        .filter((i) => i.status === 'done')
        .sort((a, b) => {
          const ta = new Date(a.completed_at || a.updated_at).getTime();
          const tb = new Date(b.completed_at || b.updated_at).getTime();
          return tb - ta;
        });

      return {
        activeItems: rawActive.filter((i) => matchesFilters(i)),
        backlogItems: rawBacklog.filter((i) => matchesFilters(i)),
        resolvedItems: rawResolved.filter((i) => matchesFilters(i, { ignoreStatus: true })),
        rawActiveCount: rawActive.length,
        rawBacklogCount: rawBacklog.length,
        rawResolvedCount: rawResolved.length,
      };
    }, [items, search, statusFilter, priorityFilter, typeFilter]);

  async function handleQuickAdd(zone, e) {
    e.preventDefault();
    const text = (quickTitles[zone] || '').trim().slice(0, MAX_TITLE_LENGTH);
    if (!text) return;
    setQuickTitles((prev) => ({ ...prev, [zone]: '' }));
    await onCreateItem(project.id, {
      title: text,
      active: zone === 'active',
    });
  }

  const { activeId, order, touchDragging, dndProps } = useBacklogDrag({
    items,
    visible: { active: activeItems, backlog: backlogItems },
    onUpdateItem,
    onReorderItems,
    onLongPress: (item, x, y) => setContextMenu({ item, x, y }),
    onError: (err) => onToast?.(err.message, 'error'),
  });

  const itemsById = new Map(items.map((i) => [i.id, i]));
  const arranged = (zone, fallback) =>
    order ? order[zone].map((id) => itemsById.get(id)).filter(Boolean) : fallback;
  const activeRows = arranged('active', activeItems);
  const backlogRows = arranged('backlog', backlogItems);
  const resolvedRows = order
    ? resolvedItems.filter((i) => !order.active.includes(i.id) && !order.backlog.includes(i.id))
    : resolvedItems;
  const draggedItem = activeId ? itemsById.get(activeId) : null;
  const dragOverZone = draggedItem && order
    ? ['active', 'backlog'].find((z) => order[z].includes(activeId))
    : null;

  const renderItemRow = (item, { isResolved = false, overlay = false } = {}) => {
    const checkTotal = (item.checklist || []).length;
    const checkDone = (item.checklist || []).filter((c) => c.done).length;
    const isDone = item.status === 'done';
    const isActive = Boolean(item.sprint_id) && !isDone;
    const isSelected = selectedItemId === item.id;
    const isContextTarget = contextMenu?.item?.id === item.id;

    const body = (
        <div
          onContextMenu={(e) => {
            e.preventDefault();
            if (touchDragging.current) return;
            setContextMenu({ item, x: e.clientX, y: e.clientY });
          }}
          className={`group flex items-center gap-2 @md:gap-3 px-3 @md:px-3.5 py-2.5 transition cursor-pointer ${
            isSelected
              ? 'bg-[var(--accent-soft)]/55 shadow-[inset_3px_0_0_0_var(--accent)]'
              : isContextTarget
                ? 'bg-[var(--surface-hover)] ring-1 ring-inset ring-indigo-500/40'
                : 'hover:bg-[var(--surface-hover)]'
          }`}
          onClick={() => onSelectItem(item.id)}
        >
          <TypeBadge type={item.type} compact />

          {/* Quick status toggle */}
          <button
            type="button"
            title={`Status: ${item.status} (click to advance)`}
            onClick={(e) => {
              e.stopPropagation();
              onUpdateItem(item.id, { status: nextQuickStatus(item.status) });
            }}
            className="p-0.5 rounded-full hover:scale-110 transition shrink-0"
          >
            <StatusIcon status={item.status} size={17} />
          </button>

          {/* Priority */}
          <PriorityIcon priority={item.priority} size={14} />

          {/* Key */}
          <span className="font-mono text-[11px] text-[var(--text-subtle)] shrink-0 w-16 hidden @md:inline">
            {item.item_key}
          </span>

          {/* Title & compact meta */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`text-sm truncate ${
                  isDone ? 'line-through text-[var(--text-subtle)]' : 'font-medium'
                }`}
              >
                {item.title}
              </span>
            </div>
            <div className="flex @xl:hidden items-center gap-2 mt-0.5 text-[11px] text-[var(--text-subtle)] @md:empty:hidden">
              <span className="font-mono @md:hidden">{item.item_key}</span>
              {checkTotal > 0 && (
                <span className="inline-flex items-center gap-0.5">
                  <CheckSquare size={10} /> {checkDone}/{checkTotal}
                </span>
              )}
              {item.attachment_count > 0 && (
                <span className="inline-flex items-center gap-0.5">
                  <ImageIcon size={10} /> {item.attachment_count}
                </span>
              )}
              {item.comment_count > 0 && (
                <span className="inline-flex items-center gap-0.5">
                  <MessageSquare size={10} /> {item.comment_count}
                </span>
              )}
            </div>
          </div>

          {/* Wide-pane badges */}
          <div className="hidden @xl:flex items-center gap-1.5 shrink-0">
            {checkTotal > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono text-[var(--text-muted)] bg-[var(--surface-2)]">
                <CheckSquare size={11} />
                {checkDone}/{checkTotal}
              </span>
            )}
            {item.attachment_count > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-[var(--text-muted)]">
                <ImageIcon size={11} />
                {item.attachment_count}
              </span>
            )}
            {item.comment_count > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-[var(--text-muted)]">
                <MessageSquare size={11} />
                {item.comment_count}
              </span>
            )}
          </div>

          {/* One-tap move between Active and Backlog */}
          {!isResolved && (
            <button
              type="button"
              title={isActive ? 'Move back to Backlog' : 'Move to Active'}
              onClick={(e) => {
                e.stopPropagation();
                onUpdateItem(item.id, { active: !isActive });
              }}
              className={`px-2 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition shrink-0 ${
                isActive
                  ? 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
              }`}
            >
              {isActive ? (
                <>
                  <ArrowDownToLine size={11} />
                  <span className="hidden @lg:inline">Backlog</span>
                </>
              ) : (
                <>
                  <ArrowUpFromLine size={11} />
                  <span>Active</span>
                </>
              )}
            </button>
          )}
        </div>
    );

    if (overlay) {
      return (
        <div className="@container rounded-xl overflow-hidden bg-[var(--surface)] border border-indigo-500/60 shadow-2xl cursor-grabbing select-none">
          {body}
        </div>
      );
    }

    return (
      <SortableRow key={item.id} id={item.id} droppable={!isResolved}>
        <SwipeableRow dragLock={touchDragging} onDelete={() => onDeleteItem?.(item)}>
          {body}
        </SwipeableRow>
      </SortableRow>
    );
  };

  return (
    <div className="space-y-4 @container">
      {/* Toolbar: Search & Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search items, keys, labels... (/)"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-xs sm:text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs focus:outline-none"
        >
          <option value="all">All Status</option>
          {openStatuses.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-2.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs focus:outline-none"
        >
          <option value="all">All Priority</option>
          {PRIORITIES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="hidden sm:block px-2.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs focus:outline-none"
        >
          <option value="all">All Types</option>
          {ITEM_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <DndContext {...dndProps} onDragStart={(e) => { setContextMenu(null); dndProps.onDragStart(e); }}>
      {/* Active Section */}
      <DropSection
        id="active"
        className={`rounded-2xl bg-[var(--surface)] border transition overflow-hidden ${
          dragOverZone === 'active'
            ? 'border-emerald-500 ring-2 ring-emerald-500/30'
            : 'border-emerald-500/35 shadow-sm shadow-emerald-500/5'
        }`}
      >
        <div className="px-3.5 sm:px-4 py-3 bg-[var(--surface-2)]/60 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div
            className="flex items-center gap-2 min-w-0 cursor-pointer flex-1"
            onClick={() => setActiveCollapsed((v) => !v)}
          >
            <button type="button" className="text-[var(--text-muted)]">
              {activeCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
            </button>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Flame size={12} /> Active
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
              {rawActiveCount}
            </span>
          </div>
        </div>

        {!activeCollapsed && (
          <div>
            {activeRows.length === 0 ? (
              <div className="px-4 py-5 text-center text-xs text-[var(--text-subtle)]">
                {rawActiveCount === 0
                  ? 'Nothing active yet — tap Active on any backlog item, drag one here, or add below.'
                  : 'No active items match current filters.'}
              </div>
            ) : (
              <SortableContext items={activeRows.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <div>{activeRows.map((it) => renderItemRow(it))}</div>
              </SortableContext>
            )}

            <form
              onSubmit={(e) => handleQuickAdd('active', e)}
              className="flex items-center gap-2 px-3.5 py-2 border-t border-[var(--border)] bg-[var(--surface-2)]/30"
            >
              <Plus size={14} className="text-emerald-400 shrink-0" />
              <input
                type="text"
                maxLength={MAX_TITLE_LENGTH}
                value={quickTitles.active || ''}
                onChange={(e) => setQuickTitles((prev) => ({ ...prev, active: e.target.value }))}
                placeholder="Quick add directly to Active..."
                className="flex-1 bg-transparent text-xs sm:text-sm py-1 focus:outline-none placeholder:text-[var(--text-subtle)]"
              />
              {(quickTitles.active || '').trim() && (
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                >
                  Add
                </button>
              )}
            </form>
          </div>
        )}
      </DropSection>

      {/* Backlog Section */}
      <DropSection
        id="backlog"
        className={`rounded-2xl bg-[var(--surface)] border transition overflow-hidden ${
          dragOverZone === 'backlog'
            ? 'border-indigo-500 ring-2 ring-indigo-500/30'
            : 'border-[var(--border)]'
        }`}
      >
        <div className="px-3.5 sm:px-4 py-3 bg-[var(--surface-2)]/60 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">Backlog</h3>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
              {rawBacklogCount} open
            </span>
          </div>
        </div>

        <form
          onSubmit={(e) => handleQuickAdd('backlog', e)}
          className="flex items-center gap-2 px-3.5 py-2.5 border-b border-[var(--border)] bg-[var(--surface-2)]/25"
        >
          <Plus size={15} className="text-indigo-400 shrink-0" />
          <input
            type="text"
            maxLength={MAX_TITLE_LENGTH}
            value={quickTitles.backlog || ''}
            onChange={(e) => setQuickTitles((prev) => ({ ...prev, backlog: e.target.value }))}
            placeholder="Add a work item to the backlog and press Enter..."
            className="flex-1 bg-transparent text-sm py-0.5 focus:outline-none placeholder:text-[var(--text-subtle)]"
          />
          {(quickTitles.backlog || '').trim() && (
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
            >
              Add
            </button>
          )}
        </form>

        {backlogRows.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-[var(--text-subtle)]">
            {rawBacklogCount === 0
              ? 'Your backlog is clean! Capture an idea above or hit + to add a detailed item.'
              : 'No backlog items match your current filters.'}
          </div>
        ) : (
          <SortableContext items={backlogRows.map((i) => i.id)} strategy={verticalListSortingStrategy}>
            <div>{backlogRows.map((it) => renderItemRow(it))}</div>
          </SortableContext>
        )}
      </DropSection>

      {/* Resolved Work Items (collapsible) */}
      {rawResolvedCount > 0 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowResolved((v) => !v)}
            className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] mb-2.5"
          >
            <CheckCircle2 size={14} className="text-emerald-400" />
            {showResolved ? 'Hide' : 'Show'} Resolved ({rawResolvedCount})
          </button>

          {showResolved && (
            <section className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden opacity-90">
              {resolvedRows.length === 0 ? (
                <div className="px-4 py-5 text-center text-xs text-[var(--text-subtle)]">
                  No resolved items match current filters.
                </div>
              ) : (
                <SortableContext items={resolvedRows.map((i) => i.id)}>
                  <div>{resolvedRows.map((it) => renderItemRow(it, { isResolved: true }))}</div>
                </SortableContext>
              )}
            </section>
          )}
        </div>
      )}
      {createPortal(
        <DragOverlay>{draggedItem ? renderItemRow(draggedItem, { overlay: true }) : null}</DragOverlay>,
        document.body
      )}
      </DndContext>

      {/* Right-click Context Menu */}
      {contextMenu && (
        <ItemContextMenu
          menu={contextMenu}
          onClose={() => setContextMenu(null)}
          onSelectItem={onSelectItem}
          onUpdateItem={onUpdateItem}
          onDeleteItem={onDeleteItem}
          onToast={onToast}
        />
      )}
    </div>
  );
}
