const EventEmitter = require('events');
const { searchIssues, adfToText } = require('./jira');
const { get: getStored, set: setStored, all: allStored, remove: removeStored } = require('./store');

const JQL = process.env.DASHBOARD_JQL
  || 'assignee = currentUser() AND project = FOCUS AND statusCategory != Done AND status != "Hold" ORDER BY updated DESC';

function fieldText(field) {
  if (!field) return '';
  if (typeof field === 'string') return field;
  return JSON.stringify(field);
}

function extractState(issue) {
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

function hasChanged(stored, current) {
  if (!stored) return true;
  return stored.status !== current.status || stored.errors !== current.errors || stored.summary !== current.summary;
}

class Poller extends EventEmitter {
  constructor(intervalMs) {
    super();
    this.intervalMs = intervalMs;
    this._timer = null;
  }

  start() {
    this._poll();
    this._timer = setInterval(() => this._poll(), this.intervalMs);
  }

  stop() {
    clearInterval(this._timer);
  }

  async _poll() {
    this.emit('poll:start', { at: Date.now() });
    try {
      const issues = await searchIssues(JQL);
      const seen = new Set();
      for (const issue of issues) {
        const current = extractState(issue);
        const stored = getStored(issue.key);
        seen.add(issue.key);
        if (hasChanged(stored, current)) {
          setStored(issue.key, current);
          this.emit('ticket:changed', { issueKey: issue.key, current, previous: stored });
        }
      }
      // Tickets that previously appeared but are no longer in the JQL result —
      // closed, resolved, unassigned, etc. Emit removal so UI/state can drop them.
      const stored = allStored();
      for (const key of Object.keys(stored)) {
        if (!seen.has(key)) {
          removeStored(key);
          this.emit('ticket:removed', { issueKey: key });
        }
      }
      this.emit('poll:done', { at: Date.now(), checked: issues.length });
    } catch (err) {
      this.emit('poll:error', { error: err.message });
    }
  }
}

module.exports = Poller;
