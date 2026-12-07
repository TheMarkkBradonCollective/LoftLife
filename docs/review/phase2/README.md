# Phase 2A/2B browser evidence

Captured 7 December 2026 on branch `feat/meridian-exterior` from the Vite dev server at
`http://127.0.0.1:3100`, with headless Chromium on the software renderer.

## What was exercised

`?dev=ui-lab` mounts the real `Dialog`, buttons, fields and the four migrated overlays with mock
data. At **1440×900, 1366×768, 1024×768, 390×844, 844×390 and 320×568** the suite:

1. opened the lift panel, chose Floor 7, waited for the travel and confirmed the panel closed;
2. opened the anchored door popover, unlocked the suite door and confirmed the action reached the
   caller;
3. opened the keycard terminal, pressed `K`, and confirmed the lobby unlocked;
4. opened the doorbell, accepted the visit, and confirmed it closed with the visit recorded.

The real landing page and sign-in sheet were captured at desktop and phone sizes. Console and page
errors were empty.

## Files

- `lab-*` — the real component set at each viewport.
- `lift-{desktop,phone,landscape}` — the lift panel after its entrance animation.
- `door-{desktop,phone}` — the anchored door popover.
- `keycard-{desktop,phone}` — the keycard terminal.
- `doorbell-{desktop,phone}` — the owner's doorbell.
- `landing-*`, `auth-*` — the real platform surfaces.
- `logo-review.png` — the owner review sheet for the two original mark candidates.

## Limitations

- This is a headless browser on a software renderer, not a physical Android, iOS or Windows device.
- Safari and Firefox were not run.
- The lab uses the real components with mock data; it is not a live 3D scene, and no two-client
  session is included here.
- The container needed a minimal fontconfig setup for Chromium; the app's own self-hosted fonts
  were used for the captures.
- The brand mark is **not** decided: the current mark remains in the product and the two candidates
  are review material only.
