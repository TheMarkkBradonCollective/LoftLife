# Platform compatibility, responsive design & performance

LoftLife is **one multiplayer game** on every supported platform: one web client
(React + Three.js), one authoritative Node/realtime backend, one Cloudflare
Worker path, and one account/settings store. Mobile, tablet, the browser, the
installable PWA and the Windows shell are runtime presentations of the same
build — never separate instances or databases.

This module owns platform detection, the Windows shell, the installable PWA,
the graphics-capability profile, responsive shell rules and the evidence that
the shared game actually behaves the same across platforms.

Related modules: [HUD redesign](HUD-REDESIGN.md), [Player HUD](PLAYER-HUD.md),
[Device & input matrix](DEVICE-COMPATIBILITY.md), [Multiplayer validation](MULTIPLAYER-VALIDATION.md),
[Interactions](INTERACTIONS.md), [Creator Asset Library](CREATOR-ASSET-LIBRARY.md),
[Building](BUILDING-MULTIFLOOR.md), [Characters](CHARACTERS-NPCS-VEHICLES.md),
[City maps](CITY-MASTERPLAN.md) and [administration](ADMINISTRATION.md).

Implementation: [`shared/device-platform.mjs`](../shared/device-platform.mjs),
[`shared/hud-presentation.mjs`](../shared/hud-presentation.mjs),
[`shared/graphics-profile.mjs`](../shared/graphics-profile.mjs),
[`src/game/platform.ts`](../src/game/platform.ts), [`src/pwa.ts`](../src/pwa.ts),
[`src/App.tsx`](../src/App.tsx), [`src/components/RoomViewport.tsx`](../src/components/RoomViewport.tsx),
[`src/platform/SettingsPage.tsx`](../src/platform/SettingsPage.tsx) and
[`desktop/windows`](../desktop/windows/README.md).

---

## 1. Supported platforms

| Platform | Detected as | Client | Controls |
| --- | --- | --- | --- |
| Desktop browser (Chrome, Edge, Firefox, Safari) | `desktop-web` | Web app | Keyboard + mouse, pointer lock, click-to-interact |
| Installed browser app / PWA (desktop) | `desktop-app` | Web app, standalone | Keyboard + mouse, app bar |
| Windows application | `windows-exe` | Electron shell loading the same deployment | Keyboard + mouse, F11 fullscreen |
| Android mobile browser (Chrome, Samsung Internet, Firefox) | `android-web` | Web app | Touch HUD, safe-area layout |
| Android installed PWA / WebAPK | `android-web` + `display-mode: standalone` | Web app | Touch HUD, install/update flow |
| Android tablet | `android-web`, `deviceClass: tablet` | Web app | Touch HUD, both orientations |
| iPad / iOS browser | `ios-web` | Web app | Touch HUD, safe-area layout |
| Hybrid touch laptop (Surface etc.) | `desktop-web` / `windows-exe`, `isHybrid: true` | Web app | Desktop HUD until the screen is touched |
| TVs, consoles, unknown runtimes | `unsupported` | Dashboard only | Account, chat and loft management |

Gameplay is allowed on every listed platform except TV/console browsers, which
have no usable game HUD. World access itself stays a backend decision
(`canEnter`, access mode, collaborators). Detection uses runtime identity and
input capabilities — never window width — so a narrow desktop window stays
keyboard/mouse and a tablet in landscape stays a touch device.

### Browser requirements

- WebGL 2 (WebGL 1 fallback is detected as software/low where the renderer
  cannot hold it).
- ES2022 modules, `ResizeObserver`, `requestAnimationFrame`.
- WebSocket for realtime, `getUserMedia` + WebRTC for proximity voice.
- Service worker for installation (not required to play).
- A secure context (`https://` or `localhost`) for microphone access, service
  worker installation and PWA install prompts.

## 2. Architecture: one game, many presentations

```
                         ┌────────────────────────────┐
 Desktop browser ────────┤                            │
 Windows shell (Electron)┤  same React/Three.js build  ├──► /api + /ws (Node) ──► SQLite
 Android browser / PWA ──┤  same accounts, settings    │        or Cloudflare Worker + Durable Object
 Tablet browser ─────────┤  same catalog and worlds    │
                         └────────────────────────────┘
```

- Accounts, sessions, characters, outfits, inventory, MARKS/CUBITS, friends,
  messages, building access, owned worlds, presence and progress live only on
  the backend. No client keeps a competing copy.
- The Windows shell is a wrapper (`desktop/windows`), not a port. It adds a
  native window, persisted window state, microphone permission for the trusted
  origin, crash logging and fullscreen. It injects `window.LoftLifeDesktop` so
  the existing detector classifies it as `windows-exe`.
- The client only chooses **presentation** (HUD layout, renderer budget) from the
  runtime. It never chooses a different ruleset.
- The HUD uses one system for all six presentations; see
  [HUD-REDESIGN](HUD-REDESIGN.md) and [DEVICE-COMPATIBILITY](DEVICE-COMPATIBILITY.md#3-hud-rules).

## 3. Desktop experience

- Keyboard/mouse only: WASD, pointer-lock look, sprint, jump, emotes, `Z` zoom,
  `F` isometric follow, `E` interact, existing shortcuts preserved
  ([keybindings](../shared/keybindings.mjs), [desktop shortcuts](../shared/desktop-shortcuts.mjs)).
- No joystick or mobile look strip is mounted on desktop.
- Click-to-interact uses the universal interaction registry with the `E` hint
  shown in the contextual action.
- The game menu, map, shops, inventory, wallet, social sheet and settings all
  keep desktop keyboard reach and recorded shortcuts.
- A hybrid laptop switches to the touch HUD while touch is the last input and
  returns to keyboard/mouse on the next mouse move or key press without moving
  the camera or avatar.

## 4. Windows application

See [`desktop/windows/README.md`](../desktop/windows/README.md).

- Same deployment origin, same auth, same multiplayer, same account settings.
- Persistent `persist:loftlife` session partition across updates.
- Window size/position persisted to `%APPDATA%/LoftLife/window-state.json`.
- F11 fullscreen; single-instance lock; external links open in the browser.
- Microphone/media permission is granted only for the configured LoftLife
  origin; everything else is denied.
- Renderer crash, hang and failed load are logged to
  `%APPDATA%/LoftLife/logs/main.log` with a Reload / Open logs / Quit dialog.
- Configure the origin with `LOFTLIFE_APP_URL` or `loftlife.json` next to the
  executable. Without it the app shows a setup page instead of a blank window.
- Installer: `electron-builder` NSIS, x64 + arm64, per-user install with a
  directory choice. **Code signing is not configured**, so SmartScreen will warn
  until a certificate is added.

## 5. Android and mobile controls

Android is a first-class runtime:

- Touch HUD with one movement joystick, drag-to-orbit camera, camera popover,
  contextual action, sprint/jump/emote, voice and chat, all reachable with one
  tap and no permanent second toolbar row. Touch players switch between Play
  view and isometric from the camera sheet or the world menu, the same choice
  desktop players get from the camera sheet; picking one stores it as the mobile
  camera preference so the choice survives rotation.
- Controls respect `safe-area-inset-*` (notches, gesture bars, Android system
  bars) and the Settings → Mobile size/handedness preferences.
- Camera drag is a world drag; the canvas uses `touch-action: none` so the
  browser cannot hijack the gesture for scroll/zoom.
- Joystick and action cluster unmount while chat/social/menu is open, so typing
  never moves the avatar.
- Android tab suspension is handled by the realtime client's reconnect path and
  by the PWA's `visibilitychange` update check; returning to the tab restores
  presence, camera and location instead of reloading the world.
- No control overlaps: the layouts are computed zones (see DEVICE-COMPATIBILITY
  §3), not absolutely-positioned guesses.

## 6. Portrait and landscape

| Orientation | Composition |
| --- | --- |
| Mobile portrait | Isometric camera, joystick lower-left, action stack lower-right, compact top pill, safe areas |
| Mobile landscape | Play View, joystick walks, 2×2 action grid, controls clear of gesture edges |
| Tablet portrait | Labeled actions, social rail above the joystick, wider spacing |
| Tablet landscape | Same zones, wider spacing, wider gameplay view |
| Desktop | Keyboard/mouse HUD, floating status pill, no touch layer |

Orientation changes resize the same world: camera, avatar state, seat, floor,
open menu and multiplayer connection are preserved. The shell wrappers now fill
the **dynamic** viewport (`100dvh`, via the root) instead of `100vh`, so an
Android URL bar can no longer hide the bottom controls; `100vw` horizontal
overflow is gone as well.

## 7. Responsive interfaces

Audited: landing/auth (`AuthGate`, `PlatformLayout`), character creator
(`AvatarModal`), building and room interfaces (`BuildPanel`, `CreatorStudio`,
`WorldStudio`), Creator Asset Library, HUD, maps (`CityMapModal`,
`BuildingDirectoryModal`), inventory/shops (`ShopModal`), wallet (`BankModal`),
friends/messages (`SocialPanel`), profiles (`PlayerCard`), administration
(`AdminDashboard`) and settings (`SettingsPage`, `GameMenu`).

Found and fixed in this pass:

- Full-shell wrappers used `h-screen w-screen` inside a dynamic root, which
  could crop the bottom HUD under mobile browser chrome and add horizontal
  overflow on desktop scrollbars. They now fill the parent (`h-full w-full`),
  and the error screen uses `100dvh`.
- The viewport meta disabled zoom (`maximum-scale=1, user-scalable=no`), which
  blocks accessible magnification. Removed; the 3D canvas still blocks page
  gestures with `touch-action: none`, so gameplay is unaffected.
- Body-wide `select-none` prevented copying any text (invite codes, errors,
  settings). Removed; the game canvas and HUD controls do not rely on it.
- Settings → Graphics was a three-button stub. It is now a complete, wrapping,
  device-aware panel (below) that never offers an option the device cannot
  support.

Existing safeguards kept: menus use `dvh`-based heights with `max-h` and
scroll, sheets are capped (`max-w`, `sm:` breakpoints), long lists scroll
inside their own container, and primary actions stay reachable at 360 px width.

## 8. Graphics settings

`shared/graphics-profile.mjs` is the single pure rules module for both the UI
and the renderer.

| Setting | Values | What it actually changes |
| --- | --- | --- |
| Overall quality | `auto`, `low`, `medium`, `high` | Render tier: MSAA, bloom/SSAO, default resolution, shadow map size |
| Resolution | `auto`, `0.5×`–`2×` | Caps `devicePixelRatio` (low 1×, medium 1.5×, high 2×) |
| Shadows | `auto`, `off`, `on` | Shadow pass; 512/1024/2048 px map by tier |
| Lighting quality | `auto`, `simple`, `full` | `simple` = key + hemisphere only; `full` adds the fill light and ambient occlusion |
| Texture filtering | `auto`, `low`, `high` | Anisotropic filtering 1× vs up to 8× on the shared catalog textures |
| Render distance | `auto`, `near`, `standard`, `far` | Fog band (24–52 / 32–72 / 40–98 m) and camera far plane (600/900/1400) |
| Effects | `auto`, `off`, `on` | Bloom + SSAO chain vs direct ACES render path |
| Frame rate | `auto`, `30`, `60`, `120` | rAF frame gate that skips ticks without consuming clock delta |

Defaults are automatic and device-aware:

- software WebGL → **low** (and a runtime guard drops any saved profile if the
  context turns out to be software),
- phone, tablet or `lowPowerGraphics` → **low** (keeps bloom from washing the
  outdoor city out and protects frame rate),
- desktop with ≤ 2 cores or ≤ 2 GB device memory → **medium**,
- otherwise → **high**.

Explicit `low` is never raised. An explicit `high` on a phone is recorded
honestly but clamped to the device ceiling; the panel shows the ceiling and the
resolved profile (`Full quality` / `Reduced mode`). The settings screen lists
only tiers the device supports and hides effects where the tier cannot run them.

Model, clothing, animation and gameplay visibility are identical on every tier:
the profile changes rendering cost, never content.

## 9. Performance

Implemented / preserved:

- **Renderer budget** from the profile at context creation: antialias, pixel
  ratio, shadow enable + map size, post chain, anisotropy, fog far plane and
  camera far plane.
- **Frame cap** with delta-preserving frame skips for 30/60/120 fps preference.
- **Device pixel ratio clamp** — a 3× phone screen never renders at 3×.
- **Capture vs play separation** — screenshot tooling can force a tier; live
  play always uses the ceiling.
- **Distance discipline**: fog and far plane move together, and the city already
  uses tiered crowd rendering (animated rigs near, static imported pedestrians
  in the middle distance), parked cars/traffic culling and interior-only
  lighting.
- **Contact shadows and mirrors** use their own budgets (MSAA off on mobile,
  mirror budget by tier, window portals skipped at low tier).
- **Background throttling** is left to the browser/Electron; the game loop uses
  `clock.getDelta()` so a suspended tab does not teleport the avatar.

No change in this module reduces asset quality (models/textures stay the same
files); it reduces how much is drawn and at what resolution.

## 10. Asset loading strategy

- Three.js and the viewport are **lazy-loaded** — the sign-in wall ships no
  Three.js (`App.tsx` `lazy(() => import('./components/RoomViewport'))`).
- 1,676 imported GLBs load through one cached `GLTFLoader`; previews are lazy
  and thumbnails come from generated PNGs rather than live renders.
- `public/models` and `public/catalog-previews` are excluded from the production
  `dist/` when `VITE_ASSET_BASE_URL` points at R2/CDN, so a player downloads
  only the previews and models their current panel asks for.
- The service worker deliberately **does not cache** `/models/` or
  `/catalog-previews/`; the browser HTTP cache and the CDN do that job, and the
  worker never serves a stale world asset.
- Only the current location's city/hotel builders run; leaving a location
  disposes its groups (renderer, postFX, portals, mirrors, media stage and
  geometry are disposed in the viewport cleanup).

## 11. Audio and voice

- Proximity voice is opt-in WebRTC mesh, restricted to the audible whisper /
  talk / shout bands, with server-relayed SDP/ICE. It is signalled only inside
  the same scene (floor and suite included).
- Push-to-talk, toggle-to-talk, voice activation, open mic and push-to-mute are
  separate from voice range; range cycles Off → Whisper → Talk → Shout.
- Settings → Audio & voice reports real permission state, input device and a
  live mic test. The voice chip shows an active state only when the local
  stream and peer connections exist; a denied/blocked microphone is shown as
  unavailable, never as "live".
- Game audio is muted independently (`settings.audio.muted` → `sfx`); voice has
  its own mute. Media playback keeps a per-player volume and a per-client
  unmute flag.
- Platform limitations: microphone requires a secure context and a user
  gesture in most browsers; iOS Safari requires a gesture per session; Android
  Chrome may suspend audio when the tab is backgrounded and the realtime client
  reconnects on resume. The Windows shell grants media permission only for the
  trusted origin.
- Autoplay is never assumed: music/media expose an explicit unmute, and the
  WebAudio context resumes on the first input.

## 12. Installation and PWA

- Manifest: single identity (`id: "/"`, `start_url: "/"`, `scope: "/"`),
  `standalone` with a `fullscreen` override, LoftLife theme/background, 192 and
  512 PNG + SVG icons and a maskable 512 icon for Android.
- `src/pwa.ts` captures `beforeinstallprompt` and exposes **Install LoftLife**
  in Settings → Graphics → Display & app; `appinstalled` and standalone display
  are reflected honestly. iOS has no prompt event — the UI tells the player to
  use the browser's Install / Add to Home Screen action instead.
- Updates: the service worker no longer `skipWaiting()`s on install. A new
  worker waits, the app shows **Reload to update**, and `applyUpdate()` sends
  `SKIP_WAITING` and reloads on `controllerchange` (with a timeout fallback for
  WebViews). This avoids mixing an old page with a new worker.
- The worker is network-first for navigation and cache-first for hashed assets.
  It never caches `/api`, `/ws`, models or previews, and the offline shell does
  **not** imply offline gameplay: the app reports "Offline — multiplayer needs
  a connection" and the realtime client keeps reconnecting.
- Installation requires HTTPS (or localhost). The browser and installed app
  share one origin, one service-worker scope and one identity — there is no
  second manifest or conflicting app id.

## 13. Accessibility

- Zoom is enabled (viewport meta), and the interface scales with the large-text
  setting (`html.loftlife-large-text`).
- High-contrast and reduced-motion settings class the root and are respected by
  HUD transitions and effects.
- Icon buttons carry accessible labels, `role="switch"`/`aria-checked` are used
  for toggles, and touch targets are ≥ 44 px.
- Hover is never the only path to an action: contextual actions are clickable
  and labelled, with the keyboard hint shown.
- Every interactive element is reachable by keyboard on desktop; menus are
  buttons, not hover cards.

## 14. Testing matrix

### Automated (this workspace)

| Check | Command | Result |
| --- | --- | --- |
| TypeScript / JSX typecheck | `npx tsc --noEmit` | **Pass**, 0 errors |
| Full integration/acceptance suite | `npm test` | **Pass**, 472 tests / 0 fail (includes 13 new platform tests) |
| Production build | `npm run build` | **Pass** (pre-existing chunk-size warning only) |
| Windows shell syntax | `node --check desktop/windows/main.cjs` + `preload.cjs` | **Pass** |
| API + realtime | `node server/index.mjs`, `GET /api/health` | **200**, city instance reported |
| Dev client | Vite on `:3002` with the preview Host header, `GET /` | **200**, index served |
| Preview | `cloud_show_dev_server` | Shown in the browser panel |

The new automated coverage (13 tests in
[`server/test/platform-compatibility.test.mjs`](../server/test/platform-compatibility.test.mjs)):

- automatic quality from device class, software GL, cores and memory,
- explicit quality never raised / never above ceiling,
- resolution capping and device-pixel-ratio clamping,
- shadows, effects, lighting and filtering support levels,
- render distance and frame-rate resolution,
- software-GL degradation and idempotence,
- the settings screen only offering supported tiers,
- account settings round-trip for every new graphics option, junk rejection and
  legacy `{quality}` migration,
- the same runtime identity on Windows / Android tablet / Android PWA / TV,
- all six HUD presentations from orientation and device class,
- manifest identity/icons, viewport zoom, service-worker offline honesty,
- Windows shell security settings and shared-game contract.

Multiplayer parity is covered by the existing suite: two-client city movement,
64-player capacity, the shipping Worker/Durable Object path, floor/suite
presence separation, appearance sync, voice signalling boundaries, transit
seats and cross-instance party travel.

### Emulated Android and desktop pass (this branch)

After adding in-world camera switching for touch, a follow-up pass exercised the
client in Chromium against the local API and realtime server:

| Check | Result |
| --- | --- |
| Desktop 1280×1024 | Signed in, entered Grand Suite 402, WebGL scene rendered, desktop HUD with no touch layer, no horizontal overflow |
| Android portrait 390×844 (CDP touch metrics + `window.LoftLifeAndroid`) | Third-Person joystick and 2×2 Camera/Emote/Sprint/Jump cluster, no overflow |
| Android landscape 844×390 | Same controls recomposed, no overflow |
| Camera view switch on touch | Menu → Settings → Camera showed Isometric / Third-Person; choosing Third-Person stuck, closed the sheet and survived rotation; stored as `camera.mobileMode: third-person` |
| Console | No page errors during entry, switch or rotation |

Screenshots: [`artifacts/platform`](../artifacts/platform) — `desktop-main.png`,
`android-main-camera-menu.png`, `android-main-portrait-play.png`,
`android-main-landscape.png`.

### Manual (not re-run here)

This workspace has **no physical Android/Windows hardware, no display server and
no GPU**, so the following were not exercised in this pass and must be run on
real devices:

- Chrome/Edge on Windows and macOS, Safari on macOS.
- Windows installer/start-up, fullscreen, audio, voice permission, crash log,
  window-state persistence, signed-build behaviour.
- Android Chrome portrait and landscape, installed WebAPK, Samsung Internet,
  hardware back button, keyboard show/hide, notch insets, voice permission.
- iPad Safari portrait/landscape.
- Real GPU frame timing — the graphics profile was verified by unit tests and
  typecheck, not profiled on hardware.
- Cross-device multiplayer sessions (Windows ↔ Android) — the server path is
  covered by tests, but no two physical devices were connected here.

The automated pass checked only HTML/API responses; the emulated pass above
did click through the client. Physical-device sign-off still needs the checklist
below.

### Device checklist

1. Windows shell: set `LOFTLIFE_APP_URL`, start, sign in, enter the city, walk,
   press F11, resize/restart and confirm the window is restored, deny and grant
   the microphone and confirm the voice chip matches reality.
2. Chrome Windows: enter the city, open every menu section, furnish a room,
   switch floor, open the map, ride transit, send a DM.
3. Android Chrome portrait: joystick walk, drag orbit, tap an NPC/door, open
   map/shop/inventory, change graphics to 30 fps and confirm the cap holds.
4. Android Chrome landscape: controls clear of gesture edges; rotate while in
   the city and confirm the avatar, floor and connection survive.
5. Install the PWA, reopen offline (shell opens, multiplayer says offline),
   come back online (reconnects), publish a new build (Reload to update).
6. Windows ↔ Android: both in `city:main`, confirm each sees the other's
   character, outfit change, movement and chat; check floor/suite isolation.
7. Tablet: portrait and landscape layouts, larger action labels, no overlap.
8. Settings → Graphics: each option changes the resolved line; on a phone the
   ceiling is shown and higher tiers are absent.

## 15. Known limitations

- No code-signing certificate for the Windows installer; SmartScreen warns until
  one is added.
- The Windows shell is not auto-updating; the web client updates itself and a
  new installer is required for shell changes.
- Phones and tablets stay on the low direct-render tier even if a higher tier is
  requested. This is deliberate (bloom washed out the city and cost frame rate)
  and is shown in the UI as the device ceiling.
- Texture quality changes anisotropic filtering, not texture resolution: the
  catalog is a single shared texture set and shipping per-tier mipmaps would
  duplicate assets.
- Lighting quality toggles the fill light + SSAO; it is not a per-light shadow
  budget for every fixture.
- No per-device cloud sync of *which* device set which graphics option: the
  account stores one preference set, clamped per device by the profile.
- Physical device, Windows build, GPU profiling and cross-device multiplayer
  remain untested here (see above).
- iOS has no `beforeinstallprompt`; installation is manual via Share → Add to
  Home Screen.

## 16. Coordination contract

- **HUD**: consumes only the runtime classification and HUD presentation rules;
  it has no separate mobile build. Graphics profile is renderer-only.
- **Building / Creator Asset Library**: unchanged assets and placement rules on
  every platform; the low tier still renders all placed geometry.
- **Character System**: one avatar rig and wardrobe; the profile never hides
  clothing or animations.
- **Interaction System**: the primary action path is identical for `E` and tap.
- **Multiplayer**: one authoritative realtime server; presentations share the
  same presence/chat/voice/transit protocol.
- **Maps / Economy**: same API and prices from one catalog on every client.
- **Administration**: same moderation endpoints and permission model.

## 17. Verification commands

```bash
npx tsc --noEmit
node --test server/test/platform-compatibility.test.mjs
npm test
npm run build
node --check desktop/windows/main.cjs && node --check desktop/windows/preload.cjs
npm run windows:start   # Windows/dev host with LOFTLIFE_APP_URL
npm run windows:build   # Windows installer
```
