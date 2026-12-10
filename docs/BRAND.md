# FRIENDR brand identity

**FRIENDR** is the official name of the virtual social world that was built as LoftLife.
The game, its systems and its world are unchanged. The identity is new.

**Slogan:** Our world. Our people.

This page is the single reference for the brand. If a screen, asset or document
disagrees with it, the screen is wrong.

---

## 1. The marks

### Symbol

Two overlapping circles: two people, different, meeting in the middle. The blend
in the intersection (lavender) is the space where connection happens.

- Left circle: pink `#F8A5C2`
- Right circle: blue `#7ECBE3`
- Intersection: lavender `#C9B6D9`

The symbol works from 16 px (favicon) to billboard size. Do not add a third
circle, an outline, a shadow or a gradient inside the symbol.

### Wordmark

Lowercase **friendr** in Quicksand Bold with the horizontal gradient
pink → lavender → blue. The gradient runs across the word, never per letter.

The wordmark is drawn from real glyph outlines in the shipped SVG files, so it
never depends on a font being installed.

### Official lockup

Symbol to the left, wordmark to the right, with the slogan underneath the
wordmark. Clear space around the lockup is at least the height of the left
circle's radius divided by four.

### Variants

| Variant | File | Use |
| --- | --- | --- |
| Colour symbol | `public/brand/friendr-symbol.svg` | default, on white or light |
| Symbol, monochrome dark | `public/brand/friendr-symbol-mono-dark.svg` | print, one-colour, on light |
| Symbol, monochrome white | `public/brand/friendr-symbol-mono-light.svg` | on dark or photography |
| Gradient wordmark | `public/brand/friendr-wordmark.svg` | on white |
| Dark wordmark | `public/brand/friendr-wordmark-dark.svg` | one-colour on light |
| White wordmark | `public/brand/friendr-wordmark-light.svg` | on dark |
| Lockup, colour | `public/brand/friendr-logo-light.svg` | default lockup |
| Lockup, dark | `public/brand/friendr-logo-dark.svg` | one-colour on light |
| Lockup, white | `public/brand/friendr-logo-white.svg` | on dark |
| Transparent raster mark | `public/brand/friendr-symbol.png` | documents, decks |
| App icon | `public/brand/friendr-app-icon-1024.png` | stores, desktop app |
| Social card | `public/brand/og-image.png` | link previews, 1200 × 630 |

Monochrome cuts draw the intersection as an outline in the background colour.
That keeps the "two people meeting" read without a second ink.

### In the product

`src/brand/Mark.tsx` exports the components every screen uses:

- `<FriendrMark size variant />` — the symbol
- `<FriendrWordmark variant />` — the wordmark (`gradient`, `dark`, `light`)
- `<FriendrLockup size slogan />` — symbol plus wordmark
- `<FriendrSlogan />` — the slogan line

Never paste a raster logo into a screen. Use the components, so the mark scales
and stays in step with the palette.

---

## 2. Colour

| Token | Hex | Role |
| --- | --- | --- |
| Pink | `#F8A5C2` | primary accent, left circle |
| Blue | `#7ECBE3` | secondary accent, right circle |
| Lavender | `#C9B6D9` | connection, intersection, quiet borders |
| Dark | `#2D2D2D` | type and mono marks on light |
| White | `#FFFFFF` | surfaces, type on dark |

CSS custom properties live at the top of `src/index.css` (`--pink`, `--blue`,
`--lav`, `--dark`). Their soft tints (`--pink-s`, `--lav-s`, `--blue-s`) are the
only permitted variations.

The game HUD and the 3D world keep their own night surfaces so text stays
legible over gameplay. Those surfaces are UI neutrals, not brand colours.

No other colour is added for decoration. Status colours (success, warning,
danger) stay semantic and separate from the brand.

---

## 3. Typography

- **Wordmark:** Quicksand Bold, lowercase, tight tracking.
- **Display and headings:** Fraunces (existing display face).
- **Interface:** Plus Jakarta Sans.

Both faces ship with the app through Fontsource. No new fonts are introduced by
the rebrand.

---

## 4. Voice

The slogan sets the tone: warm, direct, social, never childish.

- Say "FRIENDR" in prose, "friendr" only inside the wordmark.
- Short active sentences. Name the place, name the people, name the action.
- No roleplay instructions, no shouty capitals, no exclamation marks in system copy.
- Error messages state what happened and what to do next.

---

## 5. Applications

| Surface | Where |
| --- | --- |
| Browser title, description, social card | `index.html` |
| PWA name, colours, icons | `public/manifest.webmanifest` |
| PWA cache and app shell | `public/sw.js` |
| Favicon and app icons | `public/icons/friendr-*`, `apple-touch-icon.png`, `favicon.ico` |
| Boot and loading screen | `src/brand/BootScreen.tsx` |
| Landing page | `src/brand/LandingPage.tsx` |
| Platform shell and sidebar | `src/platform/PlatformLayout.tsx` |
| In-game HUD identity | `src/hud/TopHud.tsx` |
| In-world signage | `src/game/` builders, `shared/` labels |
| Desktop app | `desktop/windows/` |
| Discord community | `discord-bot/` |

---

## 6. Rules

Do:

- Use white and light interfaces with the pink/blue gradient as the accent.
- Keep clear space around the mark.
- Use the monochrome cut on a single-colour or photographic background.
- Use the slogan verbatim: **Our world. Our people.** (capital O, full stops).

Do not:

- Recolour, rotate, outline, embolden or add effects to the mark.
- Place the gradient wordmark on a busy photo; use the white or dark cut.
- Stretch the symbol or change the circle overlap.
- Bring back a former name, a placeholder logo or a third accent colour.
- Add generic game-UI chrome in the brand's name.

---

## 7. Regenerating the assets

The whole asset set is generated, never hand-edited:

```bash
npm run brand:assets   # writes public/brand + public/icons
npm run brand:check    # asserts every asset, reference and colour
```

`npm run brand:assets` needs Python 3 with Pillow and fonttools, and the
committed Quicksand Bold font at `scripts/.brand-fonts/Quicksand-Bold.ttf`
(SIL Open Font License, see `LICENSES.md`). The generator is
`scripts/generate-brand-assets.py`. Edit the generator, not the SVGs.
