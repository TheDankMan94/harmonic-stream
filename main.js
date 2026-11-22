'use strict';

const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  Notification,
  ipcMain,
  nativeImage,
  session,
  shell,
  dialog,
  screen,
  globalShortcut
} = require('electron');
const path = require('path');
const fs = require('fs');

app.setName('Harmonic Stream');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService');

const ICON_PATH = path.join(__dirname, 'assets', 'icon.png');
const DEFAULT_STATE = { width: 1280, height: 800, closeToTray: true };

let mainWindow = null;
let tray = null;
let isQuitting = false;
let saveTimer = null;
let windowState = Object.assign({}, DEFAULT_STATE);
let player = { playing: false, title: '' };
let mini = false;
let normalBounds = null;
let wasMaximized = false;
const startHidden = process.argv.includes('--start-hidden');

function stateFile() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  try {
    const raw = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    windowState = Object.assign({}, DEFAULT_STATE, raw);
  } catch (err) {
    windowState = Object.assign({}, DEFAULT_STATE);
  }
  if (typeof windowState.x === 'number' && typeof windowState.y === 'number') {
    const visible = screen.getAllDisplays().some((d) => {
      const b = d.workArea;
      return (
        windowState.x < b.x + b.width - 40 &&
        windowState.x + windowState.width > b.x + 40 &&
        windowState.y < b.y + b.height - 40 &&
        windowState.y + windowState.height > b.y + 20
      );
    });
    if (!visible) {
      delete windowState.x;
      delete windowState.y;
    }
  }
}

function writeWindowState() {
  try {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(windowState));
  } catch (err) {
    /* state persistence is best effort */
  }
}

function captureBounds() {
  if (!mainWindow || mainWindow.isDestroyed() || mini) return;
  windowState.maximized = mainWindow.isMaximized();
  if (!mainWindow.isMaximized() && !mainWindow.isMinimized() && !mainWindow.isFullScreen()) {
    const b = mainWindow.getBounds();
    windowState.x = b.x;
    windowState.y = b.y;
    windowState.width = b.width;
    windowState.height = b.height;
  }
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    captureBounds();
    writeWindowState();
  }, 400);
}

function send(channel, ...args) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

function showWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function toggleWindow() {
  if (!mainWindow) return;
  if (mainWindow.isVisible() && mainWindow.isFocused()) mainWindow.hide();
  else showWindow();
}

function configureSession() {
  const ses = session.defaultSession;

  ses.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = details.requestHeaders;
    if (/radio-browser\.info|lrclib\.net/i.test(details.url)) {
      headers['User-Agent'] = 'HarmonicStream/' + app.getVersion() + ' (desktop radio player)';
    }
    callback({ requestHeaders: headers });
  });

  ses.webRequest.onHeadersReceived((details, callback) => {
    const headers = Object.assign({}, details.responseHeaders);
    if (details.resourceType === 'media' || details.resourceType === 'xhr' || details.resourceType === 'other') {
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase().startsWith('access-control-allow-')) delete headers[key];
      }
      headers['Access-Control-Allow-Origin'] = ['*'];
      headers['Access-Control-Allow-Methods'] = ['GET, HEAD, OPTIONS'];
      headers['Access-Control-Allow-Headers'] = ['*'];
    }
    callback({ responseHeaders: headers });
  });

  ses.on('will-download', (_event, item) => {
    const dir = path.join(app.getPath('music'), 'Harmonic Stream');
    try { fs.mkdirSync(dir, { recursive: true }); } catch (err) { /* fall through to default location */ }
    const base = path.basename(item.getFilename()).replace(/[^\w.\- ]+/g, '_') || 'recording.mp3';
    const ext = path.extname(base);
    const stem = path.basename(base, ext);
    let target = path.join(dir, base);
    let counter = 1;
    while (fs.existsSync(target)) target = path.join(dir, stem + '-' + counter++ + ext);
    item.setSavePath(target);
    item.once('done', (_e, state) => {
      if (state === 'completed' && Notification.isSupported()) {
        const note = new Notification({ title: 'Recording saved', body: target, silent: true });
        note.on('click', () => shell.showItemInFolder(target));
        note.show();
      }
    });
  });

  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
}

function buildMenu() {
  const template = [
    {
      label: '&File',
      submenu: [
        { label: 'Add Custom Stream URL…', accelerator: 'CmdOrCtrl+N', click: () => { showWindow(); send('ui', 'add-stream'); } },
        { label: 'New Preset Folder…', accelerator: 'CmdOrCtrl+Shift+N', click: () => { showWindow(); send('ui', 'new-preset'); } },
        { type: 'separator' },
        {
          label: 'Close Window to Tray',
          type: 'checkbox',
          checked: windowState.closeToTray !== false,
          click: (item) => { windowState.closeToTray = item.checked; writeWindowState(); }
        },
        { type: 'separator' },
        { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => { showWindow(); send('ui', 'settings'); } },
        { type: 'separator' },
        { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => { isQuitting = true; app.quit(); } }
      ]
    },
    {
      label: '&Playback',
      submenu: [
        { label: 'Play / Pause', accelerator: 'Space', registerAccelerator: false, click: () => send('transport', 'toggle') },
        { label: 'Stop', accelerator: 'CmdOrCtrl+.', click: () => send('transport', 'stop') },
        { label: 'Previous Station', accelerator: 'CmdOrCtrl+Left', click: () => send('transport', 'prev') },
        { label: 'Next Station', accelerator: 'CmdOrCtrl+Right', click: () => send('transport', 'next') },
        { type: 'separator' },
        { label: 'Shuffle', click: () => send('transport', 'shuffle') },
        { label: 'Repeat', click: () => send('transport', 'repeat') },
        { label: 'Mute', accelerator: 'CmdOrCtrl+M', click: () => send('transport', 'mute') }
      ]
    },
    {
      label: '&View',
      submenu: [
        { label: 'Search Stations', accelerator: 'CmdOrCtrl+F', click: () => send('ui', 'focus-search') },
        { label: 'Toggle Left Sidebar', accelerator: 'CmdOrCtrl+B', click: () => send('ui', 'toggle-sidebar') },
        { label: 'Mini Player', accelerator: 'CmdOrCtrl+Shift+M', click: () => send('ui', 'mini') },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' }
      ]
    },
    {
      label: '&Help',
      submenu: [
        {
          label: 'About Harmonic Stream',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About Harmonic Stream',
              message: 'Harmonic Stream ' + app.getVersion(),
              detail: 'A desktop jukebox for live PA / NY / NJ / DE radio.\nStation directory powered by the Radio Browser community database.',
              icon: nativeImage.createFromPath(ICON_PATH)
            });
          }
        },
        { label: 'Radio Browser Directory', click: () => shell.openExternal('https://www.radio-browser.info') }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function buildTray() {
  let image = nativeImage.createFromPath(ICON_PATH);
  if (!image.isEmpty()) image = image.resize({ width: 22, height: 22 });
  tray = new Tray(image);
  tray.setToolTip('Harmonic Stream');
  tray.on('click', toggleWindow);
  refreshTray();
}

function refreshTray() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: player.title ? 'Now Playing: ' + player.title : 'Harmonic Stream', enabled: false },
    { type: 'separator' },
    { label: player.playing ? 'Pause' : 'Play', click: () => send('transport', 'toggle') },
    { label: 'Next Station', click: () => send('transport', 'next') },
    { type: 'separator' },
    { label: 'Show / Hide Window', click: toggleWindow },
    { label: 'Quit', click: () => { isQuitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(player.playing && player.title ? 'Harmonic Stream — ' + player.title : 'Harmonic Stream');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: windowState.width,
    height: windowState.height,
    x: windowState.x,
    y: windowState.y,
    minWidth: 980,
    minHeight: 560,
    title: 'Harmonic Stream',
    icon: ICON_PATH,
    backgroundColor: '#F3F5F8',
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: false,
      allowRunningInsecureContent: true,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false
    }
  });

  if (windowState.maximized) mainWindow.maximize();

  mainWindow.once('ready-to-show', () => { if (!(startHidden && tray)) mainWindow.show(); });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.on('resize', scheduleSave);
  mainWindow.on('move', scheduleSave);
  mainWindow.on('maximize', scheduleSave);
  mainWindow.on('unmaximize', scheduleSave);

  mainWindow.on('close', (event) => {
    captureBounds();
    writeWindowState();
    if (!isQuitting && tray && windowState.closeToTray !== false) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => { mainWindow = null; });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });
}

ipcMain.on('station-tuned', (_event, info) => {
  if (!info || typeof info.title !== 'string') return;
  if (Notification.isSupported()) {
    const note = new Notification({
      title: info.title.slice(0, 120),
      body: String(info.body || '').slice(0, 240),
      icon: nativeImage.createFromPath(ICON_PATH),
      silent: true
    });
    note.on('click', showWindow);
    note.show();
  }
});

ipcMain.on('player-state', (_event, state) => {
  if (!state) return;
  player = { playing: !!state.playing, title: String(state.title || '').slice(0, 120) };
  refreshTray();
});

ipcMain.on('open-external', (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) shell.openExternal(url);
});

const HOTKEYS = {
  'CommandOrControl+Alt+P': 'toggle',
  'CommandOrControl+Alt+N': 'next',
  'CommandOrControl+Alt+B': 'prev',
  'CommandOrControl+Alt+]': 'volup',
  'CommandOrControl+Alt+[': 'voldown'
};

function registerHotkeys(on) {
  let failed = 0;
  for (const [accelerator, command] of Object.entries(HOTKEYS)) {
    try {
      if (on) {
        if (!globalShortcut.isRegistered(accelerator) && !globalShortcut.register(accelerator, () => send('transport', command))) failed += 1;
      } else {
        globalShortcut.unregister(accelerator);
      }
    } catch (err) {
      failed += 1;
    }
  }
  return { ok: failed === 0, failed };
}

function autostartFile() {
  return path.join(app.getPath('home'), '.config', 'autostart', 'harmonic-stream.desktop');
}

function getAutostart() {
  if (process.platform === 'linux') return fs.existsSync(autostartFile());
  return app.getLoginItemSettings().openAtLogin;
}

function setAutostart(on) {
  if (!app.isPackaged) return { ok: false, reason: 'Start on login only works in the installed app, not in npm start.' };
  try {
    if (process.platform === 'linux') {
      const file = autostartFile();
      if (on) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, [
          '[Desktop Entry]', 'Type=Application', 'Name=Harmonic Stream', 'Comment=Live radio jukebox',
          'Exec="' + process.execPath + '" --start-hidden', 'Icon=harmonic-stream', 'Terminal=false',
          'X-GNOME-Autostart-enabled=true', ''
        ].join('\n'));
      } else if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    } else {
      app.setLoginItemSettings({ openAtLogin: on, args: ['--start-hidden'] });
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}

ipcMain.handle('prefs:get', () => ({
  closeToTray: windowState.closeToTray !== false,
  autostart: getAutostart(),
  packaged: app.isPackaged,
  version: app.getVersion()
}));

ipcMain.handle('prefs:set', (_event, key, value) => {
  if (key === 'closeToTray') {
    windowState.closeToTray = !!value;
    writeWindowState();
    buildMenu();
    return { ok: true };
  }
  if (key === 'autostart') return setAutostart(!!value);
  if (key === 'hotkeys') return registerHotkeys(!!value);
  return { ok: false, reason: 'Unknown setting' };
});

ipcMain.on('set-mini', (_event, on) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (on && !mini) {
    captureBounds();
    normalBounds = mainWindow.getBounds();
    wasMaximized = mainWindow.isMaximized();
    if (wasMaximized) mainWindow.unmaximize();
    mini = true;
    mainWindow.setMinimumSize(440, 120);
    mainWindow.setSize(580, 150);
    mainWindow.setAlwaysOnTop(true);
    mainWindow.setMenuBarVisibility(false);
  } else if (!on && mini) {
    mini = false;
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setMenuBarVisibility(true);
    mainWindow.setMinimumSize(980, 560);
    if (normalBounds) mainWindow.setBounds(normalBounds);
    if (wasMaximized) mainWindow.maximize();
  }
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', showWindow);

  app.whenReady().then(() => {
    loadWindowState();
    configureSession();
    buildMenu();
    createWindow();
    buildTray();

    globalShortcut.register('MediaPlayPause', () => send('transport', 'toggle'));
    globalShortcut.register('MediaNextTrack', () => send('transport', 'next'));
    globalShortcut.register('MediaPreviousTrack', () => send('transport', 'prev'));
    globalShortcut.register('MediaStop', () => send('transport', 'stop'));

    app.on('activate', () => {
      if (!mainWindow) createWindow();
      else showWindow();
    });
  });

  app.on('before-quit', () => { isQuitting = true; });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
