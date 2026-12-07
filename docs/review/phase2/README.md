# Phase 2 browser evidence

Captured 7 December 2026 on branch `feat/meridian-exterior` from the Vite dev server, with headless
Chromium on the software renderer.

## Phase 2A/2B — lift and door

`?dev=ui-lab` mounts the real `Dialog`, buttons, fields and the four migrated overlays with mock
data. At **1440×900, 1366×768, 1024×768, 390×844, 844×390 and 320×568** the suite:

1. opened the lift panel, chose Floor 7, waited for the travel and confirmed the panel closed;
2. opened the anchored door popover, unlocked the suite door and confirmed the action reached the
   caller;
3. opened the keycard terminal, pressed `K`, and confirmed the lobby unlocked;
4. opened the doorbell, accepted the visit, and confirmed it closed with the visit recorded.

The real landing page and sign-in sheet were captured at desktop and phone sizes. Console and page
errors were empty.

## Phase 2C/2D — one menu and the live game

The merged `GameMenu` and the migrated overlays were exercised against the running game, not only
the UI lab. The run used a signed-in test account in Grand Suite 402 and opened:

- the single menu from the HUD button and confirmed `WorldMenu` no longer exists;
- Map, World, Social, Friends, Messages, Inventory, Character, Emotes, Settings, Controls and Leave;
- Manage on an owned world, including environment, name, description, access, capacity, members
  and invitations, with `Save world settings` present and 44 px controls;
- the character studio, inventory, shop, wallet, building map, building directory, worlds browser,
  City Studio and the player card shell;
- the suite's live minimap and the building plan route.

At **1440×900, 1366×768, 1024×768, 390×844, 844×390 and 320×568** the merged menu and character
studio were measured programmatically:

| Check | Result |
| --- | --- |
| Menu inside the viewport, no horizontal overflow | pass at all six |
| Studio inside the viewport, no horizontal overflow | pass at all six |
| Every visible menu button ≥44 px | pass at all six |
| Every visible studio button ≥44 px | pass at all six |
| Focus starts inside the dialog | pass at all six |
| Body scroll lock restored to its pre-menu state | pass at all six |
| Escape closes the menu | pass at all six |
| Studio close control works | pass at all six |

The controls section still exposes key bindings and touch size, stick side and opacity. The
`M` shortcut and Android back operate the one menu. The character preview's rotation and zoom
targets were raised to 44 px and its toolbar wraps at 320 px.

## Files

- `lab-*` — the real component set at each viewport.
- `lift-{desktop,phone,landscape}` — the lift panel after its entrance animation.
- `door-{desktop,phone}` — the anchored door popover.
- `keycard-{desktop,phone}` — the keycard terminal.
- `doorbell-{desktop,phone}` — the owner's doorbell.
- `landing-*`, `auth-*` — the real platform surfaces.
- `phase2c-menu-{desktop-1440,phone-390,landscape-844}.png` — the single menu.
- `phase2c-avatar-studio.png` — the live character studio in the suite.
- `phase2c-inventory.png`, `phase2c-shop.png`, `phase2c-wallet.png` — commerce surfaces.
- `phase2c-building-map.png`, `phase2c-building-directory.png` — map and architectural plan.
- `phase2c-worlds.png`, `phase2c-world-studio.png` — world browser and City Studio.
- `phase2c-manage.png` — Manage on an owned test world.
- `phase2c-studio-{desktop-1440,phone-390,landscape-844}.png` — the studio at the measured sizes.
- `logo-review.png` — the owner review sheet for the two original mark candidates.

## Limitations

- This is a headless browser on a software renderer, not a physical Android, iOS or Windows device.
- Safari and Firefox were not run.
- The UI lab uses real components with mock data. The Phase 2C/2D pass used the live game, but the
  travel modals were not opened through a real taxi or airport flow, the player card was not
  triggered by another player, and the admin dashboard was only structurally reviewed because the
  test account is not a staff role. City Studio was opened live from the official staff workspace.
- Contrast was inspected visually; no colour-meter measurement was taken.
- The container needed a minimal fontconfig setup for Chromium; the app's own self-hosted fonts
  were used for the captures.
- The brand mark is **not** decided: the current mark remains in the product and the two candidates
  are review material only.
