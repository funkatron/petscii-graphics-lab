// PETSCII Graphics Lab desktop shell (Electron main process). It shows the staged editor
// (scripts/stage-app.mjs, channel "desktop") in one window and changes nothing in the editor.
// See docs/app-builds.md and the packaging plan, Phase 2.
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {app, BrowserWindow, Menu, net, protocol, screen, session, shell} = require('electron');
const {readState, writeState, MIN_WINDOW} = require('./desktop-state.cjs');

// The editor's autosave and settings live in localStorage, which belongs to this origin.
// Never change the scheme or host after release: every saved drawing and setting would vanish.
const SCHEME = 'pgl';
const APP_ORIGIN = SCHEME + '://app/';
const ENTRY_URL = APP_ORIGIN + 'index.html';
const WINDOW_BACKGROUND = '#d3c9b5';
// Set by the smoke tests: save downloads here without a dialog.
const TEST_SAVE_DIR = process.env.PGL_TEST_SAVE_DIR;

// 1. One copy only. Two copies would overwrite each other's autosave.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  start();
}

function start() {
  // 2. Register the address before the app is ready.
  protocol.registerSchemesAsPrivileged([{scheme: SCHEME, privileges: {standard: true, secure: true, supportFetchAPI: true}}]);

  // 3. Find the staged files.
  const APP_ROOT = app.isPackaged ? path.join(process.resourcesPath, 'app-web') : path.join(__dirname, 'app-web');
  const stateFile = () => path.join(app.getPath('userData'), 'desktop-state.json');
  let state;
  let win = null;

  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    state = readState(stateFile(), {lastSaveDir: app.getPath('downloads')});

    // 4. Serve the staged files, and nothing outside them.
    protocol.handle(SCHEME, async request => {
      const file = path.normalize(path.join(APP_ROOT, decodeURIComponent(new URL(request.url).pathname)));
      if (!file.startsWith(APP_ROOT + path.sep)) return new Response(null, {status: 404});
      try {
        return await net.fetch(pathToFileURL(file).toString());
      } catch {
        return new Response(null, {status: 404});
      }
    });

    // 8. Permissions: the editor only ever asks to write to the clipboard.
    session.defaultSession.setPermissionRequestHandler((contents, permission, done) => done(permission === 'clipboard-sanitized-write'));

    // 9. Saving: the editor clicks a download link; the person chooses where it goes.
    session.defaultSession.on('will-download', (event, item) => {
      if (TEST_SAVE_DIR) item.setSavePath(path.join(TEST_SAVE_DIR, item.getFilename()));
      else item.setSaveDialogOptions({defaultPath: path.join(state.lastSaveDir, item.getFilename())});
      item.once('done', (doneEvent, result) => {
        if (result !== 'completed') return;
        state.lastSaveDir = path.dirname(item.getSavePath());
        writeState(stateFile(), state);
      });
    });

    setMenu();
    win = openWindow(state);
    win.on('close', () => {
      state.maximized = win.isMaximized();
      state.windowBounds = win.getNormalBounds();
      writeState(stateFile(), state);
    });
    win.on('closed', () => {
      win = null;
    });
  });

  // 10. Quit when the window closes, on every system.
  app.on('window-all-closed', () => app.quit());
}

/** Saved bounds, with the position dropped if it is no longer on any screen. */
function visibleBounds(bounds) {
  if (bounds.x === undefined) return bounds;
  const onScreen = screen.getAllDisplays().some(({workArea: area}) =>
    bounds.x < area.x + area.width && bounds.x + bounds.width > area.x && bounds.y < area.y + area.height && bounds.y + bounds.height > area.y);
  return onScreen ? bounds : {width: bounds.width, height: bounds.height};
}

// 5. Open the window. No preload script: the editor needs nothing from Node.
function openWindow(state) {
  const win = new BrowserWindow({
    ...visibleBounds(state.windowBounds),
    minWidth: MIN_WINDOW.width,
    minHeight: MIN_WINDOW.height,
    show: false,
    backgroundColor: WINDOW_BACKGROUND,
    webPreferences: {contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false},
  });
  // 7. Stay inside: web links open in the person's browser; nothing navigates the window away.
  win.webContents.setWindowOpenHandler(({url}) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return {action: 'deny'};
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_ORIGIN)) event.preventDefault();
  });
  win.once('ready-to-show', () => {
    if (state.maximized) win.maximize();
    win.show();
  });
  win.loadURL(ENTRY_URL);
  return win;
}

// 6. Menu. No Undo or Redo item: a menu item would take Ctrl+Z or Command+Z before the editor sees it.
function setMenu() {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {role: 'appMenu'},
    {label: 'Edit', submenu: [{role: 'cut'}, {role: 'copy'}, {role: 'paste'}, {role: 'selectAll'}]},
    {role: 'windowMenu'},
  ]));
}
