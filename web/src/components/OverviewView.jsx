import React, { useMemo, useState } from 'react';
import { Archive, ChevronRight, Plus } from 'lucide-react';
import { DeviceBadge, ProjectIcon, inferProjectDevice } from './Badges.jsx';

export function OverviewView({
  projects: allProjects,
  activeProjectId,
  menuProjectId,
  onProjectContextMenu,
  onSelectProject,
  onNewProject,
}) {
  const [envFilter, setEnvFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  const archivedCount = useMemo(() => allProjects.filter((p) => p.archived).length, [allProjects]);
  // Archived projects are hidden unless the Archived filter is on
  const projects = useMemo(
    () => allProjects.filter((p) => Boolean(p.archived) === (showArchived && archivedCount > 0)),
    [allProjects, showArchived, archivedCount]
  );

  const environments = useMemo(() => {
    const set = new Set();
    for (const p of projects) {
      const dev = inferProjectDevice(p);
      if (dev) set.add(dev);
    }
    return Array.from(set);
  }, [projects]);

  const visibleProjects = useMemo(() => {
    if (envFilter === 'all') return projects;
    return projects.filter((p) => inferProjectDevice(p) === envFilter);
  }, [projects, envFilter]);

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl font-bold tracking-tight">Projects</h1>
          <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
            {visibleProjects.length}
          </span>
        </div>
        <button
          onClick={onNewProject}
          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
        >
          <Plus size={15} />
          New Project
        </button>
      </div>

      {/* Environment quick filter pills + archived toggle */}
      {(environments.length > 1 || archivedCount > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {environments.length > 1 && (<>
          <button
            type="button"
            onClick={() => setEnvFilter('all')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition border ${
              envFilter === 'all'
                ? 'bg-[var(--accent-soft)] border-indigo-500/40 text-indigo-400'
                : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            All ({projects.length})
          </button>
          {environments.map((env) => {
            const count = projects.filter((p) => inferProjectDevice(p) === env).length;
            return (
              <button
                key={env}
                type="button"
                onClick={() => setEnvFilter(env)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition border ${
                  envFilter === env
                    ? 'bg-[var(--accent-soft)] border-indigo-500/40 text-indigo-400'
                    : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                {env} ({count})
              </button>
            );
          })}
          </>)}
          {archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              aria-pressed={showArchived}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition border inline-flex items-center gap-1.5 ${
                environments.length > 1 ? 'sm:ml-auto' : ''
              } ${
                showArchived
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                  : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <Archive size={12} />
              Archived ({archivedCount})
            </button>
          )}
        </div>
      )}

      {/* Condensed Project Rows */}
      {visibleProjects.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[var(--surface)] border border-dashed border-[var(--border-strong)] text-center space-y-3">
          <p className="text-sm font-medium">
            {allProjects.length === 0 ? 'No projects yet' : 'No projects match this filter'}
          </p>
          <button
            onClick={onNewProject}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Plus size={14} /> Create Project
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
          {/* Desktop Column Labels */}
          <div className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_88px_110px_68px_68px_24px] items-center gap-3 px-4 py-2 border-b border-[var(--border)] bg-[var(--surface-2)]/50 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
            <span>Project</span>
            <span>Key</span>
            <span>Environment</span>
            <span className="text-right">Open</span>
            <span className="text-right">Done</span>
            <span />
          </div>

          <div className="divide-y divide-[var(--border)]">
            {visibleProjects.map((p) => {
              const isCurrent = p.id === activeProjectId;
              const open = p.stats?.open || 0;
              const done = p.stats?.done || 0;

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProject(p.id)}
                  onContextMenu={onProjectContextMenu ? (e) => onProjectContextMenu(e, p) : undefined}
                  className={`w-full text-left px-3.5 sm:px-4 py-2.5 sm:py-3 hover:bg-[var(--surface-hover)] transition group ${
                    menuProjectId === p.id
                      ? 'bg-[var(--surface-hover)]'
                      : isCurrent
                        ? 'bg-[var(--accent-soft)]/35'
                        : ''
                  }`}
                >
                  {/* Desktop Row Layout */}
                  <div className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_88px_110px_68px_68px_24px] items-center gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProjectIcon project={p} size={18} />
                      <span className="text-sm font-medium truncate">{p.name}</span>
                    </div>

                    <div>
                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-muted)]">
                        {p.key}
                      </span>
                    </div>

                    <div>
                      <DeviceBadge project={p} compact />
                    </div>

                    <div className="text-right font-mono text-xs font-semibold text-[var(--text)]">
                      {open}
                    </div>

                    <div className="text-right font-mono text-xs font-semibold text-emerald-400">
                      {done}
                    </div>

                    <ChevronRight
                      size={15}
                      className="text-[var(--text-subtle)] group-hover:text-indigo-400 group-hover:translate-x-0.5 transition justify-self-end"
                    />
                  </div>

                  {/* Mobile Compact Row Layout */}
                  <div className="flex sm:hidden items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <ProjectIcon project={p} size={18} />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate leading-snug">{p.name}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-muted)]">
                            {p.key}
                          </span>
                          <DeviceBadge project={p} compact />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right leading-tight">
                        <div className="font-mono text-xs font-semibold text-[var(--text)]">
                          {open} <span className="text-[10px] font-sans font-normal text-[var(--text-subtle)]">open</span>
                        </div>
                        <div className="font-mono text-[11px] font-semibold text-emerald-400">
                          {done} <span className="text-[10px] font-sans font-normal text-[var(--text-subtle)]">done</span>
                        </div>
                      </div>
                      <ChevronRight size={15} className="text-[var(--text-subtle)] shrink-0" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
