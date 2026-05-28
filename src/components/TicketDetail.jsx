import React, { useEffect, useRef, useState } from 'react';
import StatusBadge from './StatusBadge.jsx';
import { effectiveLocalState } from '../App.jsx';

function TransitionMenu({ ticketKey, ticket }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const options = ['Assigned', 'Code Complete', 'Close'];
  if (ticket.status === 'Awaiting Developer Review') options.unshift('Developer Review Complete');

  const apply = async (target) => {
    if (busy) return;
    setBusy(target);
    setError(null);
    const res = await window.api?.transition(ticketKey, target);
    if (!res?.ok) setError(res?.error || 'transition failed');
    setBusy(null);
  };

  return (
    <span className="ml-auto flex items-center gap-1">
      {options.map(opt => (
        <button
          key={opt}
          onClick={() => apply(opt)}
          disabled={!!busy}
          className="px-2 py-0.5 rounded text-xs bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 disabled:opacity-50"
        >
          {busy === opt ? '…' : opt}
        </button>
      ))}
      {error && <span className="text-xs text-rose-400 ml-1">{error}</span>}
    </span>
  );
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  if (!text) return null;
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1200); }}
      className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700"
    >
      {copied ? 'copied' : 'copy'}
    </button>
  );
}

function Section({ title, children, action }) {
  return (
    <section className="mb-6">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs uppercase tracking-wide text-slate-500 font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function PreformattedText({ text, empty = '—' }) {
  if (!text || !text.trim()) return <div className="text-slate-500 text-sm italic">{empty}</div>;
  return (
    <div className="font-mono text-xs text-slate-300 whitespace-pre-wrap bg-slate-900/50 border border-slate-800 rounded p-3 max-h-96 overflow-y-auto">
      {text}
    </div>
  );
}

function detailMode(ticket) {
  if (!ticket) return 'empty';
  if (/conflict/i.test(ticket.errors || '')) return 'conflict';
  if (ticket.status === 'Awaiting Developer Review') return 'review';
  return 'default';
}

export default function TicketDetail({ ticketKey, ticket }) {
  const logRef = useRef(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [ticket?.log]);

  if (!ticket) {
    return <div className="p-6 text-slate-500">Select a ticket from the list.</div>;
  }

  const mode = detailMode(ticket);
  const local = effectiveLocalState(ticket);
  const onApprove = () => window.api?.approve(ticketKey);
  const onDecline = () => window.api?.decline(ticketKey);
  const onCancel = () => window.api?.cancel(ticketKey);
  const onRunManually = () => window.api?.runManually(ticketKey);

  return (
    <div className="p-6">
      <header className="mb-4">
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
          <span className="font-mono">{ticketKey}</span>
          {ticket.branch && (
            <>
              <span>·</span>
              <span className="font-mono">{ticket.branch}</span>
            </>
          )}
        </div>
        <h2 className="text-lg font-semibold mb-2">{ticket.summary || '—'}</h2>
        <div className="flex items-center gap-2 text-sm flex-wrap">
          <StatusBadge label={ticket.status || '—'} kind="jira" />
          <span className="text-slate-600">·</span>
          <StatusBadge label={local} kind="local" />
          {ticket.action && <span className="text-slate-400 text-xs">action: {ticket.action}</span>}
          <TransitionMenu ticketKey={ticketKey} ticket={ticket} />
        </div>
      </header>

      {(local === 'conflict-detected' || local === 'action-needed') && (
        <div className="mb-6 p-4 rounded bg-slate-900/60 border border-slate-700">
          <div className="text-slate-200 mb-3 text-sm">
            {local === 'conflict-detected'
              ? 'A merge conflict was detected for this ticket. Run focus.rebase locally to attempt resolution.'
              : 'This ticket is awaiting developer review. Run focus.branch-autofix locally to apply auto-fixable findings.'}
          </div>
          <button
            onClick={onRunManually}
            className="px-4 py-1.5 rounded bg-blue-700 hover:bg-blue-600 text-white text-sm"
          >
            {local === 'conflict-detected' ? 'Try rebase' : 'Run branch autofix'}
          </button>
        </div>
      )}

      {ticket.localState === 'awaiting-approval' && (
        <div className="mb-6 p-4 rounded bg-cyan-900/30 border border-cyan-700">
          <div className="text-cyan-200 mb-3 text-sm">
            Autonomous mode is off. Approve to run <span className="font-semibold">{ticket.action}</span> on {ticketKey}?
          </div>
          <div className="flex gap-2">
            <button onClick={onApprove} className="px-4 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-sm">
              Approve
            </button>
            <button onClick={onDecline} className="px-4 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white text-sm">
              Decline
            </button>
          </div>
        </div>
      )}

      {ticket.localState === 'processing' && (
        <div className="mb-6">
          <div className="flex justify-between items-center text-xs text-slate-400 mb-1">
            <span>{ticket.skill} · {ticket.currentStep || 'starting…'}</span>
            <div className="flex items-center gap-3">
              <span>{ticket.progress ?? 0}%</span>
              <button
                onClick={onCancel}
                className="px-2 py-0.5 rounded text-xs bg-rose-900/50 text-rose-300 border border-rose-800 hover:bg-rose-900/80"
              >
                Cancel
              </button>
            </div>
          </div>
          <div className="h-2 bg-slate-800 rounded overflow-hidden">
            <div className="h-full bg-blue-500 transition-all" style={{ width: `${ticket.progress ?? 0}%` }} />
          </div>
        </div>
      )}

      {ticket.localState === 'needs-review' && ticket.reason && (
        <div className="mb-6 p-3 rounded bg-amber-900/40 border border-amber-700 text-amber-200 text-sm">
          <div className="font-semibold mb-1">Developer intervention required</div>
          <div className="text-xs">{ticket.reason}</div>
        </div>
      )}

      {ticket.errorsText && ticket.errorsText.trim() && (
        <Section title="Errors">
          <PreformattedText text={ticket.errorsText} />
        </Section>
      )}

      {mode === 'review' && (
        <Section title="AI Code Review">
          <PreformattedText text={ticket.aiReviewText} empty="No AI review on this ticket yet." />
        </Section>
      )}

      {mode === 'default' && (
        <>
          <Section title="Description">
            <PreformattedText text={ticket.descriptionText} empty="No description." />
          </Section>
          <Section title="Merge command" action={<CopyButton text={ticket.mergeCommand} />}>
            <PreformattedText text={ticket.mergeCommand} empty="No branch name on ticket." />
          </Section>
        </>
      )}

      {ticket.log?.length > 0 && (
        <Section title="Skill output">
          <div ref={logRef} className="font-mono text-xs text-slate-300 whitespace-pre-wrap bg-slate-900/50 border border-slate-800 rounded p-3 max-h-96 overflow-y-auto">
            {ticket.log.join('\n')}
          </div>
        </Section>
      )}
    </div>
  );
}
