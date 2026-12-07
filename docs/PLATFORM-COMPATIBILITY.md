# Platform Compatibility, Responsive Design & Performance

LoftLife is **one multiplayer game**. Desktop browsers, the Windows application,
Android browsers, the installed PWA and tablets all load the same React +
Three.js client, sign in to the same account service, and join the same
authoritative worlds. There is no mobile database, no separate Windows build of
the game, and no second character/inventory store.

This document covers the platform layer added in this module. The HUD itself is
described in [`HUD-REDESIGN.md`](HUD-REDESIGN.md), runtime detection in
[`DEVICE-COMPATIBILITY.md`](DEVICE-COMPATIBILITY.md), and the shared backend in
[`ARCHITECTURE.md`](ARCHITECTURE.md).

---

## 1. Supported platforms

| Platform | Runtime detection | Controls | Status |
| --- | --- | --- | --- |
| Desktop Chrome / Edge / Firefox / Safari | `desktop-web` | Keyboard + mouse, pointer lock, click-to-interact | Supported |
| Windows application (Electron shell) | `windows-exe` via `LoftLifeDesktop` bridge | Keyboard + mouse, app bar, F11 fullscreen | Shell prepared; not built on Windows hardware here |
| Windows installed PWA (Chrome/Edge) | `desktop-app` | Same as desktop web | Supported where the browser installs PWAs |
| Android Chrome (phone) | `android-web`, `deviceClass: mobile` | Touch HUD, joystick, drag camera, tap actions | Supported; tested in Chromium emulation only |
| Android installed PWA | `android-web`, standalone display | Touch HUD, safe-area insets | Supported; tested in emulation |
| Android tablet / iPad | `android-web` / `ios-web`, `deviceClass: tablet` | Touch HUD with labels and wider spacing | Supported; emulated |
| Other mobile browsers | `mobile-web` | Touch HUD | Supported, untested on hardware |
| TV / console browsers | `unsupported` | Dashboard only | Not supported for gameplay |

A desktop window narrowed to 500 px stays a desktop runtime; a tablet in
landscape stays a touch runtime. Classification comes from the user agent,
runtime bridges and input capabilities — never from width alone.

### Browser requirements

- A current evergreen browser with WebGL. WebGL2 is preferred; WebGL1 runs on
  the low tier. Software WebGL (SwiftShader/llvmpipe) is detected and forced to
  low.
- JavaScript modules and `ResizeObserver` (all current browsers).
- Service worker + HTTPS for installation and updates (localhost is exempt).
- `getUserMedia` + a secure context for voice. Microphone permission is always
  requested by the browser; Android Chrome may also require a site permission
  prompt and will suspend capture when the tab is backgrounded.
- iOS/iPadOS: voice starts only after a user gesture and requires Safari or an
  installed home-screen app. WebGL memory is more constrained than Android.

---

## 2. One shared experience

All runtimes use:

- the same `/api` account, character, outfit, inventory, wallet, friends,
  messages, world-access and settings endpoints;
- the same `/ws` realtime gateway, instance assignment and presence model;
- the same session token format and Cloudflare edge identity;
- the same Three.js scene graph, collision, interaction and building code.

The only platform-specific code is presentation: which HUD is mounted
(`DesktopHud` or `TouchHud`), safe-area padding, and the renderer budget. A
phone and a Windows player in the same room see each other's current character,
outfit and position through the existing presence/appearance sync.

---

## 3. Desktop experience

- Keyboard/mouse is the only input on desktop. No joystick or look strip is
  mounted, even in a narrow window.
- WASD + mouse look, pointer lock, sprint, jump, emotes, E to interact, click
  to select/interact, map and menu shortcuts are unchanged.
- The game bar carries world status, voice, chat, map and menu; the desktop
  action prompt is one compact clickable pill.
- Installed desktop runtimes (PWA or Windows shell) get the full-width app bar
  and a fullscreen control.
- Existing key bindings remain in `shared/keybindings.mjs`; conflicts are
  surfaced in Settings → Controls.

## 4. Android experience

- Touch HUD: one joystick opposite the action cluster, camera orbit by dragging
  the world, tap-to-interact, primary contextual action with its label.
- Portrait uses the isometric camera and hides the stick (tap to walk);
  landscape uses Play View and a 2×2 action grid.
- Controls respect `env(safe-area-inset-*)` for notches, cutouts and gesture
  bars, and sit clear of the bottom system bar.
- The viewport canvas sets `touch-action: none` so drags orbit the camera
  instead of scrolling or zooming the page.
- Backgrounding the tab pauses rendering through the browser's rAF throttling;
  the realtime client reconnects and presence re-syncs on return. Orientation
  changes only resize the canvas — they never reset the avatar, camera or
  session.
- Text zoom is available again (the viewport no longer disables user scaling);
  the game canvas opts out of gestures itself.

### Mobile controls

| Control | Placement | Notes |
| --- | --- | --- |
| Move | Lower corner, handedness-aware | 44 px minimum, scalable in Settings |
| Camera | Drag anywhere on the world | No permanent look strip |
| Jump / sprint / camera / emote | Action cluster opposite the stick | Compact popovers for camera and emote |
| Primary action | Action cluster, live proximity label | Same code path as `E` |
| Map | Mini-map + full map | Tap targets ≥ 44 px |
| Menu / chat / voice | Top pill | One tap, no second toolbar row |

## 5. Portrait and landscape

- The HUD presentation is recomputed on resize/orientation without a reload.
- Portrait prioritizes the world: isometric view, compact top pill, stacked
  actions, no joystick over the scene.
- Landscape uses the extra width for Play View, a 2×2 action grid, labeled
  actions on tablets and a wider social rail.
- Menus/sheets take the full screen on phones, are scrollable, and unmount the
  movement controls so typing cannot move the avatar.
- Tablet layouts use labels and wider spacing rather than a stretched phone HUD.

## 6. Responsive interfaces

Audited surfaces: landing page, auth gate, character creator, building/room
editing, Creator Asset Library, HUD, maps, inventory, shops, wallet, friends,
messaging, profiles, administration and settings.

Standards applied:

- Content columns use `max-w-*` + `w-full` and never a fixed viewport width.
- Every platform page scrolls inside `main` (`min-h-0 flex-1 overflow-y-auto`)
  with bottom padding for the mobile nav, so nothing is clipped under it.
- Panels use `flex-wrap`, `min-w-0` and `truncate` where labels can grow.
- Bottom navigation and sheets include safe-area padding.
- Touch targets are at least 44 px; important actions never rely on hover.
- Text uses relative sizes with a global larger-text mode; zoom is not blocked.
- No horizontal overflow: grids collapse to one column on phones.

## 7. Graphics and performance settings

Settings → Graphics exposes an overall preset plus per-feature overrides. The
effective budget is resolved by
[`shared/graphics-settings.mjs`](../shared/graphics-settings.mjs) from the
preference and the runtime's capability.

| Setting | Options | Effect |
| --- | --- | --- |
| Overall quality | Auto / Low / Medium / High | Preset for everything below |
| Render resolution | Auto / 75 / 100 / 125% | Device pixel ratio cap × scale |
| Shadows | Auto / Off / On | Shadow pass; map 1024 (low/medium) or 2048 (high) |
| Lighting quality | Auto / Basic / Standard / Enhanced | Interior light rig tier |
| Texture quality | Auto / Low / Medium / High | Anisotropic filtering 2/4/8 |
| Render distance | Auto / Near / Standard / Far | Fog distance ×0.72 / ×1 / ×1.35 |
| Effects | Auto / Off / On | Bloom + SSAO post chain |
| Frame rate | Auto / 30 / 60 / 120 | Render cap; Auto follows the display |

Automatic defaults:

- Phone/tablet → **Low**; explicit Medium is allowed, explicit High is capped
  at Medium.
- Desktop → High, or Medium on ≤4 GB/≤4 cores, Low for software WebGL or
  `Save-Data`.
- Software WebGL is always Low (no shadows, no post chain, 1× pixel ratio).

Character models, clothing, animations, collision and gameplay visibility are
identical at every setting. Settings apply when the world renderer is created
(next entry), which the UI states.

## 8. Performance work in this module

- **Frame-rate cap** in the render loop. Skipped frames do not advance the
  clock, so movement stays distance-correct at 30/60/120 fps.
- **Resolution scaling** independent of the preset, so a weak GPU can keep
  shadows while rendering fewer pixels.
- **Render distance** scales each location's fog, reducing overdraw in the city.
- **Effects toggle** skips the bloom/SSAO composer entirely when off.
- **Texture filtering** is bounded by the texture-quality setting.
- **Existing optimisations preserved:** Three.js is lazy-loaded behind the
  sign-in wall; city assets load during idle time (`onCityAssetsIdle`); the
  distant crowd uses a lightweight avatar LOD; floor shells and furniture are
  disposed on rebuild; the service worker caches the app shell only.
- **Asset strategy:** catalog previews and GLBs resolve through
  `VITE_ASSET_BASE_URL`/R2 in production instead of being bundled; only the
  area the player is in is visible (`worldContainer`, `roomContainer`, etc.),
  and other interiors are unmounted visually by group visibility.
- **Network:** presence is one realtime connection; movement/interactions are
  throttled by the existing realtime client; no per-platform polling.

## 9. Audio and voice

- Interface sound and world media use the existing audio system; `muted` is a
  platform setting and works on every runtime.
- Proximity voice uses `getUserMedia` + the existing WebRTC signalling. Range,
  push-to-talk and mute are shared across platforms.
- The UI only shows a live voice indicator when the microphone and peer
  connection are actually active; permission denial shows an explicit message.
- Android Chrome: voice stops when the browser backgrounds the tab and needs a
  user gesture to resume. Safari/iOS requires a gesture before audio starts.
- The Windows shell grants microphone permission only to the configured
  LoftLife origin.

## 10. PWA installation and updates

- `public/manifest.webmanifest` defines the LoftLife identity, icons (any +
  maskable), standalone/fullscreen display, `orientation: any`, theme colours.
- `public/sw.js` caches the app shell and static assets; `/api` and `/ws` are
  never cached.
- `src/pwa.ts` captures `beforeinstallprompt`, exposes an Install button in the
  platform header and Settings → App, reports a waiting service-worker update
  with "Restart to update", and tracks online/offline state.
- A first install activates immediately; an update waits so it cannot swap the
  build during a live session.
- **Offline is honest:** the shell can open offline, but Settings → App and the
  reconnecting state state clearly that accounts, worlds, multiplayer, shops
  and voice require a connection. There is no offline multiplayer claim.
- Installation requires HTTPS (or localhost); the installed app and browser tab
  share the same URL, account and world, so there is no conflicting identity.

## 11. Windows application

`desktop/windows/` is the production shell:

```bash
cd desktop/windows
npm install
set LOFTLIFE_URL=https://your-loftlife-origin.example
npm start          # run
npm run dist       # NSIS installer in release/
```

- It loads the same site, so accounts, characters, worlds and multiplayer are
  shared with the browser. It is not a second game.
- Secure defaults: `contextIsolation`, sandboxed renderer, no `nodeIntegration`,
  external links to the system browser, navigation locked to the LoftLife
  origin, microphone/fullscreen permissions limited to that origin.
- Persistent `persist:loftlife` session partition keeps sign-in across updates;
  window size/position/maximized state is stored in `userData`.
- Reliable startup: a failed load shows a retry screen instead of a blank
  window; a renderer crash offers Reload/Quit.
- Updates: `electron-updater` is used when packaged; a source checkout without
  it still starts normally.
- F11 toggles fullscreen; the in-game fullscreen control uses the same API.

## 12. Accessibility and usability

- Visible keyboard focus (`ll-focus`), tab-reachable controls, ARIA labels on
  icon-only buttons, `role="switch"` toggles.
- Larger text, high contrast and reduce-motion settings, plus the system
  `prefers-reduced-motion` / `prefers-contrast` signals.
- Touch targets ≥ 44 px, labelled actions on tablets, no hover-only actions.
- Browser zoom is allowed; the game canvas disables page gestures only on
  itself.
- Text/background contrast follows the design system tokens; state is never
  communicated by colour alone.

## 13. Testing matrix and recorded results

Physical Android, iPad and Windows hardware were not available in this cloud
environment; emulated Chromium runs are labelled as such. The client was run
against a local API and realtime server with a registered account.

### Recorded results

| Area | Result |
| --- | --- |
| Typecheck | `npx tsc --noEmit` passes |
| Automated suite | `npm test` passes 435/435, including the new graphics-profile and settings tests |
| Production build | `npm run build` succeeds (only the pre-existing chunk-size warning) |
| Desktop Chrome | Dashboard → sign-in → **Enter the Grand Hotel** loads the suite; desktop HUD with no joystick; `W` moved the avatar; no horizontal overflow |
| Desktop contextual HUD | Map, voice, chat and menu present; compact action prompt kept out of the world |
| Android runtime (emulated bridge, portrait 390×844) | Touch HUD; Camera/Emote/Jump 48 px in a stack, map 132×151, top controls 44 px; no overflow; camera popover opens |
| Android runtime (landscape 844×390) | Play view; 112 px joystick bottom-left; 2×2 action grid 48 px bottom-right; no overflow |
| Orientation change | Portrait → landscape resized live; touch HUD recomposed; one page navigation only (no reload); session stayed connected |
| Graphics settings | Settings → Graphics rendered all eight controls; choosing 75% persisted to the account and produced a 960 px render buffer for a 1024 px canvas at 1.25 DPR (0.938 ratio) |
| App settings page | Runtime, installed/browser state, install instructions, update control and online-only notice render |
| Screenshots | [`artifacts/platform`](../artifacts/platform): desktop suite, settings, Android portrait and landscape |

### What could not be tested here

- Real Android Chrome / installed PWA on a phone, including notch insets and
  touch hardware.
- Windows installer, signing and F11 behaviour on Windows.
- Microphone capture, proximity voice and audio focus (headless browser has no
  microphone).
- Two physical devices in one world. Multiplayer presence, appearance sync and
  capacity are covered by the automated suite (`worker-multiplayer`, `city-capacity`,
  `multiplayer-acceptance`), not by a live device-to-device session.
- Service-worker installation/update in a real installable profile. In this
  private preview the manifest request returns 403 from the preview host, so the
  install prompt never fires; the production HTTPS origin is unaffected.

| Area | Cases |
| --- | --- |
| Desktop | Chrome at 1440×900 and 500 px width; keyboard/mouse HUD; menu; settings |
| Windows app | Build/run instructions; bridge detection; F11; not executed on Windows here |
| Android browser | Chrome emulation 390×844 portrait and 844×390 landscape; touch HUD, joystick, camera drag, actions |
| PWA | Manifest/service worker served; install prompt requires a real installable Chromium profile; update flow unit-checked only |
| Tablet | 820×1180 portrait and 1180×820 landscape |
| Orientation | Live resize between portrait and landscape without reload |
| Auth | Register/sign in, settings persistence |
| World | Enter suite, movement, interaction prompt, map, inventory/shop, chat |
| Multiplayer | Two browser clients in the same instance (server tests + manual) |
| Reconnection | Backend restart / offline, realtime reconnect |
| Performance | Build output, renderer budget unit tests, load timing in this VM |

## 14. Known limitations

- Physical-device testing (Android GPU, notches, installed PWA, Windows
  installer) could not be performed here. Emulation does not report safe-area
  insets.
- iOS audio/voice needs a real device and user gesture to validate.
- The Windows shell is a scaffold: it has not been compiled or signed on
  Windows in this workspace.
- Software WebGL, very old GPUs and 568×320 landscape phones remain tight; Low
  is the fallback and the HUD prefers the safe area.
- Graphics changes rebuild the world renderer, so they apply on next entry by
  design.
- Dynamic resolution scaling (automatic per-frame adjustment) is not
  implemented; resolution is a player choice.
- No offline gameplay, by design.
- On the mobile low tier the suite's isometric portrait view reads noticeably
  darker than landscape Play View (pre-existing lighting/exposure, not a
  layout regression). This is recorded as an art-direction follow-up rather
  than changed in this module.
- The private Cloud preview host blocks `/manifest.webmanifest` (403), so the
  install prompt cannot be exercised there. Install on the HTTPS production
  origin or localhost.

## 15. Coordination with other modules

| Module | Shared contract |
| --- | --- |
| Building Rebuild | World/room groups and fog/render-distance hooks; no separate geometry |
| Character System | Same avatar rig at every quality; clothing unchanged |
| Creator Asset Library | Same catalog/GLB URLs and `VITE_ASSET_BASE_URL` |
| HUD | `shared/hud-presentation.mjs` chooses desktop/touch layouts |
| Interaction System | Same proximity prompts and `E`/tap path |
| Multiplayer | Same `/ws`, presence and appearance sync |
| Maps | Same map data and modal, responsive shell |
| Economy | Same API/wallet on all runtimes |

## 16. Verification commands

```bash
npx tsc --noEmit
node --test server/test/graphics-settings.test.mjs
npm test
npm run build
```
