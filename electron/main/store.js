const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let cache = null;
let storePath = null;

function getStorePath() {
  if (storePath) return storePath;
  storePath = path.join(app.getPath('userData'), 'state.json');
  return storePath;
}

function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(getStorePath(), 'utf8'));
  } catch {
    cache = {};
  }
  return cache;
}

function save(state) {
  cache = state;
  fs.writeFileSync(getStorePath(), JSON.stringify(state, null, 2));
}

function get(issueKey) {
  return load()[issueKey] ?? null;
}

function set(issueKey, data) {
  const state = load();
  state[issueKey] = { ...state[issueKey], ...data, updatedAt: new Date().toISOString() };
  save(state);
}

function all() {
  return load();
}

function remove(issueKey) {
  const state = load();
  if (state[issueKey]) {
    delete state[issueKey];
    save(state);
  }
}

module.exports = { get, set, load, all, remove };
