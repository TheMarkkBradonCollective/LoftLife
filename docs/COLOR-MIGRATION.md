# Legacy colour migration

**Status:** Phase 2C/2D audit complete, 7 December 2026. The ratchet baseline is **223 raw hex
values** in `src/components`, `src/hud`, `src/brand` and `src/platform`, down from 305 at the start
of Phase 2C. The remaining values are almost entirely artwork and data palettes, not UI chrome.
Phase 3 does not start until the Phase 2 exit criteria pass.

`npm run check:ui` is the authority. It fails if any file grows its recorded count, and its total
may only fall after a real migration. `scripts/ui-baseline.json` records both the total and the
per-file counts.

## What changed in Phase 2C/2D

| Area | Result |
| --- | --- |
| Overlay shells | Remaining modal overlays now use `Dialog`; their own scrims, close buttons and z-indexes are gone |
| Menus | `WorldMenu` deleted; one `GameMenu` owns map, world, manage, controls and leave |
| UI chrome | Old ink/panel/success values replaced with `--ll-ink`, `--ll-panel`, `--ll-cream`, `--ll-ok` and `--ll-ok-on-night` |
| New debt | Zero new raw hex was introduced by the migrations |

The 82 values removed in this pass were chrome and one-off UI colours, not the intentional game
art palettes below.

## Remaining values by domain

| Domain | Files | Values | What they are | Destination |
| --- | --- | ---: | --- | --- |
| Character and avatar art | `brand/crew/crewData.ts` 45, `AvatarModal` 22, `platform/AvatarFigure` 10, `CreatorPanel` 7, `platform/RoomPreview` 5 | 89 | Skin, hair, fabric, makeup and preview-scene colours | `src/brand/palette/character.ts` as typed data |
| Map and plan drawing | `buildingMapDraw` 25, `cityMapDraw` 22, `buildingPlanDraw` 17, `CityMapModal` 12, `BuildingDirectoryModal` 7, `BuildingMapModal` 5 | 88 | Canvas plates, room fills, markers, routes and legends | `src/hud/mapPalette.ts`, with CSS tokens for DOM markers |
| Build materials | `WorldStudio` 18, `CreatorStudio` 3 | 21 | Wood, brick, stucco and approved material swatches | `src/game/materials.ts`, shared by studio and build UI |
| Scene and vitals | `RoomViewport` 7, `VitalsHud` 4 | 11 | Scene lighting and health/stamina/hunger/thirst tones | `src/game/palette.ts`; vitals tones become named constants |
| Brand and platform | `Mark` 3, `platform/ui` 3, `MessagesPage` 2, `PlatformLayout` 1, `ProfilePage` 1, `SettingsPage` 1, `cards` 1 | 12 | Mark geometry and one-off platform accents | Mark palette in `src/brand`; platform one-offs to tokens |
| Commerce data | `ShopModal` 2 | 2 | Default outfit colour fallback | `OUTFIT_COLORS` already owns the real palette; remove the literal fallback |

The map and avatar numbers are concentrated in drawing modules. They are legitimate domain colours,
not a second UI language, and must not be replaced with semantic chrome tokens whose meaning does
not fit (a suite fill is not “warning”, and hair is not “brand”).

## Migration sequence

1. **Character palette (89).** Add a typed palette module with named skin, hair, eye, fabric and
   makeup groups. Move `crewData`, `AvatarModal`, `AvatarFigure`, `CreatorPanel` and `RoomPreview`
   to it in one change. The module is the single allowlisted art file; every consumer becomes
   hex-free.
2. **Map palette (88).** Split the canvas palette from DOM chrome. Expose typed colours for plate,
   circulation, suite, service, outdoor, amenity, route and marker; use CSS variables for the
   legend dots and route lines in `CityMapModal`, `BuildingMapModal` and `BuildingDirectoryModal`.
3. **Materials (21).** Centralise the approved wood/brick/stucco swatches with their labels and
   preview colours. `WorldStudio` and `CreatorStudio` read the same list, so a material cannot
   drift between build and preview.
4. **Scene and vitals (11).** Move lighting and vitals tones to named constants. Vitals colours are
   data, not error states; keep `--ll-danger` for actual errors.
5. **Brand and platform (12), commerce fallback (2).** Move the mark's colours into its own module.
   Replace the remaining platform one-offs with existing tokens. Remove the shop's literal fallback
   and read the first `OUTFIT_COLORS` entry.

After each step, run `npm run check:ui -- --update` **only after the migration is complete**, and
confirm the total fell. The gate must never be updated to accommodate new debt.

## Rules for new work

- No new raw hex in `src/components`, `src/hud`, `src/brand` or `src/platform`.
- UI chrome uses semantic CSS tokens: `--ll-ink`, `--ll-panel`, `--ll-cream`, `--ll-brand`,
  `--ll-ok`, `--ll-ok-on-night`, `--ll-warn`, `--ll-danger`, `--ll-live`.
- Artwork may use a typed palette module, never inline hex in a component.
- State colour is semantic: green is live/success, amber is warning, red is destructive. Brand
  pink/lavender/blue is never an error colour.
- Canvas colours use the same named palette as the DOM legend for that map; do not keep two lists.

## Honest remaining limits

- Contrast was reviewed visually on the migrated surfaces, not measured with a colour meter across
  every canvas label.
- The map and avatar palettes were not converted in this pass; 223 values remain by design and are
  recorded, not hidden.
- HUD-specific sheets (`SocialPanel`, `BuildPanel`, `MediaPanel`, `HudCustomizer`) are persistent
  HUD surfaces rather than modal overlays. They use the HUD glass language and remain in the HUD
  pass; they are not counted as unmigrated dialogs.
