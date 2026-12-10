# LoftLife → FRIENDR brand migration audit

This is the record of the identity transition. It states what changed, what was
kept on purpose, why, and what still needs a coordinated move. The identity
system itself is in [BRAND.md](./BRAND.md).

- **Old name:** LoftLife
- **New name:** FRIENDR · *Our world. Our people.*
- **Scope:** identity, presentation, terminology, assets, documentation.
- **Not in scope:** game logic, world geometry, accounts, economy, multiplayer,
  persistence, database schema, deployment targets.

---

## 1. What changed

### Application identity

| Surface | Change |
| --- | --- |
| Browser title and description | `FRIENDR — Our world. Our people.`, new description, Open Graph and Twitter card set |
| Social card | `public/brand/og-image.png` drawn from the identity board (1200 × 630) |
| Favicon | `public/icons/favicon.ico` plus 32 px PNG and SVG |
| PWA manifest | `name: FRIENDR`, `short_name: friendr`, white theme and background, new icon set with maskable icon |
| PWA cache | prefix `friendr-pwa-`, cache version bumped to `v5`, app shell points at the new icons |
| Apple install | `apple-mobile-web-app-title: friendr`, white status bar, new touch icon |
| Boot / loading screen | symbol, gradient wordmark and the slogan |
| Landing page | FRIENDR Meridian copy, slogan under the hero heading and in the footer |
| Platform shell | gradient wordmark and symbol in the header and sidebar |
| Window/document metadata | `metadata.json`, `package.json` name, Electron window title |
| Android / desktop shell | visible product name FRIENDR; bridge identifiers unchanged (see §3) |

### Product copy

`LoftLife` → `FRIENDR` everywhere it was read by a person: headings, buttons,
labels, aria labels, toasts, hints, error messages, console tags, API error
texts, notification titles and bodies, Discord-link instructions, ledger and
achievement labels, shop and wardrobe copy, admin console copy.

Brand-derived world names follow the same rule:

| Old | New |
| --- | --- |
| LoftLife Meridian | FRIENDR Meridian |
| LoftLife Threads | FRIENDR Threads |
| LoftLife Salon / Shops / Plaza / Tower | FRIENDR Salon / Shops / Plaza / Tower |
| LoftLife Central Station | FRIENDR Central Station |
| LoftLine | FRIENDR Line |
| LoftLife Intercity / LoftLife Air | FRIENDR Intercity / FRIENDR Air |
| "Lofters" (the community cast) | "the FRIENDR crew" / "the crew" |

In-world signage was renamed with the world names, not with placeholder art:
clothing store front, atrium wall lettering, airport shuttle livery text, rail
platform sign, lift panels, architecture drawing stamps and suite plans.

"Loft" as a **room type** stays: it is a place in the world, not the brand.

### Colour and type

- Brand accents moved to the board palette: pink `#F8A5C2`, blue `#7ECBE3`,
  lavender `#C9B6D9`, dark `#2D2D2D`, white `#FFFFFF`.
- Every former accent literal (`#f472b6`, `#38bdf8`, `#a78bfa`, `#ec4899`,
  `#7c3aed`, `#5b21b6` and their `rgba()` forms) was replaced across CSS, Three.js
  materials and SVG files.
- Light surfaces (menus, sign-in, boot, landing) are white with the brand aurora.
  Dark game surfaces keep neutral night tokens for HUD legibility; those are UI
  neutrals, not brand colours.
- Typography is unchanged: Quicksand for the wordmark, Fraunces for display,
  Plus Jakarta Sans for the interface.

### Assets

New central set under `public/brand/` and `public/icons/`:

```
public/brand/friendr-symbol.svg              colour symbol
public/brand/friendr-symbol-mono-dark.svg    mono, light backgrounds
public/brand/friendr-symbol-mono-light.svg   mono, dark backgrounds
public/brand/friendr-wordmark.svg            gradient wordmark + slogan
public/brand/friendr-wordmark-dark.svg       dark wordmark
public/brand/friendr-wordmark-light.svg      white wordmark
public/brand/friendr-logo-light.svg          horizontal lockup, colour
public/brand/friendr-logo-dark.svg           horizontal lockup, dark
public/brand/friendr-logo-white.svg          horizontal lockup, white
public/brand/friendr-symbol.png              transparent raster mark
public/brand/friendr-app-icon-1024.png       app icon
public/brand/friendr-app-icon-1024-dark.png  dark app icon
public/brand/og-image.png                    social card
public/icons/friendr-{32,48,192,512}.png     icons
public/icons/friendr-{192,512}.svg           vector icons
public/icons/friendr-maskable-{180,512}.png  maskable icons
public/icons/apple-touch-icon.png            iOS icon
public/icons/favicon.ico                     favicon
```

Retired assets were **deleted**, not left beside the new ones:
`public/icons/loftlife-*`, `public/brand/loftlife-mark.svg`,
`public/brand/loftlife-mark.png`, `scripts/generate-brand-icons.py` and the old
mark review page `docs/brand/logo-review.html`.

The set is generated, never hand-edited:

```bash
npm run brand:assets   # scripts/generate-brand-assets.py
npm run brand:check    # assets, manifest/HTML references, palette, retired files
```

The wordmark is written as real glyph outlines (fonttools + the committed
Quicksand Bold file), so the SVGs do not depend on an installed font.

### Interfaces in code

`src/brand/Mark.tsx` now exports `FriendrMark`, `FriendrWordmark`,
`FriendrLockup` and `FriendrSlogan`, in colour, dark and white cuts. The old
`LoftMark` / `LoftWordmark` names are gone from the codebase.

### Documentation and tooling

- `README.md` retitled and rebranded, with a short Branding section.
- 60 docs, `plan.md`, `plan/README.md`, `LICENSES.md` and the Discord guides
  rebranded in prose.
- Generated documentation regenerated: `docs/architecture/**` (drawing stamps)
  and `docs/meridian-shells.json`.
- CI workflow display name is "FRIENDR checks" and now runs `npm run brand:check`.
- `scripts/` prose, console labels and generated headers rebranded.

---

## 2. Verification

| Check | Result |
| --- | --- |
| `npm run lint` (`tsc --noEmit`) | pass |
| `npm run build` (Vite production build) | pass |
| `npm test` (integration/acceptance suite) | **651 pass, 0 fail** |
| `npm run check:docs` | pass (16 current documents agree) |
| `npm run brand:check` | pass (21 assets, palette, references) |
| `npm run check:hotel`, `check:interiors`, `check:worlds`, `check:character`, `check:cast`, `check:creator`, `check:meridian-shells`, `check:elevators` | pass |
| `npm run check:city`, `check:transit` | **scripts do not exist in `package.json`** — pre-existing gap, not caused by the rebrand (their sources are in `archive/map-data-2026-12-10/`) |
| Landing page, sign-in, dashboard, in-game HUD | rendered and captured: `docs/screenshots/friendr-{landing,signin,dashboard,game-hud}.png` |
| Multiplayer presence in the running build | HUD showed `Live 1`, `Saved` and the suite at `Suite 402 · 1/8` |

Two tests assert brand facts and were updated with the brand, not loosened:
`server/test/platform-compatibility.test.mjs` (manifest name and colours) and
`scripts/elevators/tests/elevator-system.test.mjs` (lift panel brand name).
Discord bot tests assert role names that stay legacy, so they were not changed
for the brand.

---

## 3. Identifiers kept on purpose

These are compatibility contracts. Changing them silently would break stored
player data, live deployments or installed apps.

| Identifier | Where | Why it stays | What a rename needs |
| --- | --- | --- | --- |
| `LOFTLIFE_*` env vars (`SESSION_SECRET`, `DATA_DIR`, `INSTANCE_CAPACITY`, `AUTH_RATE_MAX`, `API_URL`, `FOUNDER_EMAILS`, `APP_URL`, `API_SECRET`, `WORLD_ACCESS`, `BETA_TESTERS`) | server, Worker, scripts, desktop | Same value must exist on the Worker and the Node server; a rename is a coordinated deploy | Add new names, read both for one release, then retire the old ones |
| Worker name `loftlife` (`wrangler.toml`) | Cloudflare | Renaming creates a new Worker and detaches routes, domains, secrets and the Durable Object namespace | New Worker + route/secret migration + DNS cutover |
| Durable Object class `LoftLifeRealtime` and migration tag `v1` | `wrangler.toml`, `src/cloudflare/worker.ts`, `src/cloudflare/realtime.ts` | Persisted class name; the export is part of the deployed bundle | Durable Object class migration plus an export rename |
| R2 bucket `loftlife-assets` and keys `catalog/v1/models/loftlife-*` | scripts, docs, manifests | Published object keys are cache/CDN addresses | Copy objects to new keys, then repoint `VITE_ASSET_BASE_URL` |
| Model paths `public/models/loftlife-cast/`, `public/models/loftlife-creator/` | app, import scripts, manifests | GLB manifest files reference these paths and are validated by `check:cast` / `check:creator` | Move files, update manifests, re-run both checks |
| Storage keys `loftlife_*`, `loftlife.*`, `__loftlife*`, `__LOFTLIFE_*` | client, capture scripts | Existing devices hold saves and layout preferences under these keys | Read old key, write new key, keep a one-release shim |
| Android / iOS / desktop bridges `LoftLifeAndroid`, `LoftLifeAndroidApp`, `LoftLifeIOSApp`, `LoftLifeDesktop(App)` | `src/game/platform.ts`, `src/App.tsx`, `shared/device-platform.mjs` | Injected by the native shells; the APK and Electron app in the wild use these names | Ship a native release that defines both names, then drop the old |
| Electron `appId world.loftlife.desktop`, config file `loftlife.json`, partition `persist:loftlife` | `desktop/windows/` | App identity for install/update; session and config continuity | New appId only with a signed installer that migrates settings |
| Discord role prefix `LoftLife | ` and the eight role names | `shared/staff-permissions.mjs`, `discord-bot/lib/roles.mjs` | Live guild roles; renaming desyncs existing members and role lookups | Rename roles in the guild, update the prefix, run `/update` once |
| `EMBED_MARKER = 'LoftLife Server Setup'`, `ROOM_TOPIC_PREFIX = 'LoftLife Temp Room'` | `discord-bot/lib/embeds.mjs`, `rooms.mjs` | Bot recognises its own messages and temp rooms by these strings | One-time guild reconcile, then change both constants |
| Catalog theme id `theme_loftlife_signature` | `shared/catalog/expansion.mjs`, saved room designs | Stored in player room designs | Keep the id, add a display label (display label is already FRIENDR) |
| SQL schema, table/column names, seeded rows | `migrations/` | Database contract | Not needed for branding |
| Avatar mesh names `LoftLife_*` | `src/game/characterCreatorAvatar.ts`, `src/brand/crew/crewStage.ts` | The crew stage finds the body by this mesh name | Rename the constant in both files together |
| Internal names `Lofter` type, `LOFTER_ROWS`, `LoftMark`-era CSS `ll-*` | `src/brand/`, `src/index.css` | Pure code identifiers, no user visibility | Optional tidy-up only |

None of these is visible as branding to a player. Each is documented in the
code where it appears.

---

## 4. Remaining references

A repository search for `LoftLife|LOFTLIFE|LoftLine|Lofter` (excluding
`archive/`, `node_modules/`, `dist/` and lockfiles) returns 597 lines. Every one
falls into one of these groups:

1. **Identifiers from §3** — env vars, the Durable Object, storage keys, bridges,
   R2 keys, model paths, Discord role names, test fixtures.
2. **Frozen history** — `archive/map-data-2026-12-10/` is a dated snapshot and is
   not touched.
3. **Third-party authoring tools** — `tools/cast-generator/`, `tools/creator-generator/`
   read model folders named `loftlife-*`; their prose is internal and matches the
   paths.
4. **Old screenshots** in `docs/screenshots/runtime-*.png` show the retired name.
   They are historical captures, not active brand assets; the new captures are
   `friendr-*.png`.

No user-facing application string, document title or shipped image reference in
the active app still says LoftLife.

---

## 5. Outstanding migration requirements

These are real, known, and not done. They need a coordinated move outside a
single code change.

1. **Crew merch illustrations.** Five lineup cutouts
   (`public/brand/lofters/{camila,dante,dre,luca,priya}.webp`) have the retired
   wordmark printed on the clothing. They are raster art: in-place retouching
   looked worse than the original, so they were left intact. **Re-render these
   five illustrations from the source art** with the FRIENDR mark. Until then,
   the landing page gallery still shows the old print at small size.
2. **Discord guild identity.** Role prefix, role names, setup embed marker and
   temp-room topic prefix stay `LoftLife` until the live guild is renamed and the
   bot reconciles once.
3. **Native shells.** The Android APK is not in this repository. Its bridge
   names, package id and store listing must be updated in that project and
   shipped before the web bridge names can change.
4. **Desktop app.** Visible name and installer artefact are FRIENDR; `appId`,
   config filename and session partition stay legacy until a signed installer
   can migrate them.
5. **Cloudflare and R2 identifiers.** Worker name, Durable Object class, secret
   names and the R2 bucket name stay. See §3 for the required sequence.
6. **Environment variable rename.** Do it as an alias release, not a
   search-and-replace.
7. **CI gap (pre-existing).** `check:city` and `check:transit` are referenced by
   the workflow but are not defined; their scripts live in `archive/`. Restore or
   remove those steps.
8. **Stored values.** Existing devices, saved room designs and the catalog seed
   keep their legacy ids by design. No database migration was added for branding.

---

## 6. What did not change

Confirmed by the test suite and a running build:

- accounts, authentication, sessions, rate limiting
- characters, avatars, wardrobe ownership, outfits
- suites, room layouts, furniture placement, creator library
- Meridian building architecture, floors, shells, doors, lifts
- marketplace, shops, inventory, both currencies and the ledger
- friends, messages, parties, presence, proximity voice, transit
- Cloudflare Worker, Durable Objects, Neon schema, realtime protocol
- map geometry, room geometry and floor plans (only painted signage text changed)
