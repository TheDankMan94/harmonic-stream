'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const handler = (_event, ...args) => callback(...args);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('hs', {
  onTransport: (callback) => subscribe('transport', callback),
  onUI: (callback) => subscribe('ui', callback),
  stationTuned: (info) => ipcRenderer.send('station-tuned', info),
  playerState: (state) => ipcRenderer.send('player-state', state),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  setMini: (on) => ipcRenderer.send('set-mini', !!on),
  getPrefs: () => ipcRenderer.invoke('prefs:get'),
  setPref: (key, value) => ipcRenderer.invoke('prefs:set', key, value),
  platform: process.platform
});
