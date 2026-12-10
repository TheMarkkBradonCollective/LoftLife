# Windows desktop app (Electron shell)

`desktop/windows` is the **FRIENDR Windows application**: a thin, secure
Electron shell that loads the same deployed FRIENDR web app. It is not a
second game. Accounts, characters, outfits, inventory, MARKS/CUBITS, friends,
messages, worlds, presence, chat, voice and multiplayer are all served by the
same backend as the browser.

## Why a shell and not a second client

The request is one unified game on every platform. Re-implementing the world in
a native engine would immediately fork the rules and the data. Instead the
shell supplies the only things a browser cannot:

- a real Windows window that remembers its size and position,
- a persistent session (`persist:loftlife` partition) that survives updates,
- microphone permission scoped to the trusted FRIENDR origin,
- F11 fullscreen and a native single-instance lock,
- crash/unresponsive logging with a recovery dialog,
- external links opening in the default browser instead of the game window.

The config filename `loftlife.json`, the `world.loftlife.desktop` appId and the `window.LoftLifeDesktop`
bridge name are kept on purpose: installed copies find their config by that name and Windows treats a
changed appId as a different application, so renaming them would break updates and existing installs.

The page sees a tiny bridge (`window.LoftLifeDesktop`) and the existing
`shared/device-platform.mjs` detector classifies it as `windows-exe` with the
desktop keyboard/mouse HUD. No web code branches on Electron.

## Configure the origin

The shell needs to know where FRIENDR is deployed. Either:

1. Edit `loftlife.json` next to the executable (or in `desktop/windows` during
   development):

   ```json
   {"appUrl": "https://your-loftlife-deployment.example"}
   ```

2. Or set `LOFTLIFE_APP_URL` before launching.

With neither set, the app shows a setup page with the exact config path rather
than a blank window. The same origin is used for the microphone permission,
navigation guard and external-link handling.

## Develop

```bash
npm --prefix desktop/windows install
LOFTLIFE_APP_URL="http://127.0.0.1:3000" npm run windows:start
```

`LOFTLIFE_APP_URL` pointing at the Vite dev server works exactly like the
browser: create an account, enter the city, walk, open the menu, use voice.

## Build an installer

```bash
npm --prefix desktop/windows install
LOFTLIFE_APP_URL="https://your-loftlife-deployment.example" npm run windows:build
```

Output: `desktop/windows/dist/FRIENDR-<version>-<arch>.exe` (NSIS, per-user
install, choice of directory, desktop and Start-menu shortcuts). Code signing is
not configured: add a certificate through `electron-builder`'s `win.certificateFile`
or `CSC_LINK`/`CSC_KEY_PASSWORD` before distributing, otherwise Windows
SmartScreen will warn.

## Updates

The service worker already updates the web app in place; the shell therefore
picks up new client code on reload without a new installer. The shell itself is
versioned (`package.json` + `app.getVersion()`); publish a new installer for
shell or Electron changes. Full auto-update needs a published update feed and a
signing identity — neither exists in this environment, so it is deliberately not
wired to a fake endpoint.

## Error reporting

Renderer crashes, hangs and failed loads are appended to
`%APPDATA%/FRIENDR/logs/main.log` and surfaced in a dialog with **Reload**,
**Open logs folder** and **Quit**. Settings → Graphics → Display & app exposes
the same log folder through `LoftLifeDesktop.openLogs()` when the UI chooses to
surface it.

## Not verified here

The Windows shell was written and syntax-checked in this Linux workspace. No
Windows machine, Electron download, display server or code-signing certificate
was available, so start-up, rendering, audio, fullscreen, installer output and
the signed build remain to be exercised on Windows hardware. See
[`docs/PLATFORM-COMPATIBILITY.md`](../../docs/PLATFORM-COMPATIBILITY.md#testing-matrix).
