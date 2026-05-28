import React from 'react';

const JIRA_COLORS = {
  'Assigned': 'bg-blue-900/50 text-blue-300 border-blue-800',
  'Awaiting Developer Review': 'bg-purple-900/50 text-purple-300 border-purple-800',
  'Code Complete': 'bg-emerald-900/50 text-emerald-300 border-emerald-800',
  'Awaiting Validation': 'bg-amber-900/50 text-amber-300 border-amber-800',
  'Awaiting Manual Testing': 'bg-amber-900/50 text-amber-300 border-amber-800',
  'Awaiting Support Testing': 'bg-amber-900/50 text-amber-300 border-amber-800',
  'Awaiting Dependency': 'bg-rose-900/50 text-rose-300 border-rose-800',
  'Hold': 'bg-slate-800 text-slate-400 border-slate-700',
  'Closed': 'bg-slate-800 text-slate-400 border-slate-700',
};

const LOCAL_COLORS = {
  'idle': 'bg-slate-800 text-slate-400 border-slate-700',
  'conflict-detected': 'bg-rose-900/50 text-rose-300 border-rose-800',
  'action-needed': 'bg-purple-900/50 text-purple-300 border-purple-800',
  'queued': 'bg-cyan-900/50 text-cyan-300 border-cyan-800',
  'awaiting-approval': 'bg-cyan-900/50 text-cyan-300 border-cyan-800',
  'processing': 'bg-blue-900/50 text-blue-300 border-blue-800',
  'needs-review': 'bg-amber-900/50 text-amber-300 border-amber-800',
  'cancelled': 'bg-slate-800 text-slate-400 border-slate-700',
  'declined': 'bg-slate-800 text-slate-400 border-slate-700',
  'error': 'bg-rose-900/50 text-rose-300 border-rose-800',
};

const LOCAL_LABEL = {
  'conflict-detected': 'Conflict Detected',
  'action-needed': 'Action Needed',
  'awaiting-approval': 'Awaiting Approval',
  'needs-review': 'Needs Review',
};

export default function StatusBadge({ label, kind }) {
  const cls = (kind === 'jira' ? JIRA_COLORS[label] : LOCAL_COLORS[label]) || 'bg-slate-800 text-slate-400 border-slate-700';
  const text = (kind === 'local' && LOCAL_LABEL[label]) || label;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs border ${cls}`}>
      {text}
    </span>
  );
}
