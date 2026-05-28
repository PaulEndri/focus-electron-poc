require('dotenv').config();

const path = require('path');
const { app, BrowserWindow, ipcMain } = require('electron');

const Poller = require('./main/poller');
const { Processor, determineAction } = require('./main/processor');
const { all: storeAll } = require('./main/store');
const { transitionToStatus, getIssue } = require('./main/jira');
const settings = require('./main/settings');

const intervalMs = (parseFloat(process.env.JIRA_INTERVAL_MINUTES) || 5) * 60 * 1000;
const isDev = !app.isPackaged;

let mainWindow = null;
let poller = null;
let processor = null;

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    backgroundColor: '#020617',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) mainWindow.loadURL('http://localhost:5173');
  else mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

function startPipeline() {
  processor = new Processor();
  processor.on('event', (evt) => send('ticket:event', evt));

  poller = new Poller(intervalMs);
  poller.on('ticket:changed', ({ issueKey, current }) => {
    send('ticket:event', { issueKey, type: 'jira-update', data: current });
    if (settings.get('autonomous') && determineAction(current)) {
      processor.enqueue(issueKey);
    }
  });
  poller.on('ticket:removed', ({ issueKey }) => {
    send('ticket:event', { issueKey, type: 'removed' });
  });
  poller.on('poll:start', e => send('poll:event', { ...e, phase: 'start' }));
  poller.on('poll:done', e => send('poll:event', { ...e, phase: 'done' }));
  poller.on('poll:error', e => send('poll:event', { ...e, phase: 'error' }));
  poller.start();
}

ipcMain.handle('initial-state', () => ({
  tickets: storeAll(),
  intervalMs,
  settings: settings.all(),
}));
ipcMain.handle('cancel', (_e, issueKey) => processor?.cancel(issueKey) ?? false);
ipcMain.handle('approve', (_e, issueKey) => processor?.approve(issueKey) ?? false);
ipcMain.handle('decline', (_e, issueKey) => processor?.decline(issueKey) ?? false);
ipcMain.handle('run-manually', (_e, issueKey) => {
  if (!processor) return false;
  processor.enqueue(issueKey, { manual: true });
  return true;
});
ipcMain.handle('transition', async (_e, issueKey, targetName) => {
  try {
    await transitionToStatus(issueKey, targetName);
    // Refresh the ticket from Jira and broadcast the new state
    const updated = await getIssue(issueKey);
    const data = {
      status: updated.fields.status.name,
      summary: updated.fields.summary,
    };
    send('ticket:event', { issueKey, type: 'jira-update', data });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});
ipcMain.handle('set-autonomous', (_e, val) => {
  const v = settings.set('autonomous', !!val);
  send('settings:changed', { autonomous: v });
  return v;
});

app.whenReady().then(() => {
  createWindow();
  startPipeline();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (poller) poller.stop();
  if (process.platform !== 'darwin') app.quit();
});
