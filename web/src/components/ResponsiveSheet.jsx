import React from 'react';
import { X } from 'lucide-react';

/**
 * Form container that renders as a full-screen page on mobile (< md) and as a
 * centered modal on md+ screens. Body scrolls; footer stays pinned.
 */
export function ResponsiveSheet({ title, onClose, onSubmit, switcher, footer, children }) {
  return (
    <div
      className="fixed inset-0 z-50 flex md:items-center justify-center bg-[var(--surface)] md:bg-black/60 md:backdrop-blur-xs md:p-4"
      onClick={onClose}
    >
      <div
        className="w-full h-full md:h-auto md:max-w-lg md:max-h-[85dvh] md:rounded-2xl bg-[var(--surface)] md:border md:border-[var(--border-strong)] md:shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 border-b border-[var(--border)] px-4 md:px-5 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] pb-3 md:py-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold truncate">{title}</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="shrink-0 w-9 h-9 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text)] hover:bg-[var(--surface-hover)]"
            >
              <X size={18} />
            </button>
          </div>
          {switcher && <div className="md:hidden">{switcher}</div>}
        </div>

        <form onSubmit={onSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 md:p-5 space-y-4">
            {children}
          </div>
          <div className="shrink-0 flex justify-end gap-2 px-4 md:px-5 pt-3 md:pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] md:pb-5 border-t md:border-t-0 border-[var(--border)]">
            {footer}
          </div>
        </form>
      </div>
    </div>
  );
}

export function SheetCancelButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex-1 md:flex-none px-4 py-2.5 md:py-2 rounded-xl text-sm text-[var(--text-muted)] hover:bg-[var(--surface-hover)] max-md:bg-[var(--surface-2)] max-md:border max-md:border-[var(--border)]"
    >
      Cancel
    </button>
  );
}

export function SheetSubmitButton({ disabled, children }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="flex-1 md:flex-none px-4 py-2.5 md:py-2 rounded-xl text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
    >
      {children}
    </button>
  );
}
