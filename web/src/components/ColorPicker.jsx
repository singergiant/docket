import React from 'react';
import { PROJECT_COLORS } from '../constants.js';

/** Accent color swatches, always on a single row: they shrink on narrow screens instead of wrapping. */
export function ColorPicker({ value, onChange }) {
  return (
    <div className="flex items-center justify-between gap-1.5 max-w-[22rem]">
      {PROJECT_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Accent color ${c}`}
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={`flex-1 min-w-0 max-w-7 aspect-square rounded-full transition-transform ${
            value === c
              ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[var(--surface)]'
              : 'opacity-80 hover:opacity-100'
          }`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}
