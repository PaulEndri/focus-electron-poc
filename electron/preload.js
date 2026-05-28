const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getInitialState: () => ipcRenderer.invoke('initial-state'),
  cancel: (issueKey) => ipcRenderer.invoke('cancel', issueKey),
  approve: (issueKey) => ipcRenderer.invoke('approve', issueKey),
  decline: (issueKey) => ipcRenderer.invoke('decline', issueKey),
  runManually: (issueKey) => ipcRenderer.invoke('run-manually', issueKey),
  transition: (issueKey, targetName) => ipcRenderer.invoke('transition', issueKey, targetName),
  setAutonomous: (val) => ipcRenderer.invoke('set-autonomous', val),
  onTicketEvent: (cb) => {
    const listener = (_e, evt) => cb(evt);
    ipcRenderer.on('ticket:event', listener);
    return () => ipcRenderer.off('ticket:event', listener);
  },
  onPollEvent: (cb) => {
    const listener = (_e, evt) => cb(evt);
    ipcRenderer.on('poll:event', listener);
    return () => ipcRenderer.off('poll:event', listener);
  },
  onSettingsChanged: (cb) => {
    const listener = (_e, evt) => cb(evt);
    ipcRenderer.on('settings:changed', listener);
    return () => ipcRenderer.off('settings:changed', listener);
  },
});
