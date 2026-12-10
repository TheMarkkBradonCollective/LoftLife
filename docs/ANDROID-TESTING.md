# Android testing — requirement and status

Status: **UNVERIFIED.** No Android device and no emulator exist in this
workspace. `adb devices` lists no target. Android has not been tested and must
not be reported as passed.

## What is needed

- A physical Android device (Android 10 or newer) with Chrome, or an emulator
  image with hardware GPU acceleration.
- `adb` access from the machine that runs the test.
- The preview URL reachable from the device, or a local network address for the
  dev server.

## Test script to run when a device is available

1. Open the preview URL in Chrome on the device.
2. Create a guest session; confirm the HUD shows Live.
3. Walk with the touch stick; confirm no page scroll or zoom while dragging.
4. Enter the lift from the Lobby: call, wait, board, press L2, step out.
5. Confirm the arrival HUD reads Entertainment Floor 2.
6. Open the settings sheet and confirm the graphics tier is clamped to Low on
   mobile, with no post effects.
7. Record frame time with Chrome remote debugging:
   `chrome://inspect` → the page → Performance panel, 10 s recording.
8. Repeat the lift ride with a second device or a second browser profile to
   check shared occupancy.

## Acceptance

- The ride completes without a stuck cab or a ghost seat.
- Touch movement works and the page does not scroll.
- Frame time is recorded and reported; no claim of "smooth" without numbers.

Until this runs, Android stays unverified in the audit.
