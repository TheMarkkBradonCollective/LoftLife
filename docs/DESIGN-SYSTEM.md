# House Lights

House Lights is LoftLife’s interface. It is the night side of a loft: walnut panels, a single brass lamp, and cream paper for anything you read up close. It is not a frosted-glass developer HUD, and it does not borrow FiveM’s or Highrise’s chrome.

The characters from CharacterCreator are lit with warm tungsten. The interface uses that same light. Live presence stays a quiet green so “someone is here” never gets confused with the lamp.

## Mark

The mark is a four-pane loft window with the lower-right pane lit.

- `public/brand/loftlife-mark.svg`
- `public/icons/loftlife-192.svg` and `loftlife-512.svg` (home screen)
- `src/brand/Mark.tsx` — `LoftMark` and `LoftWordmark`

The wordmark is Fraunces, set tight, never outlined in neon.

## Color

Tokens live on `:root` in `src/index.css`. Use the variables. Do not introduce a second accent.

| Token | Hex | Use |
| --- | --- | --- |
| `--ll-night` | `#110e0b` | Page and world-HUD ground |
| `--ll-panel` | `#1c1713` | Solid controls over the world |
| `--ll-panel-raised` | `#272119` | Popovers, toasts, sheets |
| `--ll-lamp` | `#e2a23a` | The brand. Primary fills, the interact button, map avenues |
| `--ll-lamp-hot` | `#f0bc62` | Pressed / hover lamp |
| `--ll-lamp-ink` | `#1a1208` | Text on a lamp fill |
| `--ll-lamp-soft` | `#f3d7a4` | Secondary text on night panels |
| `--ll-cream` | `#f6f0e6` | Menus, sign-in card, character paper |
| `--ll-ink` | `#1c1612` | Text on cream |
| `--ll-mist` | `#b7ab9c` | Quiet text on night |
| `--ll-live` | `#8fd18a` | Connected presence only |
| `--ll-ember` | `#e07a5f` | Destructive and invalid placement |

Traffic lights in the city stay green. They are signals, not brand.

## Type

Self-hosted, SIL Open Font License. Loaded from `@fontsource` in `src/main.tsx`. No Google Fonts request.

| Role | Family | Weights |
| --- | --- | --- |
| Wordmark and place names | Fraunces | 600, 700 |
| UI | Figtree | 400, 500, 600, 700 |
| Rare tabular figures | JetBrains Mono | 500 |

Body text on a phone is 14–16px. Inputs are 16px so a phone keyboard does not zoom the page. Eyebrows can be 12px. Nothing the player must read is 9px.

## Shape, elevation, motion

- Controls are 14px radius. The joystick and the interact button stay round because they are held.
- Panels are solid. They do not use backdrop blur. Phones stay on the low graphics tier with a single OutputPass, and a blurred HUD would fight that.
- A brass hairline is the top edge of a panel. Shadows are warm and short.
- Screen enter: 280ms fade (`.ll-screen`).
- Room change: a 560ms night veil with the place name (`RoomFade`). It does not block input.
- Entering a destination uses `BootScreen`: mark, label, and a real progress value.
- Buttons tighten on press (`scale(0.98)` or `brightness`). The shared click is a short brass tone from `sfx.playClick()` in `src/game/audio.ts`. It is synthesized in the browser. There is no audio file to license.

## Icons

Lucide, drawn at a 1.75 stroke through `svg.lucide` in CSS. Do not mix a second icon set into the HUD.

## Components

| Piece | Where |
| --- | --- |
| Boot / loading | `src/brand/BootScreen.tsx` |
| Sign-in door | `PlatformApp` `.ll-door`, auth card `.ll-paper` |
| Buttons and fields | `.ll-btn`, `.ll-field`, and `src/platform/ui.tsx` |
| World HUD | `.ll-surface`, `.ll-pill`, `.ll-action-primary` |
| Menus | `.ll-menu-sheet` (cream) |
| Chat and build | `.ll-social-sheet`, `.ll-build-sheet` |
| Prompts | `.ll-prompt` under the lamp button |
| Map | `src/hud/cityMapDraw.ts` uses the same night and lamp hexes |

Place names are short on purpose. The city label `Grand Hotel · N St near 22nd St · Downtown` becomes the title “Grand Hotel” and the line under it “N St near 22nd St”. A bare crossing stays the title, with the district underneath. The Live count sits in its own chip so the place name is not cut to “Floor1 · Co…”. Toasts start to the right of the minimap.

## Capture

`?dev=capture-ui&shot=boot` holds the loading screen for screenshots. It is the same kind of hook as `?dev=capture-city` and is not a player-facing mode.
