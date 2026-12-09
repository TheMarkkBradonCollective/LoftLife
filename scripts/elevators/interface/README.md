# interface

The branded hardware model. Data, not React.

## What it owns

- the palette: LoftLife pink, purple and blue on a dark engraved plate;
- real hardware sizes: 44 mm buttons, a 220 mm inside plate, a 120 mm landing
  plate, a 0.9 m plate offset from the door;
- `hardwareSpec(car)` — the controls, labels and indicator for both plates;
- wording: Up, Down, Open doors, Close doors, Select a floor, In transit, Your
  floor, Lift is full;
- `accessibilityLabel()` and `paletteIsValid()`.

## Rules

- Real elevator usability: floor buttons, Up/Down call buttons, current-floor and
  direction indicators, door-open and door-close controls, illuminated selections
  and an alarm button inside.
- No oversized floating game buttons. The plate is a wall fixture; the panel view
  is transient.
- Pink, purple and blue are lamp and trim colours, not text fills on white.
- One set of words for every surface, so a caption and a screen reader describe
  the same state.

## Not done

No geometry is added to the Meridian yet. The renderer still needs the plate and
doors built from this spec.
