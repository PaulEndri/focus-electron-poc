const fs = require('fs');
const path = require('path');
const { app } = require('electron');

let cache = null;
let filePath = null;

function getFilePath() {
  if (filePath) return filePath;
  filePath = path.join(app.getPath('userData'), 'settings.json');
  return filePath;
}

const DEFAULTS = {
  autonomous: false,
};

function load() {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(getFilePath(), 'utf8')) };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache;
}

function save() {
  fs.writeFileSync(getFilePath(), JSON.stringify(cache, null, 2));
}

function get(key) {
  return load()[key];
}

function set(key, value) {
  load();
  cache[key] = value;
  save();
  return cache[key];
}

function all() {
  return { ...load() };
}

module.exports = { get, set, all };
