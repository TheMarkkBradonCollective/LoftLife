# LoftLife for Windows

This is a thin Electron shell around the LoftLife website. It is **not** a
separate game: `main.cjs` loads `LOFTLIFE_URL`, so the Windows app uses the same
accounts, characters, outfits, inventory, MARKS, friends, worlds and multiplayer
rooms as the browser and Android. There is no separate player database.

## Run from source

```bash
cd desktop/windows
npm install
```

Point it at your LoftLife origin (the dev server is the default):

```powershell
$env:LOFTLIFE_URL = "https://app.your-loftlife-domain.example"
npm start
```

For local development against the repository:

```bash
# repository root
npm run dev:full
# another terminal
cd desktop/windows
npm install
npm start
```

## Build an installer

```powershell
$env:LOFTLIFE_URL = "https://app.your-loftlife-domain.example"
npm run dist
```

`release/LoftLife-Setup-<version>.exe` is an NSIS installer. The origin is baked
in at build time through the environment; set it before packaging. Code signing
uses electron-builder's standard `CSC_LINK` / `CSC_KEY_PASSWORD` variables.

## What the shell provides

- Window remembers size, position and maximized state in
  `%APPDATA%/LoftLife/window-state.json`.
- F11 toggles fullscreen; the in-game fullscreen button uses the same API.
- One persistent session partition, so updates do not sign the player out.
- `LoftLifeDesktop` bridge marks the runtime as `windows-exe`, which selects the
  desktop HUD and the installed-app app bar.
- Microphone, fullscreen and clipboard-write permissions are granted only to
  the configured LoftLife origin.
- External links open in the default browser; the app itself cannot navigate
  away from LoftLife.
- A failed load shows a retry screen; a renderer crash offers Reload/Quit.
- Updates: `electron-updater` checks for a published release when packaged and
  offers "Restart now / Later". A source checkout without `electron-updater`
  starts normally.

## Security notes

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- The preload exposes only `{ isNative, platform, version }`.
- Never add `webSecurity: false`, disable the permission handler, or load a
  non-HTTPS production origin.

## Verification status

The shell source is provided and documented, but it has **not** been compiled or
run on Windows in this workspace (the cloud environment is Linux with no
Windows toolchain). Run `npm start` and `npm run dist` on a Windows machine
before shipping.
