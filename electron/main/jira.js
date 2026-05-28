require('dotenv').config();

const BASE_URL = process.env.JIRA_BASE_URL || 'https://focussis.atlassian.net';
const FIELDS = 'summary,status,description,customfield_14599,customfield_10102,customfield_13541,customfield_14757';

function authHeader() {
  return 'Basic ' + Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_KEY}`).toString('base64');
}

function commonHeaders() {
  return { Authorization: authHeader(), Accept: 'application/json', 'Content-Type': 'application/json' };
}

async function getIssue(issueKey) {
  const res = await fetch(`${BASE_URL}/rest/api/3/issue/${issueKey}?fields=${FIELDS}`, {
    headers: { Authorization: authHeader(), Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`getIssue ${issueKey}: ${res.status}`);
  return res.json();
}

async function searchIssues(jql) {
  const res = await fetch(`${BASE_URL}/rest/api/3/search/jql`, {
    method: 'POST',
    headers: commonHeaders(),
    body: JSON.stringify({ jql, fields: FIELDS.split(','), maxResults: 100 }),
  });
  if (!res.ok) throw new Error(`searchIssues: ${res.status}`);
  const data = await res.json();
  return data.issues ?? [];
}

function adfToText(field) {
  if (!field) return '';
  if (typeof field === 'string') return field;
  let out = '';
  function walk(node) {
    if (!node) return;
    if (node.type === 'text') out += node.text;
    if (Array.isArray(node.content)) node.content.forEach(walk);
    if (node.type === 'paragraph' || node.type === 'codeBlock' || node.type === 'hardBreak') out += '\n';
  }
  walk(field);
  return out.trim();
}

async function getTransitions(issueKey) {
  const res = await fetch(`${BASE_URL}/rest/api/3/issue/${issueKey}/transitions`, {
    headers: { Authorization: authHeader(), Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`getTransitions ${issueKey}: ${res.status}`);
  const data = await res.json();
  return data.transitions ?? [];
}

async function applyTransition(issueKey, transitionId) {
  const res = await fetch(`${BASE_URL}/rest/api/3/issue/${issueKey}/transitions`, {
    method: 'POST',
    headers: commonHeaders(),
    body: JSON.stringify({ transition: { id: transitionId } }),
  });
  if (!res.ok) throw new Error(`applyTransition ${issueKey} → ${transitionId}: ${res.status} ${await res.text()}`);
}

async function transitionByName(issueKey, transitionName) {
  const transitions = await getTransitions(issueKey);
  const match = transitions.find(t => t.name === transitionName);
  if (!match) {
    throw new Error(`transition "${transitionName}" not available on ${issueKey} (have: ${transitions.map(t => t.name).join(', ')})`);
  }
  await applyTransition(issueKey, match.id);
}

// Walk transitions toward a target status. For "Code Complete" we may need to
// pass through "Back to Assigned" first. Try direct, otherwise step via fallback.
async function transitionToStatus(issueKey, targetName) {
  const directHits = ['Code Complete', 'Back to Assigned', 'Close', 'Developer Review Complete'];
  for (let attempt = 0; attempt < 3; attempt++) {
    const transitions = await getTransitions(issueKey);
    const direct = transitions.find(t => t.name === targetName);
    if (direct) {
      await applyTransition(issueKey, direct.id);
      return;
    }
    // Try to advance toward Assigned as a staging point
    const back = transitions.find(t => t.name === 'Back to Assigned');
    if (back && targetName !== 'Back to Assigned') {
      await applyTransition(issueKey, back.id);
      continue;
    }
    throw new Error(`no path to "${targetName}" (current transitions: ${transitions.map(t => t.name).join(', ')})`);
  }
  throw new Error(`could not reach "${targetName}" after 3 hops`);
}

module.exports = { getIssue, searchIssues, adfToText, getTransitions, applyTransition, transitionByName, transitionToStatus };
