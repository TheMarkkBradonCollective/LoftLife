# LoftLife — Friendr glass

LoftLife should feel like a game you hang out in, not a dashboard. The interface borrows Friendr's pink, lavender and blue, keeps the world HUD as bare text over the 3D view (the way a FiveM HUD does), and turns every on-screen button into liquid glass. Nothing is neon, and nothing glows hard.

## Mark

The mark is Friendr's overlapping circles — pink and blue meeting in a lavender lens — from Markk's Friendr brand. It is a pure symbol, with no word inside it. The wordmark next to it is **LoftLife**, never "Friendr", set in Quicksand with the pink → lavender → blue gradient (`.ll-wordmark`).

- `public/brand/loftlife-mark.svg` — the circles, transparent
- `public/brand/og-image.png` — social preview (mark + LoftLife wordmark on night)
- `public/icons/loftlife-192.svg`, `loftlife-512.svg`, and the matching PNGs (home screen, favicon, Apple touch)
- `src/brand/Mark.tsx` — `LoftMark` and `LoftWordmark`

The mark appears on the home page bar, the loading screen, sign-in, the world HUD, and the game menu header.

## Color

Tokens live on `:root` in `src/index.css`. Use the variables.

| Token | Hex | Use |
| --- | --- | --- |
| `--pink` / `--pink-s` | `#f472b6` / `#fce7f3` | Brand lead, primary fills |
| `--lav` / `--lav-s` | `#a78bfa` / `#ede9fe` | Secondary accent |
| `--blue` / `--blue-s` | `#38bdf8` / `#e0f2fe` | Third accent, links on night |
| `--dark` | `#111827` | Text on light sheets, night ground |
| `--ll-gradient` | `135deg pink → lav → blue` | Primary buttons, selected tabs and chips, progress |
| `--ll-live` | `#6ee7b7` | Connected presence only |
| `--ll-ember` | `#fb7185` | Destructive and invalid placement |

The older `--ll-lamp*`, `--ll-cream`, `--ll-ink`, `--ll-panel*` and `--ll-night` names still exist and now point at Friendr colors, so components written against them pick up the new look. Inside light sheets (`.ll-menu-sheet`, `.ll-paper`) the lamp is a deeper pink/violet so text stays readable on white.

Traffic lights in the city stay green. They are signals, not brand.

## Type

Self-hosted, SIL Open Font License, loaded from `@fontsource` in `src/main.tsx`.

| Role | Family | Weights |
| --- | --- | --- |
| Wordmark | Quicksand | 700 |
| Place names, landing headlines | Fraunces | 600, 700 |
| UI | Plus Jakarta Sans | 400–800 |
| Rare tabular figures | JetBrains Mono | 500 |

Inputs are 16px so a phone keyboard does not zoom the page.

## The world HUD (FiveM style)

- Place name, street, the Live dot and count, the minimap label and hints are text drawn straight onto the 3D view with a soft text shadow (`.ll-hud-text`, `.ll-hud-title`, `.ll-hud-sub`, `.ll-hud-chip`). No pills, cards or backgrounds behind them.
- Place names get two lines and are never cut to “Floor1 · Co…”.
- The minimap is frameless except for a thin white edge (`.ll-minimap__frame`).
- Chat lines float bottom-left and fade after about nine seconds (`.ll-chat-float`). Only the open chat input has a surface (`.ll-chat-input`).
- Toasts start to the right of the minimap and bounce in.

## Liquid glass buttons

Mic, chat, menu, the Sit / Enter / Watch / Play / DJ prompts, the emote sparkle, build and lamp controls use `.ll-glass` (also `.ll-surface`, `.ll-pill`):

- translucent white fill, a bright edge, an inner glow and a pink/lavender/blue refraction tint on the rim;
- a sheen layer (`::before`) clipped to the button's own radius;
- a press squish (`scale(1.07, 0.88)`) with the bouncy ease;
- `aria-pressed="true"` fills with the gradient.

Phones fake the glass with gradients only. `backdrop-filter` is used only on hover-capable fine pointers. Phones stay on the low graphics tier with a single OutputPass and no bloom.

## Sheets

- Light aurora sheets (`.ll-menu-sheet`, `.ll-paper`, sign-in `.ll-auth-card`) for menus and anything read up close: white with a soft pink/blue aurora.
- Night glass sheets (`.ll-popover`, `.ll-build-sheet`, `.ll-social-sheet`, `.ll-notice`) for in-world panels.
- Selected chips and tabs in both are converted to the gradient by shared CSS rules.

## Shape and motion

- Radius 18px for cards and sheets, 12px for small controls, fully round for HUD buttons.
- Ease `cubic-bezier(0.22, 1, 0.36, 1)` (`--ll-ease`); playful pops use `--ll-ease-bounce`.
- The loading screen (`BootScreen`) has drifting color blobs, a hopping mark, a striped gradient progress bar and rotating tips.
- `prefers-reduced-motion`, `prefers-reduced-transparency` and `prefers-contrast` turn off the motion, flatten the glass and strengthen edges.

## Landing page

`src/brand/LandingPage.tsx` with `src/brand/crew/`:

- Real CharacterCreator avatars walk in from the left and right edges, wave, smile and one gives a thumbs up. More full-body characters in different outfits and poses stand in the features and call-to-action sections.
- One shared WebGL renderer draws every slot through a fixed transparent canvas with per-slot scissor, built lazily with an IntersectionObserver and loaded on idle. Pixel ratio is capped (1.5 on touch, 1.75 otherwise).
- The rig has no wave, thumbs-up or expression clips, so poses are set procedurally on the arm, hand and finger bones, and a small smile shape is added to a landing-only copy of the body geometry. The game's avatars are not touched.
- Lite mode (`?crew=lite`, Save-Data, ≤2 GB device memory, or no WebGL) and the moment before 3D is ready show WebP stills from `public/brand/crew/`. `?dev=crew-posters` exposes `window.__LOFTLIFE_CREW__.snapshot()` to regenerate them.
- Reduced motion skips the entrance and holds poses still.

## Icons

Lucide, drawn at a 1.75 stroke through `svg.lucide` in CSS.

## Capture hooks

`?dev=capture-ui&shot=boot` holds the loading screen; `?dev=capture-ui&shot=prompt` shows a prompt. Same kind of hook as `?dev=capture-city` and `?dev=capture-interior`; not player-facing.
