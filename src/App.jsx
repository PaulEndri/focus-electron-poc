import React, { useEffect, useState } from 'react';
import TicketList from './components/TicketList.jsx';
import TicketDetail from './components/TicketDetail.jsx';

const ACTIVE_STATES = new Set(['queued', 'awaiting-approval', 'processing', 'needs-review', 'error']);

function effectiveLocalState(ticket) {
  if (!ticket) return 'idle';
  if (ACTIVE_STATES.has(ticket.localState)) return ticket.localState;
  if (ticket.status === 'Assigned' && /conflict/i.test(ticket.errors || '')) return 'conflict-detected';
  if (ticket.status === 'Awaiting Developer Review') return 'action-needed';
  return 'idle';
}

export { effectiveLocalState };

export default function App() {
  const [tickets, setTickets] = useState({});
  const [selectedKey, setSelectedKey] = useState(null);
  const [pollingState, setPollingState] = useState({ lastPollAt: null, intervalMs: null });
  const [autonomous, setAutonomous] = useState(true);

  useEffect(() => {
    if (!window.api) return;

    window.api.getInitialState().then(({ tickets: hydrated, intervalMs, settings }) => {
      setTickets(hydrated);
      setPollingState(s => ({ ...s, intervalMs }));
      setAutonomous(!!settings?.autonomous);
      const firstKey = Object.keys(hydrated)[0];
      if (firstKey) setSelectedKey(firstKey);
    });

    const off = window.api.onTicketEvent(evt => {
      setTickets(prev => {
        const next = { ...prev };
        const key = evt.issueKey;
        const existing = next[key] || {};
        switch (evt.type) {
          case 'jira-update':
            next[key] = { ...existing, ...evt.data };
            break;
          case 'queued':
            next[key] = { ...existing, localState: 'queued', action: evt.action, progress: 0 };
            break;
          case 'awaiting-approval':
            next[key] = { ...existing, localState: 'awaiting-approval', action: evt.action };
            break;
          case 'processing-start':
            next[key] = { ...existing, localState: 'processing', skill: evt.skill, progress: 0, log: [] };
            break;
          case 'progress':
            next[key] = { ...existing, progress: evt.progress, currentStep: evt.step, log: [...(existing.log || []), evt.line].slice(-200) };
            break;
          case 'log-line':
            next[key] = { ...existing, log: [...(existing.log || []), evt.line].slice(-200) };
            break;
          case 'processing-end': {
            const idleOutcomes = new Set(['success', 'skipped', 'cancelled', 'declined']);
            const finalLocal = idleOutcomes.has(evt.outcome) ? 'idle' : evt.outcome;
            next[key] = { ...existing, localState: finalLocal, progress: evt.outcome === 'success' ? 100 : 0 };
            break;
          }
          case 'needs-review':
            next[key] = { ...existing, localState: 'needs-review', reason: evt.reason };
            break;
          case 'removed':
            delete next[key];
            break;
        }
        return next;
      });
    });

    const offPoll = window.api.onPollEvent(evt => {
      if (evt.phase === 'done') setPollingState(s => ({ ...s, lastPollAt: evt.at }));
    });

    const offSettings = window.api.onSettingsChanged?.(s => {
      if (typeof s.autonomous === 'boolean') setAutonomous(s.autonomous);
    });

    return () => { off?.(); offPoll?.(); offSettings?.(); };
  }, []);

  const STATUS_RANK = {
    'Awaiting Developer Review': 0,
    'Awaiting Validation': 1,
    'Assigned': 2,
  };
  const orderedKeys = Object.keys(tickets)
    .filter(k => tickets[k]?.status !== 'Hold')
    .sort((a, b) => {
      const sA = STATUS_RANK[tickets[a]?.status] ?? 99;
      const sB = STATUS_RANK[tickets[b]?.status] ?? 99;
      if (sA !== sB) return sA - sB;
      return a.localeCompare(b);
    });

  const toggleAutonomous = () => {
    const v = !autonomous;
    setAutonomous(v);
    window.api?.setAutonomous(v);
  };

  return (
    <div className="h-screen flex flex-col">
      <header className="h-12 bg-slate-900 border-b border-slate-800 flex items-center px-4 text-sm justify-between">
        <div className="flex items-center gap-3">
          <span className="font-semibold">Focus Dashboard</span>
          <span className="text-slate-400">
            {pollingState.intervalMs ? `Polling every ${pollingState.intervalMs / 60000}m` : 'idle'}
            {pollingState.lastPollAt && ` · last poll ${new Date(pollingState.lastPollAt).toLocaleTimeString()}`}
          </span>
        </div>
        <button
          onClick={toggleAutonomous}
          className={`px-3 py-1 rounded text-xs border transition-colors ${autonomous
            ? 'bg-emerald-900/40 text-emerald-300 border-emerald-800 hover:bg-emerald-900/60'
            : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'}`}
        >
          Autonomous: {autonomous ? 'ON' : 'OFF'}
        </button>
      </header>
      <main className="flex-1 flex overflow-hidden">
        <aside className="w-96 border-r border-slate-800 overflow-y-auto">
          <TicketList tickets={tickets} order={orderedKeys} selectedKey={selectedKey} onSelect={setSelectedKey} />
        </aside>
        <section className="flex-1 overflow-y-auto">
          <TicketDetail ticketKey={selectedKey} ticket={selectedKey ? tickets[selectedKey] : null} />
        </section>
      </main>
    </div>
  );
}
