/**
 * LoftLife Windows shell.
 *
 * This is a shell, not a second game: it loads the same web application from
 * LOFTLIFE_URL, so accounts, characters, outfits, inventory, MARKS, friends,
 * worlds, presence and multiplayer rooms are the browser's. There is no
 * separate player database or game implementation here.
 *
 * Security defaults: context isolation on, sandboxed renderer, no Node
 * integration in the page, one persistent session partition (so sign-in
 * survives updates), microphone permission granted only to the configured
 * LoftLife origin, and external links handed to the system browser.
 */
'use strict';

const { app, BrowserWindow, dialog, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_URL = process.env.LOFTLIFE_URL || 'http://localhost:3000';
const APP_ORIGIN = (() => {
  try {
    return new URL(DEFAULT_URL).origin;
  } catch {
    return null;
  }
})();

const STATE_FILE = () => path.join(app.getPath('userData'), 'window-state.json');
const DEFAULT_BOUNDS = { width: 1440, height: 900, x: undefined, y: undefined, maximized: false };

let mainWindow = null;

function readState() {
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE(), 'utf8'));
    return { ...DEFAULT_BOUNDS, ...raw };
  } catch {
    return { ...DEFAULT_BOUNDS };
  }
}

function writeState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = mainWindow.getNormalBounds();
  try {
    fs.writeFileSync(
      STATE_FILE(),
      JSON.stringify({ ...bounds, maximized: mainWindow.isMaximized() }, null, 2)
    );
  } catch {
    // A read-only profile should not stop the app from closing.
  }
}

function boundsAreVisible(bounds) {
  // Keep a saved window on an attached display after a monitor is unplugged.
  const { screen } = require('electron');
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    return (
      bounds.x !== undefined &&
      bounds.y !== undefined &&
      bounds.x < area.x + area.width - 80 &&
      bounds.y < area.y + area.height - 80 &&
      bounds.x + bounds.width > area.x + 80 &&
      bounds.y + bounds.height > area.y + 80
    );
  });
}

function createWindow() {
  const saved = readState();
  const bounds = {
    width: Math.max(960, Number(saved.width) || DEFAULT_BOUNDS.width),
    height: Math.max(600, Number(saved.height) || DEFAULT_BOUNDS.height),
  };
  if (boundsAreVisible(saved)) {
    bounds.x = saved.x;
    bounds.y = saved.y;
  }

  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#111827',
    show: false,
    autoHideMenuBar: true,
    title: 'LoftLife',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      // Persistent partition: the session token and local settings survive
      // app updates exactly as they do in a browser profile.
      partition: 'persist:loftlife',
      backgroundThrottling: true,
    },
  });

  if (saved.maximized) mainWindow.maximize();
  mainWindow.once('ready-to-show', () => mainWindow.show());

  mainWindow.on('resize', writeState);
  mainWindow.on('move', writeState);
  mainWindow.on('close', writeState);

  // F11 is the Windows convention; the in-game bar also calls the same
  // Fullscreen API, so both routes agree.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  // External links leave the app; the game itself never navigates away.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!APP_ORIGIN || !url.startsWith(APP_ORIGIN)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (APP_ORIGIN && !url.startsWith(APP_ORIGIN)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // A failed load keeps a usable window with retry, not a blank white screen.
  mainWindow.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 is an intentional abort
    const page = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#111827;color:#e5e7eb;font:14px system-ui;display:grid;place-items:center;height:100vh"><div style="text-align:center;max-width:32rem;padding:2rem"><h1 style="color:#f9a8d4;font-size:20px">LoftLife could not start</h1><p>${description || 'The server did not respond.'}</p><p style="color:#94a3b8;font-size:12px">${url || ''}</p><button onclick="location.reload()" style="margin-top:1rem;background:#f9a8d4;color:#1f2937;border:0;border-radius:8px;padding:.6rem 1rem;font-weight:700;cursor:pointer">Retry</button><p style="color:#94a3b8;font-size:12px;margin-top:1.5rem">Multiplayer requires a connection. Your account and settings stay signed in.</p></div></body>`;
    mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    writeState();
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'error',
      title: 'LoftLife stopped responding',
      message: `The game renderer exited (${details.reason}).`,
      detail: 'Your account, character and saved settings are stored on the server. Reloading rejoins the same world.',
      buttons: ['Reload', 'Quit'],
      defaultId: 0,
      cancelId: 1,
    });
    if (choice === 0) mainWindow.reload();
    else app.quit();
  });

  void mainWindow.loadURL(DEFAULT_URL);
}

function hardenPermissions() {
  const loft = session.fromPartition('persist:loftlife');
  const allowed = new Set(['media', 'fullscreen', 'clipboard-sanitized-write']);
  loft.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requesting = (() => {
      try {
        return new URL(details.requestingUrl).origin;
      } catch {
        return null;
      }
    })();
    const trusted = !APP_ORIGIN || requesting === APP_ORIGIN;
    callback(trusted && allowed.has(permission));
  });
  loft.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    const trusted = !APP_ORIGIN || requestingOrigin === APP_ORIGIN;
    return trusted && allowed.has(permission);
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('world.loftlife.desktop');
    hardenPermissions();
    createWindow();

    // Updates are optional: a missing updater or an offline machine must not
    // ever prevent startup. Packages are published with electron-builder.
    try {
      const { autoUpdater } = require('electron-updater');
      autoUpdater.autoDownload = true;
      autoUpdater.on('update-downloaded', (info) => {
        if (!mainWindow) return;
        const restart = dialog.showMessageBoxSync(mainWindow, {
          type: 'info',
          title: 'LoftLife update ready',
          message: `LoftLife ${info.version} is ready to install.`,
          buttons: ['Restart now', 'Later'],
          defaultId: 0,
          cancelId: 1,
        });
        if (restart === 0) autoUpdater.quitAndInstall();
      });
      autoUpdater.checkForUpdatesAndNotify().catch(() => undefined);
    } catch {
      // electron-updater is not installed in a source-only checkout.
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}
