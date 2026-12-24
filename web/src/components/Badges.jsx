import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bug,
  CheckCircle2,
  Circle,
  CircleDot,
  ClipboardList,
  Eye,
  HardDrive,
  Laptop,
  Lightbulb,
  Minus,
  Monitor,
  Server,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { PRIORITY_MAP, STATUS_MAP, TYPE_MAP } from '../constants.js';

export function StatusIcon({ status, size = 16, className = '' }) {
  const s = STATUS_MAP[status] || STATUS_MAP.todo;
  const props = { size, style: { color: s.color }, className: `shrink-0 ${className}` };
  switch (status) {
    case 'done':
      return <CheckCircle2 {...props} />;
    case 'in_progress':
      return <CircleDot {...props} />;
    case 'in_review':
      return <Eye {...props} />;
    case 'blocked':
      return <AlertCircle {...props} />;
    default:
      return <Circle {...props} />;
  }
}

export function StatusPill({ status }) {
  const s = STATUS_MAP[status] || STATUS_MAP.todo;
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap"
      style={{ color: s.color, backgroundColor: s.bg }}
    >
      <StatusIcon status={status} size={12} />
      {s.label}
    </span>
  );
}

export function PriorityIcon({ priority, size = 14, showLabel = false }) {
  const p = PRIORITY_MAP[priority] || PRIORITY_MAP.medium;
  const props = { size, style: { color: p.color }, className: 'shrink-0' };
  let icon;
  switch (priority) {
    case 'urgent':
      icon = <AlertTriangle {...props} />;
      break;
    case 'high':
      icon = <ArrowUp {...props} />;
      break;
    case 'low':
      icon = <ArrowDown {...props} />;
      break;
    default:
      icon = <Minus {...props} />;
      break;
  }
  if (!showLabel) return <span title={`Priority: ${p.label}`} className="inline-flex items-center">{icon}</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: p.color }}>
      {icon}
      {p.label}
    </span>
  );
}

export function TypeBadge({ type, compact = false }) {
  const t = TYPE_MAP[type] || TYPE_MAP.feature;
  const iconProps = { size: 11, className: 'shrink-0' };
  let icon;
  switch (type) {
    case 'bug':
      icon = <Bug {...iconProps} />;
      break;
    case 'task':
    case 'chore':
      icon = <ClipboardList {...iconProps} />;
      break;
    case 'idea':
      icon = <Lightbulb {...iconProps} />;
      break;
    default:
      icon = <Sparkles {...iconProps} />;
      break;
  }
  return (
    <span
      title={compact ? t.label : undefined}
      aria-label={compact ? t.label : undefined}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium shrink-0"
      style={{ color: t.color, backgroundColor: t.bg }}
    >
      {icon}
      {!compact && t.label}
    </span>
  );
}

export function inferProjectDevice(project) {
  if (!project) return '';
  if (project.device && project.device.trim()) return project.device.trim();
  const ws = (project.workspace_path || '').replace(/\\/g, '/');
  if (!ws) return '';
  if (/^\/users\//i.test(ws)) return 'Mac';
  if (/^[a-z]:\//i.test(ws)) return 'Windows';
  return 'Linux';
}

export function DeviceBadge({ project, compact = false }) {
  const label = inferProjectDevice(project);
  if (!label) return null;
  const low = label.toLowerCase();
  let Icon = HardDrive;
  let color = '#94a3b8';
  let bg = 'rgba(148,163,184,0.14)';

  if (low.includes('casa') || low.includes('server') || low.includes('linux')) {
    Icon = Server;
    color = '#10b981';
    bg = 'rgba(16,185,129,0.13)';
  } else if (low.includes('laptop')) {
    Icon = Laptop;
    color = '#a855f7';
    bg = 'rgba(168,85,247,0.14)';
  } else if (low.includes('desktop') || low.includes('pc') || low.includes('windows')) {
    Icon = Monitor;
    color = '#38bdf8';
    bg = 'rgba(56,189,248,0.14)';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md font-medium whitespace-nowrap shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{ color, backgroundColor: bg }}
    >
      <Icon size={compact ? 10 : 11} className="shrink-0" />
      {label}
    </span>
  );
}

export function formatRelativeTime(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 14) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

/**
 * Project symbol: the project's uploaded/detected icon if it has one, otherwise its color dot.
 * `size` is the box size in px; the fallback dot is drawn smaller inside the same box so rows
 * line up whether or not a project has an icon.
 */
export function ProjectIcon({ project, size = 16, className = '' }) {
  const [failed, setFailed] = useState(false);
  const url = project?.icon_url;
  useEffect(() => setFailed(false), [url]);
  const box = { width: size, height: size };
  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        draggable={false}
        onError={() => setFailed(true)}
        style={box}
        className={`shrink-0 object-contain rounded-[4px] ${className}`}
      />
    );
  }
  const dot = Math.max(8, Math.round(size * 0.62));
  return (
    <span style={box} className={`shrink-0 inline-flex items-center justify-center ${className}`}>
      <span
        className="rounded-full"
        style={{ width: dot, height: dot, backgroundColor: project?.color || '#6366f1' }}
      />
    </span>
  );
}
