const EventEmitter = require('events');
const { Notification } = require('electron');
const { getIssue, adfToText } = require('./jira');
const { set: setStored } = require('./store');
const { runSkill, cancelSkill } = require('./handlers');
const settings = require('./settings');

function fieldText(field) {
  if (!field) return '';
  if (typeof field === 'string') return field;
  return JSON.stringify(field);
}

function extractCurrentState(issue) {
  const branch = issue.fields['customfield_10102'] || null;
  return {
    status: issue.fields.status.name,
    errors: fieldText(issue.fields['customfield_14599']),
    errorsText: adfToText(issue.fields['customfield_14599']),
    summary: issue.fields.summary,
    branch,
    descriptionText: adfToText(issue.fields.description),
    aiReviewText: adfToText(issue.fields['customfield_14757']),
    mergeCommand: branch ? `svn merge svn://focus-sis.com/focus/branches/12.0/dev/${branch}` : null,
  };
}

function determineAction({ status, errors }) {
  if (status === 'Assigned' && /conflict/i.test(errors)) return 'rebase';
  if (status === 'Awaiting Developer Review') return 'autofix';
  return null;
}

// Actions that result in code or Jira mutations — prompt for these in non-autonomous mode.
const MUTATING_ACTIONS = new Set(['rebase', 'autofix']);

class Processor extends EventEmitter {
  constructor() {
    super();
    this.queue = [];
    this.processing = false;
    this.pending = new Map(); // issueKey -> { resolve, reject } awaiting approval
    this.needsReviewSeen = new Map();
    this._manualSet = new Set(); // issueKeys queued manually — bypass autonomous gate
  }

  enqueue(issueKey, opts = {}) {
    if (this.queue.includes(issueKey)) return;
    this.queue.push(issueKey);
    if (opts.manual) this._manualSet.add(issueKey);
    this.emit('event', { issueKey, type: 'queued', action: 'pending-validation' });
    this._drain();
  }

  cancel(issueKey) {
    return cancelSkill(issueKey);
  }

  approve(issueKey) {
    const p = this.pending.get(issueKey);
    if (p) {
      this.pending.delete(issueKey);
      p.resolve(true);
      return true;
    }
    return false;
  }

  decline(issueKey) {
    const p = this.pending.get(issueKey);
    if (p) {
      this.pending.delete(issueKey);
      p.resolve(false);
      this.emit('event', { issueKey, type: 'processing-end', outcome: 'declined' });
      return true;
    }
    return false;
  }

  _waitForApproval(issueKey, action) {
    return new Promise((resolve) => {
      this.pending.set(issueKey, { resolve });
      this.emit('event', { issueKey, type: 'awaiting-approval', action });
      try {
        new Notification({
          title: 'Approval needed',
          body: `${issueKey}: ${action}? (autonomous mode is off)`,
        }).show();
      } catch {}
    });
  }

  async _drain() {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;
    const issueKey = this.queue.shift();
    try {
      await this._process(issueKey);
    } catch (err) {
      this.emit('event', { issueKey, type: 'processing-end', outcome: 'error', error: err.message });
    } finally {
      this.processing = false;
      this._drain();
    }
  }

  async _process(issueKey) {
    const issue = await getIssue(issueKey);
    const current = extractCurrentState(issue);
    setStored(issueKey, current);
    this.emit('event', { issueKey, type: 'jira-update', data: current });

    const action = determineAction(current);
    if (!action) {
      this.emit('event', { issueKey, type: 'processing-end', outcome: 'skipped' });
      return;
    }

    this.emit('event', { issueKey, type: 'queued', action });

    const isManual = this._manualSet.delete(issueKey);
    if (!isManual && !settings.get('autonomous') && MUTATING_ACTIONS.has(action)) {
      const approved = await this._waitForApproval(issueKey, action);
      if (!approved) return;
    }

    this.needsReviewSeen.delete(issueKey);
    const skill = action === 'rebase' ? 'focus.rebase' : 'focus.branch-autofix';

    const onEvent = (evt) => {
      this.emit('event', { issueKey, ...evt });
      if (evt.type === 'needs-review' && !this.needsReviewSeen.has(issueKey)) {
        this.needsReviewSeen.set(issueKey, evt.reason);
        try {
          new Notification({
            title: 'Developer intervention required',
            body: `${issueKey}: ${evt.reason}`.slice(0, 200),
          }).show();
        } catch {}
      }
    };

    await runSkill(issueKey, skill, onEvent);

    try {
      const updated = await getIssue(issueKey);
      const updatedState = extractCurrentState(updated);
      setStored(issueKey, updatedState);
      this.emit('event', { issueKey, type: 'jira-update', data: updatedState });
    } catch (err) {
      this.emit('event', { issueKey, type: 'log-line', line: `[post-fetch error] ${err.message}` });
    }
  }
}

module.exports = { Processor, determineAction };
