import React from 'react';
import StatusBadge from './StatusBadge.jsx';
import { effectiveLocalState } from '../App.jsx';

export default function TicketList({ tickets, order, selectedKey, onSelect }) {
  if (!order.length) {
    return <div className="p-4 text-slate-500 text-sm">No tickets — waiting for first poll…</div>;
  }
  return (
    <ul className="divide-y divide-slate-800">
      {order.map(key => {
        const t = tickets[key];
        const isSelected = key === selectedKey;
        const local = effectiveLocalState(t);
        return (
          <li
            key={key}
            onClick={() => onSelect(key)}
            className={`p-3 cursor-pointer transition-colors ${isSelected ? 'bg-slate-800' : 'hover:bg-slate-900'}`}
          >
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-xs text-slate-400">{key}</span>
              <span className="text-xs text-slate-600">·</span>
              <StatusBadge label={t.status || '—'} kind="jira" />
            </div>
            <div className="text-sm text-slate-200 truncate mb-2">{t.summary || ''}</div>
            <div className="flex items-center gap-2">
              <StatusBadge label={local} kind="local" />
              {t.localState === 'processing' && (
                <>
                  <div className="flex-1 h-1 bg-slate-800 rounded overflow-hidden">
                    <div className="h-full bg-blue-500 transition-all" style={{ width: `${t.progress ?? 0}%` }} />
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); window.api?.cancel(key); }}
                    className="px-1.5 py-0.5 rounded text-[10px] bg-rose-900/50 text-rose-300 border border-rose-800 hover:bg-rose-900/80"
                  >
                    Cancel
                  </button>
                </>
              )}
              {t.localState === 'awaiting-approval' && (
                <div className="flex gap-1">
                  <button
                    onClick={(e) => { e.stopPropagation(); window.api?.approve(key); }}
                    className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-700 text-white"
                  >
                    Approve
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); window.api?.decline(key); }}
                    className="px-1.5 py-0.5 rounded text-[10px] bg-slate-700 text-white"
                  >
                    Decline
                  </button>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
