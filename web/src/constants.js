export const STATUSES = [
  { id: 'todo', label: 'To Do', short: 'To Do', color: '#94a3b8', bg: 'rgba(148,163,184,0.14)' },
  { id: 'in_progress', label: 'In Progress', short: 'Doing', color: '#3b82f6', bg: 'rgba(59,130,246,0.16)' },
  { id: 'in_review', label: 'In Review', short: 'Review', color: '#a855f7', bg: 'rgba(168,85,247,0.16)' },
  { id: 'blocked', label: 'Blocked', short: 'Blocked', color: '#ef4444', bg: 'rgba(239,68,68,0.16)' },
  { id: 'done', label: 'Done', short: 'Done', color: '#10b981', bg: 'rgba(16,185,129,0.16)' },
];

export const STATUS_MAP = Object.fromEntries(STATUSES.map((s) => [s.id, s]));

export const PRIORITIES = [
  { id: 'urgent', label: 'Urgent', color: '#ef4444', weight: 0 },
  { id: 'high', label: 'High', color: '#f97316', weight: 1 },
  { id: 'medium', label: 'Medium', color: '#eab308', weight: 2 },
  { id: 'low', label: 'Low', color: '#64748b', weight: 3 },
];

export const PRIORITY_MAP = Object.fromEntries(PRIORITIES.map((p) => [p.id, p]));

export const MAX_TITLE_LENGTH = 140;

export const ITEM_TYPES = [
  { id: 'feature', label: 'Feature', color: '#6366f1', bg: 'rgba(99,102,241,0.14)' },
  { id: 'bug', label: 'Bug', color: '#ef4444', bg: 'rgba(239,68,68,0.14)' },
  { id: 'task', label: 'Task', color: '#64748b', bg: 'rgba(100,116,139,0.16)' },
  { id: 'idea', label: 'Idea', color: '#f59e0b', bg: 'rgba(245,158,11,0.14)' },
];

export const TYPE_MAP = {
  ...Object.fromEntries(ITEM_TYPES.map((t) => [t.id, t])),
  chore: { id: 'task', label: 'Task', color: '#64748b', bg: 'rgba(100,116,139,0.16)' },
};

export const PROJECT_COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#f97316',
  '#ef4444',
  '#3b82f6',
  '#14b8a6',
];

export function nextQuickStatus(current) {
  if (current === 'todo') return 'in_progress';
  if (current === 'in_progress') return 'done';
  if (current === 'in_review') return 'done';
  if (current === 'blocked') return 'in_progress';
  return 'todo';
}
