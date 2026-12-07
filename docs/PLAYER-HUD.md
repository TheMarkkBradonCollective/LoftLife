# Player HUD — status, voice, minimap, vehicle and customization

This is module 1 of the LoftLife rebuild: the always-on player interface drawn
on top of the world. It replaces the previous status/vitals/voice widgets with a
single compact HUD that is anchored, account-synced and ready for the survival
and vehicle systems that land next.

The presentation layer it sits inside (device layouts, joystick, action cluster,
game menu) is documented in [docs/HUD-REDESIGN.md](HUD-REDESIGN.md) and is
unchanged by this module.

- **Screenshots:** `artifacts/hud/new/` (desktop HUD, voice panel, customizer,
  mobile portrait, mobile landscape)
- **Branch:** `freebuff/5279c941deaa7cac0d9e940b`

---

## 1. Architecture

```
shared/hud-layout.mjs          element/anchor/accent/preset policy, anchoring CSS, normalization
shared/player-vitals.mjs       vitals model: health, stamina, hunger, thirst + display rows
shared/vehicle-hud.mjs         vehicle HUD resolution (hidden unless really riding)
src/game/vitals.ts             one client-wide vitals store (no React context, no polling)
src/hud/useHudLayout.ts        local-first account-synced layout hook
src/hud/HudElement.tsx         anchored, scaled, draggable wrapper
src/hud/VitalsHud.tsx          four thin status bars
src/hud/VoiceControl.tsx       voice chip + downward panel
src/hud/MiniMap.tsx            zoomable street map with compass, floor and actions
src/hud/VehicleHud.tsx         vehicle cluster (mounted, renders nothing until riding)
src/hud/HudCustomizer.tsx      live-preview customization panel
server/preferences.mjs         readHudLayout / saveHudLayout (account copy)
migrations/0015_hud_layout.sql Postgres/Neon column
```

The pure modules contain every rule (defaults, ranges, clamping, presets,
anchors, vitals rates, vehicle gating). The React components only render their
output, so the node test suite exercises the same code the browser runs:
`server/test/hud-layout.test.mjs`, `player-vitals.test.mjs`,
`vehicle-hud.test.mjs`.

### Element registry

| Element  | Movable | What it shows | Desktop default | Phone default | Phone landscape |
| -------- | ------- | ------------- | --------------- | ------------- | --------------- |
| `vitals` | yes | Health, stamina, hunger, thirst | bottom-right | top-left | top-left |
| `voice`  | no (top bar) | Mic mode, mute, projection | top-right | top-right | top-right |
| `minimap`| yes | Streets, heading, floor, Map/Floor | bottom-left | top-right | bottom-centre |
| `vehicle`| yes | Speed, fuel, engine, belt, indicators, gear | bottom-centre (hidden) | bottom-centre (hidden) | top-right (hidden) |
| `location`| no | Place, floor, presence | top-left | top-left | top-left |

Only `vitals`, `minimap` and `vehicle` accept a player anchor. `voice` and
`location` live in the top bar and support visibility, size and opacity only,
which is why the customizer labels their placement as fixed.

## 2. Data sources

### Vitals

| Row | Source | Behaviour today |
| --- | ------ | --------------- |
| Health | `RoomViewport` tick → `playerVitals.apply({ health })` | 100; the transport for real damage exists but nothing damages players yet |
| Stamina | `RoomViewport` tick → `playerVitals.tick({ deltaSeconds, sprinting, moving, inVehicle })` | Drains 12/s while the real sprint input is held, regenerates 8/s when not sprinting (2/s while moving), paused in vehicles |
| Hunger | `SURVIVAL_ENABLED = false` in `shared/player-vitals.mjs` | Pinned at 100 for every player |
| Thirst | same | Pinned at 100 for every player |

`SURVIVAL_ENABLED` is the single switch for depletion, penalties and the future
food/drink system. While it is `false`, `applyVitals` clamps hunger and thirst to
100 and ignores incoming values, so no server or client code can move them yet.
When the survival module lands, flip that flag and feed real values through
`playerVitals.apply()`; the bars, warnings and fills already read from the same
store.

The store is a module singleton with a subscriber set (`src/game/vitals.ts`).
`RoomViewport` writes into it once per animation frame from state it already
computes (sprint input, vehicle occupancy, tab suspension), and only the vitals
component subscribes. No interval, no network traffic, no React context churn.

### Voice

`src/session.tsx` exposes a `VoiceSnapshot` derived from the real proximity
voice session: `mode` (voice activation / push-to-talk / toggle-to-talk),
`muted`, `userMuted`, `suspended`, `transmitting`, `range` (off/whisper/normal/
shout), `indicator`, `listeners`. The HUD renders that snapshot and calls the
same setters the old voice panel used (`setVoiceMode`, `setVoiceMuted`,
`setVoiceRange`), so there is no second voice state. Muting maps to the shared
voice policy's `suspend()`; `userMuted` is tracked separately so a reconnect
pause reads "Paused" rather than a false "Muted". Nothing in the HUD produces a
fake talking indicator: `transmitting` only becomes true when the local
microphone track is actually unmuted and carrying audio.

### Minimap

`MiniMap.tsx` renders from `cityMapDraw` — the same street, building, water and
landmark data the city world builds from — plus live player position/heading,
interior floor and the current place name. Zoom levels (120/200/320 m) are HUD
state only; the drawn world is never fabricated. `Map` opens the map screen and
`Floor` the building floor view, matching the existing navigation.

### Vehicle

`VehicleHud.tsx` renders only when `resolveVehicleHud()` returns a cluster, and
that requires an actual live transit ride (`session.riding` on a bus, rail line
or taxi) with a vehicle id. Speed comes from real position deltas
(`speedFromMotion`), not a scripted number. Fields the transit system does not
report (fuel, engine, seatbelt, indicators, condition, gear) are omitted instead
of invented. Walking or standing still shows nothing at all.

## 3. State dependencies and interfaces

| Consumer | Reads | Writes |
| -------- | ----- | ------ |
| `GameInterface` | `layout`, `elements`, `vitals`, `voice`, `vehicle state`, `drafting` | — |
| `App` | `useHudLayout()` (`layout`, `setElement`, `setGlobal`, `applyPreset`, `restoreDefaults`, `saveNow`, `status`), `usePlayerVitals()` | opens/closes the customizer |
| `RoomViewport` | player entity, sprint input, riding state | `playerVitals.tick` |
| `HudCustomizer` | layout draft | layout draft + `saveNow()` |
| `useHudLayout` | `api.getHudLayout()` on sign-in | `api.saveHudLayout(layout)` (600 ms debounce) |

The HUD never writes to the game session except through the existing voice
setters. It never mutates movement, camera, worlds, inventory, social or
transit state.

## 4. Account storage

- **Migration:** `migrations/0015_hud_layout.sql` adds `accounts.hud_layout`
  (JSONB). SQLite keeps the same value as `hud_layout` TEXT with an `ALTER TABLE`
  guard in `server/db.mjs`, so the dev server and the Worker behave identically.
- **API:** `GET /api/preferences/hud` and `PUT /api/preferences/hud`
  (`server/index.mjs` for Node, `src/cloudflare/worker.ts` for Workers; client
  wrapper in `src/net/api.ts`). Both pass the payload through
  `normalizeHudLayout` before storing, so an unknown element, anchor, accent or
  out-of-range number can never be persisted.
- **Precedence:** the account copy wins by `updatedAt`; `localStorage`
  (`loftlife.hud.layout`) is an offline mirror so the HUD does not flash its
  defaults while the account request is in flight. Guest/offline sessions keep
  working on the local mirror alone.
- **Scope:** the saved value is per account, so the same player keeps their HUD
  on a phone, a tablet and the installed app; the per-device presentation
  (anchors, density) is applied on top at render time.

## 5. Customization

The panel is opened from Game menu → Settings → Customize HUD and stays open
while the live HUD remains visible behind it.

- Enable/disable each element.
- Anchor selection (Auto / top-left / top-right / bottom-left / bottom-right /
  bottom-centre) for movable elements.
- Size (70–140 %), opacity (35–100 %) per element, plus global size and opacity.
- Accent colour (neutral, Loft pink, violet, blue, mint, amber), applied as
  `--ll-accent`.
- Five presets: Standard, Compact, Minimal, Creator, Cinematic. Presets change
  density and visibility but keep the player's own anchors and drag offsets.
- Arrange mode: drag vitals, minimap or vehicle to store an offset relative to
  the anchor. Offsets are clamped so an element cannot be dragged off-screen.
- Restore defaults and Save (debounced auto-save plus an explicit save).

On desktop the panel floats on the right and right-anchored elements slide left
by its width while it is open (`previewInset`), so the preview is never hidden
behind it; the stored offset is untouched. On phones and tablets it becomes a
bottom sheet at 72 vh (`78 vh` in landscape) so the top HUD stays visible.

## 6. Mobile behaviour

- Touch presentations put vitals under the place block on the left, the map in
  the opposite top corner (portrait) or bottom-centre (landscape) and the
  vehicle cluster at the bottom-centre (portrait) or top-right (landscape).
- Landscape was measured against the actual control bounds: the joystick sits
  lower-left and the action stack runs down the right edge, so the map moved to
  the bottom centre and the vehicle cluster to the top right. The compact
  social rail is hidden in landscape because the vitals panel occupies that
  corner; chat and people remain in the top bar and menu.
- All HUD offsets respect `--ll-safe-*` insets (notches, gesture bars, installed
  Windows window), so nothing sits under a system bar.
- Tap targets stay at least 28 px; the voice chip and map buttons use the same
  press states as the rest of the touch UI.
- Sizes come from the existing device classes (`mobile` / `tablet` /
  `desktop`), not a new detection system.

## 7. Vehicle HUD integration (when vehicles arrive)

`shared/vehicle-hud.mjs` already defines the contract:

```js
resolveVehicleHud({ riding, vehicle, speed, supplies })
// -> null while walking, otherwise a cluster of fields that were actually supplied
```

To activate it, the future vehicle module only has to publish a vehicle state
(id, kind, speed in m/s, and optionally fuel, engine, seatbelt, indicators,
condition, gear) through `session.riding`/`vehicleHudState`. The component mounts
today and renders nothing without that data, so there is no second speedometer
or duplicate state to reconcile later. Fuel, engine, seatbelt, indicators,
condition and gear are hidden per field until a real source exists.

## 8. Verification

Automated:

- `npm test` — 420/420 (includes 30 HUD tests across layout, vitals and vehicle
  rules: presets, anchoring, clamping, persistence normalization, stamina
  rates, survival pinning, vehicle gating, speed from motion).
- `npx tsc --noEmit` — clean.
- `npm run build` — clean (only the pre-existing chunk-size notice).

Live, signed in as a test account on the running dev server:

- Health/stamina/hunger/thirst render at 100; synthetic sprint input
  (`Shift`+`D`) drained stamina 100 → 93 while health, hunger and thirst stayed
  at 100.
- Voice chip sits in the top-right row; the panel expands downward, right
  aligned, below the chip (chip bottom 48 → panel top 54, 268 px wide). Mute
  shows `MUTED`, mode changes show `OPEN` / `PTT` / `TOGGLE`, projection shows
  `WHISPER` / `NORMAL` / `SHOUT`. A disabled microphone reads `MIC OFF` rather
  than a false muted or paused state.
- Minimap draws the real street data with a heading arrow and floor chip; no
  vehicle HUD element is mounted while walking.
- Customization: Minimal preset hid the map and place label, pink accent applied
  to the bars, status reached "Saved to your account"; after a full page reload
  the saved layout came back (map still hidden, accent still pink), and a fresh
  sign-in on the same account returned the same layout through the API
  (`offset {x:12,y:-8}`, `updatedAt` preserved).
- Layout measured with no overlaps between HUD elements and the joystick or
  action stack at 1440×900, 390×844 and 844×390.

Limitations of this pass:

- Hunger and thirst deplete with real time and exertion (about 90 minutes for
a full hunger bar, 70 for thirst at rest; walking +15 %, sprinting +50 %) and
are restored by the dining anchors that exist in the world: the garden terrace
counters (meal), the lobby/sky bars (drink) and the rooftop pool bar (drink).
Depletion never damages health. The vitals are per-session; persisting them to
the account across sessions is still to do.
- The vehicle HUD cannot be seen with data because no player vehicle exists; only
  the "hidden while walking" half is observable today. Transit rides are the
  first real source and are wired but were not exercised with a live bus in this
  session.
- Health has no damage source yet, so only the bar and the transport are
  verified.
- Windows desktop and native Android builds were not run here; the desktop
  browser and Android-sized browser viewports were. The installed-app presentation
  shares the same code path but was not launched.
- Visual checks were made in the cloud Chromium browser; iOS Safari was not
  tested.
