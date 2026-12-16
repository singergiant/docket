import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ArchiveRestore, ListTodo, Settings } from 'lucide-react';
import { ProjectIcon } from './Badges.jsx';

/** Right-click menu for a project row (sidebar + All Projects list). */
export function ProjectContextMenu({ menu, onClose, onOpen, onSettings, onToggleArchive }) {
  const menuRef = useRef(null);
  const [pos, setPos] = useState({ left: menu.x, top: menu.y, ready: false });
  const { project } = menu;

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 10;
    setPos({
      left: Math.max(pad, Math.min(menu.x, window.innerWidth - rect.width - pad)),
      top: Math.max(pad, Math.min(menu.y, window.innerHeight - rect.height - pad)),
      ready: true,
    });
  }, [menu.x, menu.y, project.id]);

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
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  const itemClass =
    'w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text)] hover:bg-[var(--surface-hover)] transition text-left';

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos.left, top: pos.top, opacity: pos.ready ? 1 : 0 }}
      className="fixed z-[75] w-56 rounded-2xl bg-[var(--surface)] border border-[var(--border-strong)] shadow-2xl py-1.5 text-xs select-none"
    >
      <div className="px-3 py-1.5 border-b border-[var(--border)] mb-1 flex items-center gap-2 min-w-0">
        <ProjectIcon project={project} size={14} />
        <span className="font-medium truncate">{project.name}</span>
        <span className="ml-auto font-mono text-[10px] text-[var(--text-subtle)] shrink-0">
          {project.key}
        </span>
      </div>
      <div className="px-1.5 space-y-0.5">
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => {
            onOpen(project);
            onClose();
          }}
        >
          <ListTodo size={14} className="text-[var(--text-muted)] shrink-0" />
          <span>Open backlog</span>
        </button>
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => {
            onSettings(project);
            onClose();
          }}
        >
          <Settings size={14} className="text-[var(--text-muted)] shrink-0" />
          <span>Project settings</span>
        </button>
        <div className="my-1 border-t border-[var(--border)]" />
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => {
            onToggleArchive(project);
            onClose();
          }}
        >
          {project.archived ? (
            <ArchiveRestore size={14} className="text-emerald-400 shrink-0" />
          ) : (
            <Archive size={14} className="text-amber-400 shrink-0" />
          )}
          <span>{project.archived ? 'Unarchive project' : 'Archive project'}</span>
        </button>
      </div>
    </div>,
    document.body
  );
}
