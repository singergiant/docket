import React, { useState } from 'react';
import { FolderPlus, ListPlus } from 'lucide-react';
import { QuickAddModal } from './QuickAddModal.jsx';
import { ProjectModal } from './ProjectModal.jsx';

/**
 * Unified "Add" flow. On mobile a segmented switcher at the top lets the user
 * swap between creating a work item and a project in place. On desktop the
 * switcher is hidden and the chosen form looks like the regular modal.
 */
export function AddSheet({
  initialMode = 'item',
  projects,
  defaultProjectId,
  onClose,
  onCreateItem,
  onCreateProject,
}) {
  const hasProjects = projects.length > 0;
  const [mode, setMode] = useState(hasProjects ? initialMode : 'project');

  const switcher = (
    <AddModeSwitcher mode={mode} onChange={setMode} itemDisabled={!hasProjects} />
  );

  if (mode === 'project' || !hasProjects) {
    return <ProjectModal onClose={onClose} onSave={onCreateProject} switcher={switcher} />;
  }
  return (
    <QuickAddModal
      projects={projects}
      defaultProjectId={defaultProjectId}
      onClose={onClose}
      onCreate={onCreateItem}
      switcher={switcher}
    />
  );
}

function AddModeSwitcher({ mode, onChange, itemDisabled }) {
  const options = [
    { id: 'item', label: 'Work Item', icon: ListPlus, disabled: itemDisabled },
    { id: 'project', label: 'Project', icon: FolderPlus, disabled: false },
  ];
  return (
    <div
      role="tablist"
      aria-label="What to add"
      className="flex items-center p-1 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={opt.disabled}
            title={opt.disabled ? 'Create a project first' : undefined}
            onClick={() => onChange(opt.id)}
            className={`flex-1 px-2.5 py-2 rounded-lg font-medium inline-flex items-center justify-center gap-1.5 transition disabled:opacity-40 ${
              active
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Icon size={14} />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
