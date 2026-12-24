import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  List,
  ListTodo,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { api, subscribeEvents } from './api.js';
import { BacklogView } from './components/BacklogView.jsx';
import { ItemDrawer } from './components/ItemDrawer.jsx';
import { McpModal } from './components/McpModal.jsx';
import { OverviewView } from './components/OverviewView.jsx';
import { ProjectSettingsView } from './components/ProjectSettingsView.jsx';
import { AddSheet } from './components/AddSheet.jsx';
import { DeviceBadge, ProjectIcon, inferProjectDevice } from './components/Badges.jsx';
import { ProjectContextMenu } from './components/ProjectContextMenu.jsx';

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

export default function App() {
  const isDesktop = useIsDesktop();
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('docket_theme');
    return saved ? saved === 'dark' : true;
  });

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(() => {
    return localStorage.getItem('docket_last_project') || null;
  });
  // Top-level views: 'projects' | 'backlog' | 'settings'
  const [activeView, setActiveView] = useState(() => {
    const savedProject = localStorage.getItem('docket_last_project');
    const savedView = localStorage.getItem('docket_last_view');
    if (savedView && ['projects', 'backlog', 'settings'].includes(savedView)) {
      return savedProject ? savedView : 'projects';
    }
    return savedProject ? 'backlog' : 'projects';
  });

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);

  // Overlays & modals
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [renderedItemId, setRenderedItemId] = useState(null);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showMcpModal, setShowMcpModal] = useState(false);
  const [showProjectSwitcher, setShowProjectSwitcher] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [projectMenu, setProjectMenu] = useState(null);
  const [showArchivedSidebar, setShowArchivedSidebar] = useState(
    () => localStorage.getItem('docket_show_archived') === '1'
  );
  const [toast, setToast] = useState(null);

  const searchInputRef = useRef(null);
  const switcherRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, tone = 'info') => {
    clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('docket_theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    localStorage.setItem('docket_last_view', activeView);
  }, [activeView]);

  // Keep detail panel content mounted briefly while sliding closed on desktop
  useEffect(() => {
    if (selectedItemId) {
      setRenderedItemId(selectedItemId);
      return;
    }
    const t = setTimeout(() => setRenderedItemId(null), 260);
    return () => clearTimeout(t);
  }, [selectedItemId]);

  const loadProjects = useCallback(async () => {
    const data = await api.listProjects(true);
    setProjects(data.projects || []);
    return data.projects || [];
  }, []);

  const loadProjectDetail = useCallback(async (projectId) => {
    if (!projectId) {
      setItems([]);
      return;
    }
    const data = await api.getProject(projectId);
    setItems(data.items || []);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const list = await loadProjects();
      let effectiveId = selectedProjectId;
      if (!effectiveId || !list.some((p) => p.id === effectiveId)) {
        effectiveId = (list.find((p) => !p.archived) || list[0])?.id || null;
        if (effectiveId !== selectedProjectId) {
          setSelectedProjectId(effectiveId);
        }
      }
      if (effectiveId) {
        await loadProjectDetail(effectiveId);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [loadProjects, loadProjectDetail, selectedProjectId, showToast]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (selectedProjectId) {
      localStorage.setItem('docket_last_project', selectedProjectId);
    } else {
      localStorage.removeItem('docket_last_project');
    }
  }, [selectedProjectId]);

  // Close project switcher dropdown on outside click/touch
  useEffect(() => {
    if (!showProjectSwitcher) return;
    function handleOutside(e) {
      if (switcherRef.current?.contains(e.target)) return;
      setShowProjectSwitcher(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [showProjectSwitcher]);

  // Real-time SSE sync when coding agents or another device edits data
  useEffect(() => {
    let debounce;
    const unsub = subscribeEvents(
      () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => {
          loadProjects().catch(() => {});
          if (selectedProjectId) {
            loadProjectDetail(selectedProjectId).catch(() => {});
          }
        }, 180);
      },
      (connected) => setLiveConnected(connected)
    );
    return () => {
      clearTimeout(debounce);
      unsub();
    };
  }, [loadProjects, loadProjectDetail, selectedProjectId]);

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e) {
      const tag = e.target?.tagName;
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        setSelectedItemId(null);
        setShowQuickAdd(false);
        setShowProjectModal(false);
        setShowMcpModal(false);
        setShowProjectSwitcher(false);
        setMobileMenuOpen(false);
        return;
      }
      if (editing) return;
      if (e.key === 'c' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (projects.length > 0) setShowQuickAdd(true);
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [projects.length]);

  useEffect(() => {
    localStorage.setItem('docket_show_archived', showArchivedSidebar ? '1' : '0');
  }, [showArchivedSidebar]);

  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const archivedProjects = useMemo(() => projects.filter((p) => p.archived), [projects]);

  const currentProject =
    projects.find((p) => p.id === selectedProjectId) || activeProjects[0] || projects[0] || null;

  const filteredSwitcherProjects = useMemo(() => {
    const q = switcherQuery.trim().toLowerCase();
    // Archived projects stay out of the switcher unless one is currently open
    const pool = projects.filter((p) => !p.archived || p.id === selectedProjectId);
    if (!q) return pool;
    return pool.filter((p) => {
      const dev = inferProjectDevice(p).toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.key.toLowerCase().includes(q) ||
        dev.includes(q)
      );
    });
  }, [projects, switcherQuery, selectedProjectId]);

  // --- Handlers ---

  function switchProject(pid, targetView) {
    if (pid !== selectedProjectId) {
      setSelectedItemId(null);
    }
    setSelectedProjectId(pid);
    if (targetView) {
      setActiveView(targetView);
    } else if (activeView === 'projects') {
      setActiveView('backlog');
    }
    setShowProjectSwitcher(false);
    setSwitcherQuery('');
    setMobileMenuOpen(false);
  }

  function navigateView(view) {
    if (view !== 'projects' && !currentProject) {
      setShowProjectModal(true);
      return;
    }
    if (view !== 'backlog') {
      setSelectedItemId(null);
    }
    setActiveView(view);
    setMobileMenuOpen(false);
  }

  async function handleCreateProject(body) {
    const { project } = await api.createProject(body);
    await loadProjects();
    setSelectedProjectId(project.id);
    setActiveView('backlog');
    showToast(`Created project ${project.name} (${project.key})`);
  }

  async function handleUpdateProject(id, body) {
    await api.updateProject(id, body);
    await refreshAll();
  }

  async function handleDeleteProject(id) {
    await api.deleteProject(id);
    const list = await loadProjects();
    setSelectedProjectId(list[0]?.id || null);
    setActiveView('projects');
    showToast('Project deleted');
  }

  async function handleToggleArchive(project) {
    const archived = !project.archived;
    try {
      await api.updateProject(project.id, { archived });
      await loadProjects();
      showToast(archived ? `Archived ${project.name}` : `Restored ${project.name}`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  const closeProjectMenu = useCallback(() => setProjectMenu(null), []);

  function openProjectMenu(e, project) {
    e.preventDefault();
    setProjectMenu({ project, x: e.clientX, y: e.clientY });
  }

  async function handleCreateItem(projectId, body, files = []) {
    const { item } = await api.createItem(projectId, body);
    if (files && files.length > 0) {
      for (const f of files) {
        await api.uploadAttachment(item.id, f);
      }
    }
    if (projectId === currentProject?.id) {
      await loadProjectDetail(projectId);
    }
    await loadProjects();
    showToast(`Added ${item.item_key}`);
    return item;
  }

  async function handleUpdateItem(itemId, patch) {
    await api.updateItem(itemId, patch);
    if (currentProject?.id) await loadProjectDetail(currentProject.id);
    await loadProjects();
  }

  async function handleReorderItems(updates) {
    await api.reorderItems(currentProject.id, updates);
    await loadProjectDetail(currentProject.id);
  }

  async function handleDeleteItem(item) {
    await api.deleteItem(item.id);
    if (selectedItemId === item.id) setSelectedItemId(null);
    if (currentProject?.id) await loadProjectDetail(currentProject.id);
    await loadProjects();
    showToast(`Deleted ${item.item_key}`);
  }

  function renderSidebarProject(p) {
    const active = p.id === currentProject?.id && activeView !== 'projects';
    const deviceLabel = inferProjectDevice(p);
    const subLabel = [deviceLabel, p.workspace_path].filter(Boolean).join(' · ');
    const menuTarget = projectMenu?.project?.id === p.id;
    return (
      <button
        key={p.id}
        onClick={() => switchProject(p.id)}
        onContextMenu={(e) => openProjectMenu(e, p)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition text-left ${
          active
            ? 'bg-[var(--surface-2)] text-[var(--text)] font-semibold border border-[var(--border-strong)]'
            : menuTarget
              ? 'bg-[var(--surface-hover)] text-[var(--text)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]'
        }`}
      >
        <span className="flex items-start gap-2.5 min-w-0">
          <ProjectIcon project={p} size={16} className="mt-px" />
          <span className="min-w-0 flex-1">
            <span className="truncate block">{p.name}</span>
            {subLabel && (
              <span className="block text-[10px] font-normal text-[var(--text-subtle)] truncate mt-0.5 font-mono">
                {subLabel}
              </span>
            )}
          </span>
        </span>
        <span className="font-mono text-[11px] text-[var(--text-subtle)] shrink-0">
          {p.stats?.open || 0}
        </span>
      </button>
    );
  }

  // --- Sidebar Content (Desktop + Mobile Drawer) ---
  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-4 pb-4 safe-top flex items-center justify-between border-b border-[var(--border)]">
        <button
          onClick={() => navigateView('projects')}
          className="flex items-center gap-2.5 text-left"
        >
          <img src="/icon.svg" alt="Docket" className="w-7 h-7 rounded-lg shadow-xs" />
          <div>
            <div className="font-bold text-sm leading-tight tracking-tight">Docket</div>
            <div className="text-[10px] text-[var(--text-subtle)] flex items-center gap-1">
              {liveConnected ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" /> Live sync
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" /> Connecting
                </>
              )}
            </div>
          </div>
        </button>
        <button
          onClick={() => setDark((d) => !d)}
          title="Toggle light/dark theme"
          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
        >
          {dark ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>

      <div className="p-3 space-y-1">
        <button
          onClick={() => navigateView('projects')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition ${
            activeView === 'projects'
              ? 'bg-[var(--accent-soft)] text-indigo-400'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]'
          }`}
        >
          <List size={15} />
          All Projects
        </button>

        <button
          onClick={() => {
            setShowMcpModal(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition"
        >
          <Bot size={15} className="text-indigo-400" />
          Connect agent
        </button>
      </div>

      <div className="px-4 pt-2 pb-1.5 flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
          Projects
        </span>
        <button
          onClick={() => {
            setShowProjectModal(true);
            setMobileMenuOpen(false);
          }}
          title="New Project"
          className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto sidebar-scroll pl-3 pr-1.5 pb-4 space-y-0.5">
        {activeProjects.map(renderSidebarProject)}

        {archivedProjects.length > 0 && (
          <div className="pt-3">
            <button
              type="button"
              onClick={() => setShowArchivedSidebar((v) => !v)}
              aria-expanded={showArchivedSidebar}
              className="w-full flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)] hover:text-[var(--text-muted)] hover:bg-[var(--surface-hover)] transition"
            >
              <ChevronRight
                size={12}
                className={`transition-transform ${showArchivedSidebar ? 'rotate-90' : ''}`}
              />
              <Archive size={11} />
              Archived
              <span className="ml-auto font-mono font-normal">{archivedProjects.length}</span>
            </button>
            {showArchivedSidebar && (
              <div className="mt-0.5 space-y-0.5 opacity-80">
                {archivedProjects.map(renderSidebarProject)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const navTabs = [
    { id: 'projects', label: 'Projects', icon: List },
    { id: 'backlog', label: 'Backlog', icon: ListTodo },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden flex bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col bg-[var(--surface)] border-r border-[var(--border)]">
        {SidebarContent}
      </aside>

      {/* Mobile Slide-out Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex bg-black/60 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-[var(--surface)] border-r border-[var(--border-strong)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 md:h-full md:overflow-hidden">
        {/* Top Bar with Inline Dropdown Project Switcher */}
        <header className="sticky top-0 md:static shrink-0 bg-[var(--surface)] border-b border-[var(--border)] px-3 sm:px-5 pb-3 safe-top flex items-center justify-between gap-2 sm:gap-3 z-30">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] shrink-0"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>

            {/* Dropdown Project Switcher (anchored right below header on mobile & desktop) */}
            {currentProject ? (
              <div className="relative flex-1 min-w-0 flex items-center" ref={switcherRef}>
                <div
                  role="button"
                  tabIndex={0}
                  title={currentProject.name}
                  onClick={() => {
                    setShowProjectSwitcher((v) => !v);
                    setSwitcherQuery('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setShowProjectSwitcher((v) => !v);
                      setSwitcherQuery('');
                    }
                  }}
                  aria-expanded={showProjectSwitcher}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 -ml-1.5 rounded-xl hover:bg-[var(--surface-hover)] border border-transparent hover:border-[var(--border)] transition max-w-full min-w-0 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60"
                >
                  <ProjectIcon project={currentProject} size={18} />
                  <span className="font-semibold text-sm sm:text-base truncate min-w-0">
                    {currentProject.name}
                  </span>
                  <span className="hidden xl:inline-flex font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-muted)] shrink-0">
                    {currentProject.key}
                  </span>
                  <span className="hidden 2xl:inline-flex shrink-0">
                    <DeviceBadge project={currentProject} compact />
                  </span>
                  <ChevronDown
                    size={15}
                    className={`text-[var(--text-subtle)] shrink-0 transition-transform ${
                      showProjectSwitcher ? 'rotate-180' : ''
                    }`}
                  />
                </div>

                {/* Unified Dropdown List (mobile + desktop) */}
                {showProjectSwitcher && (
                  <div className="flex flex-col absolute left-0 top-full mt-2 w-[min(20rem,calc(100vw-3.5rem))] sm:w-80 max-h-[65dvh] rounded-2xl bg-[var(--surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden z-50">
                    <div className="shrink-0 p-2 border-b border-[var(--border)]">
                      <div className="relative">
                        <Search
                          size={14}
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]"
                        />
                        <input
                          type="text"
                          value={switcherQuery}
                          onChange={(e) => setSwitcherQuery(e.target.value)}
                          placeholder="Filter projects..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] focus:border-indigo-500 focus:outline-none text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll p-1.5 space-y-0.5">
                      {filteredSwitcherProjects.map((p) => {
                        const isSelected = p.id === currentProject.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => switchProject(p.id)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2.5 sm:py-2 rounded-xl text-left text-xs transition ${
                              isSelected
                                ? 'bg-[var(--accent-soft)] text-[var(--text)] font-semibold'
                                : 'hover:bg-[var(--surface-hover)] text-[var(--text-muted)]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <ProjectIcon project={p} size={16} />
                              <span className="truncate">{p.name}</span>
                            </span>
                            <span className="flex items-center gap-1.5 shrink-0">
                              <DeviceBadge project={p} compact />
                              <span className="font-mono text-[10px] text-[var(--text-subtle)]">
                                {p.stats?.open || 0}
                              </span>
                              {isSelected && <Check size={13} className="text-indigo-400" />}
                            </span>
                          </button>
                        );
                      })}
                      {filteredSwitcherProjects.length === 0 && (
                        <div className="py-4 text-center text-xs text-[var(--text-subtle)]">
                          No matching projects
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <img src="/icon.svg" alt="Docket" className="w-6 h-6 rounded-md md:hidden" />
                <span className="font-semibold text-sm sm:text-base">Docket</span>
              </div>
            )}
          </div>

          {/* items-stretch: New Work Item button matches the nav switcher's height (DOCK-16) */}
          <div className="flex items-stretch gap-2 shrink-0">
            {/* Desktop Always-Visible Nav Bar */}
            <div className="hidden sm:flex items-center p-1 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeView === tab.id;
                const disabled = tab.id !== 'projects' && !currentProject;
                return (
                  <button
                    key={tab.id}
                    disabled={disabled}
                    onClick={() => navigateView(tab.id)}
                    className={`px-2.5 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 transition disabled:opacity-40 ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Icon size={13} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {projects.length > 0 && (
              <button
                type="button"
                onClick={() => setShowQuickAdd(true)}
                title="New Work Item (C)"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shadow-xs transition shrink-0"
              >
                <Plus size={14} />
                <span>New Work Item</span>
                <span className="ml-0.5 px-1 py-0.5 rounded bg-white/15 font-mono text-[10px] leading-none opacity-85 hidden xl:inline">
                  C
                </span>
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace + Desktop Slide-out Detail Pane */}
        <div className="flex-1 flex min-h-0 md:overflow-hidden">
          {/* Main Scroll Area */}
          <main className="flex-1 min-w-0 md:overflow-y-auto sidebar-scroll px-3 sm:px-6 py-4 sm:py-5 pb-24 md:pb-8">
            <div className="max-w-6xl mx-auto">
              {loading ? (
                <div className="py-20 text-center text-sm text-[var(--text-muted)]">
                  Loading Docket...
                </div>
              ) : activeView === 'projects' || !currentProject ? (
                <OverviewView
                  projects={projects}
                  activeProjectId={currentProject?.id}
                  menuProjectId={projectMenu?.project?.id}
                  onProjectContextMenu={openProjectMenu}
                  onSelectProject={(pid) => switchProject(pid, 'backlog')}
                  onNewProject={() => setShowProjectModal(true)}
                />
              ) : activeView === 'backlog' ? (
                <BacklogView
                  project={currentProject}
                  items={items}
                  selectedItemId={selectedItemId}
                  searchInputRef={searchInputRef}
                  onCreateItem={handleCreateItem}
                  onUpdateItem={handleUpdateItem}
                  onDeleteItem={handleDeleteItem}
                  onReorderItems={handleReorderItems}
                  onSelectItem={setSelectedItemId}
                  onToast={showToast}
                />
              ) : (
                <ProjectSettingsView
                  project={currentProject}
                  onUpdateProject={handleUpdateProject}
                  onDeleteProject={handleDeleteProject}
                  onProjectChanged={refreshAll}
                  onToast={showToast}
                />
              )}
            </div>
          </main>

          {/* Desktop Non-Blocking Side-by-Side Slide-out Detail Pane */}
          {isDesktop && (
            <div
              aria-hidden={!selectedItemId}
              className={`shrink-0 h-full overflow-hidden transition-[width,opacity] duration-250 ease-out border-l bg-[var(--surface)] ${
                selectedItemId
                  ? 'w-[420px] lg:w-[460px] xl:w-[520px] opacity-100 border-[var(--border-strong)] shadow-xl'
                  : 'w-0 opacity-0 border-transparent pointer-events-none'
              }`}
            >
              <div className="w-[420px] lg:w-[460px] xl:w-[520px] h-full">
                {renderedItemId && (
                  <ItemDrawer
                    mode="panel"
                    itemId={renderedItemId}
                    externalUpdatedAt={items.find((i) => i.id === renderedItemId)?.updated_at}
                    project={currentProject}
                    onClose={() => setSelectedItemId(null)}
                    onUpdated={() => {
                      if (currentProject?.id) loadProjectDetail(currentProject.id);
                      loadProjects();
                    }}
                    onDeleted={() => {
                      if (currentProject?.id) loadProjectDetail(currentProject.id);
                      loadProjects();
                    }}
                    onToast={showToast}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Mobile Bottom Dock — Projects / Backlog / Settings / Add */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--surface)] border-t border-[var(--border)] px-2 pt-1.5 safe-bottom flex items-center justify-around">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            const disabled = tab.id !== 'projects' && !currentProject;
            return (
              <button
                key={tab.id}
                disabled={disabled}
                onClick={() => navigateView(tab.id)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-medium transition disabled:opacity-35 ${
                  active ? 'text-indigo-400' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon size={18} />
                {tab.label}
              </button>
            );
          })}

          <button
            onClick={() =>
              activeView === 'projects' || projects.length === 0
                ? setShowProjectModal(true)
                : setShowQuickAdd(true)
            }
            className="flex flex-col items-center gap-0.5 px-3.5 py-1 rounded-xl text-[10px] font-semibold text-white bg-indigo-600 shadow-lg shadow-indigo-600/30"
          >
            <Plus size={18} />
            Add
          </button>
        </nav>
      </div>

      {/* Overlays */}
      {!isDesktop && selectedItemId && (
        <ItemDrawer
          mode="overlay"
          itemId={selectedItemId}
          project={currentProject}
          onClose={() => setSelectedItemId(null)}
          onUpdated={() => {
            if (currentProject?.id) loadProjectDetail(currentProject.id);
            loadProjects();
          }}
          onDeleted={() => {
            if (currentProject?.id) loadProjectDetail(currentProject.id);
            loadProjects();
          }}
          onToast={showToast}
        />
      )}

      {(showProjectModal || (showQuickAdd && projects.length > 0)) && (
        <AddSheet
          initialMode={showProjectModal ? 'project' : 'item'}
          projects={projects.filter((p) => !p.archived || p.id === currentProject?.id)}
          defaultProjectId={currentProject?.id || projects[0]?.id}
          onClose={() => {
            setShowProjectModal(false);
            setShowQuickAdd(false);
          }}
          onCreateItem={handleCreateItem}
          onCreateProject={handleCreateProject}
        />
      )}

      {projectMenu && (
        <ProjectContextMenu
          menu={projectMenu}
          onClose={closeProjectMenu}
          onOpen={(p) => switchProject(p.id, 'backlog')}
          onSettings={(p) => switchProject(p.id, 'settings')}
          onToggleArchive={handleToggleArchive}
        />
      )}

      {showMcpModal && <McpModal onClose={() => setShowMcpModal(false)} onToast={showToast} />}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl shadow-xl border text-xs font-medium flex items-center gap-2 ${
            toast.tone === 'error'
              ? 'bg-red-950/95 border-red-500/40 text-red-200'
              : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--text)]'
          }`}
        >
          <span>{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="text-[var(--text-subtle)] hover:text-[var(--text)]"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
