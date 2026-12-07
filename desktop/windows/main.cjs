/**
 * LoftLife Windows desktop shell.
 *
 * This is a thin, secure wrapper around the same LoftLife web deployment: the
 * account, character, inventory, world, chat, voice and multiplayer services
 * are the browser's — there is no second game implementation. The shell adds
 * a real window, persistent sessions, fullscreen, microphone permission for
 * the trusted origin, crash logging and a single settings file.
 *
 * Configure the origin with the LOFTLIFE_APP_URL environment variable or the
 * `appUrl` field in loftlife.json next to the executable (or this folder in
 * development).
 */
const { app, BrowserWindow, dialog, ipcMain, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const MIN_WIDTH = 960;
const MIN_HEIGHT = 600;
const DEFAULT_WIDTH = 1440;
const DEFAULT_HEIGHT = 900;
const PARTITION = 'persist:loftlife';

let mainWindow = null;
let logFile = null;
let crashDialogOpen = false;

function log(line) {
  const stamp = new Date().toISOString();
  const text = `[${stamp}] ${line}\n`;
  try {
    if (!logFile) {
      const dir = path.join(app.getPath('userData'), 'logs');
      fs.mkdirSync(dir, { recursive: true });
      logFile = path.join(dir, 'main.log');
    }
    fs.appendFileSync(logFile, text);
  } catch {
    /* logging must never take the app down */
  }
  if (!app.isPackaged) process.stdout.write(text);
}

function configPath() {
  const candidates = app.isPackaged
    ? [path.join(path.dirname(process.execPath), 'loftlife.json'), path.join(process.resourcesPath, 'loftlife.json')]
    : [path.join(__dirname, 'loftlife.json')];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? candidates[0];
}

function readAppUrl() {
  const fromEnv = String(process.env.LOFTLIFE_APP_URL || '').trim();
  if (/^https?:\/\//.test(fromEnv)) return fromEnv.replace(/\/+$/, '');
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    const url = String(raw.appUrl || '').trim();
    if (/^https?:\/\//.test(url)) return url.replace(/\/+$/, '');
  } catch {
    /* fall through to the setup page */
  }
  return null;
}

function windowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function readWindowState() {
  try {
    const raw = JSON.parse(fs.readFileSync(windowStatePath(), 'utf8'));
    if (
      Number.isFinite(raw.width) &&
      Number.isFinite(raw.height) &&
      Number.isFinite(raw.x) &&
      Number.isFinite(raw.y)
    ) {
      return {
        width: Math.max(MIN_WIDTH, raw.width),
        height: Math.max(MIN_HEIGHT, raw.height),
        x: raw.x,
        y: raw.y,
        maximized: raw.maximized === true,
      };
    }
  } catch {
    /* first launch */
  }
  return { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT, maximized: false };
}

function saveWindowState(window) {
  if (!window || window.isDestroyed() || window.isFullScreen()) return;
  const bounds = window.isMaximized() ? window.getNormalBounds() : window.getBounds();
  try {
    fs.writeFileSync(
      windowStatePath(),
      JSON.stringify({ ...bounds, maximized: window.isMaximized() }, null, 2)
    );
  } catch (error) {
    log(`window state save failed: ${error.message}`);
  }
}

function setupPage(reason) {
  const file = path.join(__dirname, 'setup.html');
  try {
    return `file://${file}?reason=${encodeURIComponent(reason)}&config=${encodeURIComponent(
      configPath()
    )}`;
  } catch {
    return file;
  }
}

function isTrustedOrigin(url, appUrl) {
  try {
    return new URL(url).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

function applyMediaPermissions(appUrl) {
  const ses = session.fromPartition(PARTITION);
  ses.setPermissionRequestHandler((contents, permission, callback) => {
    const origin = contents.getURL();
    // Voice chat needs the microphone; everything else stays denied unless the
    // page itself is the trusted LoftLife origin.
    if (!isTrustedOrigin(origin, appUrl)) {
      callback(false);
      return;
    }
    callback(permission === 'media' || permission === 'clipboard-sanitized-write');
  });
  ses.setPermissionCheckHandler((contents, permission) => {
    if (!contents || !isTrustedOrigin(contents.getURL(), appUrl)) return false;
    return permission === 'media';
  });
  return ses;
}

function reportCrash(kind, details) {
  log(`${kind}: ${details}`);
  if (!mainWindow || mainWindow.isDestroyed() || crashDialogOpen) return;
  crashDialogOpen = true;
  void dialog
    .showMessageBox(mainWindow, {
      type: 'error',
      title: 'LoftLife stopped responding',
      message: 'The game window hit a problem.',
      detail: `${details}\n\nDiagnostics are written to:\n${logFile ?? 'the app data logs folder'}`,
      buttons: ['Reload', 'Open logs folder', 'Quit'],
      defaultId: 0,
      cancelId: 2,
    })
    .then(({ response }) => {
      crashDialogOpen = false;
      if (response === 0) {
        mainWindow?.reload();
      } else if (response === 1) {
        if (logFile) shell.showItemInFolder(logFile);
        else void shell.openPath(path.join(app.getPath('userData'), 'logs'));
      } else {
        app.quit();
      }
    });
}

function createWindow() {
  const state = readWindowState();
  const appUrl = readAppUrl();
  if (!appUrl) log(`no appUrl configured; looked at ${configPath()}`);

  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    show: false,
    backgroundColor: '#111827',
    title: 'LoftLife',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      partition: PARTITION,
      backgroundThrottling: true,
      spellcheck: false,
    },
  });

  if (state.maximized) mainWindow.maximize();

  // One window, one game: navigation away from the deployed origin opens in the
  // player's browser instead of replacing the game.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !isTrustedOrigin(url, appUrl ?? '')) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (appUrl && !isTrustedOrigin(url, appUrl)) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());

  if (appUrl) {
    const ses = applyMediaPermissions(appUrl);
    log(`loading ${appUrl}`);
    void mainWindow.loadURL(appUrl, { userAgent: undefined }).catch((error) => {
      log(`load failed: ${error.message}`);
      void mainWindow?.loadURL(setupPage('unreachable'));
    });
    ses.setSpellCheckerEnabled?.(false);
  } else {
    void mainWindow.loadURL(setupPage('unconfigured'));
  }

  mainWindow.on('close', () => saveWindowState(mainWindow));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    reportCrash('renderer gone', `${details.reason} (exit code ${details.exitCode})`);
  });
  mainWindow.webContents.on('unresponsive', () => reportCrash('unresponsive', 'no frame for 30s'));
  mainWindow.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3: navigation aborted on purpose
    log(`did-fail-load ${code} ${description} ${url}`);
  });

  // F11 fullscreen and Ctrl+Shift+I on unpackaged builds only.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow?.setFullScreen(!mainWindow.isFullScreen());
    } else if (input.key.toLowerCase() === 'i' && input.control && input.shift && !app.isPackaged) {
      event.preventDefault();
      mainWindow?.webContents.toggleDevTools();
    }
  });
}

ipcMain.handle('loftlife:reload-config', () => {
  const appUrl = readAppUrl();
  if (!mainWindow) return { ok: false };
  if (!appUrl) return { ok: false, reason: 'unconfigured' };
  applyMediaPermissions(appUrl);
  void mainWindow.loadURL(appUrl);
  return { ok: true };
});

ipcMain.handle('loftlife:toggle-fullscreen', () => {
  if (!mainWindow) return false;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
  return mainWindow.isFullScreen();
});

ipcMain.handle('loftlife:open-logs', () => {
  if (logFile) shell.showItemInFolder(logFile);
  else void shell.openPath(path.join(app.getPath('userData'), 'logs'));
});

app.setAppUserModelId('world.loftlife.desktop');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    log(`LoftLife ${app.getVersion()} starting (${process.platform} ${process.arch})`);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
