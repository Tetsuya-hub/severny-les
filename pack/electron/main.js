'use strict';
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const PORT = +(process.env.SEVER_PORT || 34134);
const GAME_DIR = app.isPackaged ? path.join(process.resourcesPath, 'game') : path.join(__dirname, 'game');
const URL = 'http://127.0.0.1:' + PORT + '/';

let win = null;
let srv = null;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

function startServer() {
  return new Promise((resolve) => {
    try {
      const mod = require(path.join(GAME_DIR, 'server.js'));
      srv = mod.startServer({ port: PORT, host: '0.0.0.0', root: GAME_DIR });
      srv.listen(PORT, (err) => resolve(!err));
    } catch (e) {
      console.error('[sever34] server start failed:', e && e.message);
      resolve(false);
    }
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#04070c',
    title: 'Северный лес — −34°',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });
  win.once('ready-to-show', () => { if (!win.isDestroyed()) win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (input.key === 'F12' && input.control && input.shift) { win.webContents.toggleDevTools(); e.preventDefault(); }
  });
  win.on('closed', () => { win = null; });
  win.loadURL(URL);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    const ok = await startServer();
    if (!ok && !fs.existsSync(path.join(GAME_DIR, 'minus-34.html'))) {
      console.error('[sever34] game files not found in ' + GAME_DIR);
    }
    createWindow();
  });
  app.on('window-all-closed', () => { app.quit(); });
  app.on('before-quit', () => { try { if (srv) srv.close(); } catch {} });
}
