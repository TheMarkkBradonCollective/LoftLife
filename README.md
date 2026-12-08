# LoftLife

A 3D social world: a modern American city around the **Main Hotel**, with a personal suite, a
third-person avatar, a grid-based furniture builder, and — as of this build — real accounts,
persistent characters, player-owned worlds, a server-authoritative economy and live multiplayer.

Built with React 19 + TypeScript + Three.js + Vite, and a small Node/Express + SQLite backend
using Node's built-in `node:sqlite` (no native modules, no paid services).

---

## Quick start

```bash
npm install

# API + realtime (:8787) and Vite dev server (:3000) together
npm run dev:full
```

Open <http://localhost:3000>, create an account, and you spawn in your furnished hotel suite.

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite only (no backend — the app falls back to offline mode) |
| `npm run server` | API + realtime gateway on `:8787`; also serves `dist/` if built |
| `npm run build` | Production build to `dist/` |
| `npm run assets:previews` | Render every procedural catalog preview PNG from its actual 3D model (`--force`, `--only=`, `--category=`) |
| `npm run assets:import` | Re-import the classified Kenney kits from `.cache/kenney` and regenerate the catalog |
| `npm run assets:kenney` | Render the imported models' previews from their shipped GLBs (`--force`, `--kit=`, `--limit=`) |
| `npm run assets:check` | Re-validate every procedural and imported preview against the model that produced it |
| `npm run assets:gallery` | Rebuild the searchable `public/asset-gallery.html` preview gallery |
| `npm run assets:upload` | Upload previews, GLBs, textures and manifests to R2 under `catalog/v1/` (needs `CATALOG_R2_BUCKET` + `CLOUDFLARE_API_TOKEN`; `-- --dry-run` lists what it would send) |
| `npm run db:seed` | Apply the catalog migration + generated seed to Neon (`--apply`, needs `DATABASE_URL`) |
| `npm run windows:start` | Run the Windows desktop shell against `LOFTLIFE_APP_URL` (see [desktop/windows](desktop/windows/README.md)) |
| `npm run windows:build` | Build the Windows NSIS installer with electron-builder (on Windows) |
| `npm test` | The integration/acceptance suite: HTTP API, permissions, Yuanzi/Tongbao banking, profile and social identity, parties, voice signalling, transit seats, character animation, city crowd, vehicle/character libraries, Cloudflare-issued identity, two-client city movement, 64-player capacity, the shipping Worker/Durable Object path, the catalog/preview pipeline, multi-storey build persistence, and the ten-level Meridian building/architecture gate |
| `npm run plans:render` | Regenerate the black-and-white architectural drawing set (`docs/architecture/`) from the shared building data |
| `npm run lint` | `tsc --noEmit` |

Catalog assets are generated, not hand-drawn: `shared/catalog/expansion.mjs` records the authored
items, `shared/catalog/kenney-library.mjs` records the imported Kenney library, and the renderers
produce each item's preview from its real Three.js model or shipped GLB into
`public/catalog-previews/`. See [docs/CATALOG-EXPANSION.md](docs/CATALOG-EXPANSION.md) and
[docs/KENNEY-ASSET-LIBRARY.md](docs/KENNEY-ASSET-LIBRARY.md).

### Environment variables

All optional; sensible defaults are used.

| Name | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8787` | API/realtime port |
| `LOFTLIFE_DATA_DIR` | `./data` | Where the SQLite database lives (git-ignored) |
| `LOFTLIFE_INSTANCE_CAPACITY` | `40` | Players per city instance before a new one opens |
| `LOFTLIFE_AUTH_RATE_MAX` | `12` | Auth attempts per minute per IP |
| `LOFTLIFE_API_URL` | `http://127.0.0.1:8787` | Dev proxy target for `/api` and `/ws` |
| `LOFTLIFE_SESSION_SECRET` | unset | Optional. HMAC key (≥ 32 chars) for tokens minted by the Cloudflare edge; must match the Worker's secret |
| `LOFTLIFE_FOUNDER_EMAILS` | unset | Required for platform administration. Comma-separated email addresses for Markk and Alijah; the Worker provisions both Founder accounts on the first admin bootstrap request using the shared temporary password and forces a password change at first login |
| `DATABASE_URL` | unset | Optional. Neon pooled connection string — read by the Cloudflare Worker, never by the game server |
| `GAME_ORIGIN` | `http://127.0.0.1:8787` | Optional. Where the Worker proxies `/api/*` and `/ws` |
| `VITE_ASSET_BASE_URL` | unset | Optional. Absolute R2/CDN root ending in `/catalog/v1`. Set for a production build to serve models and previews from R2 and keep them out of `dist/`; unset serves them from `public/` in dev and bundles them in `dist/` |

**No secrets or API keys are required for local play.** Passwords are hashed with scrypt, session
tokens are stored only as SHA-256 digests, and nothing sensitive belongs in source control.

### Production asset hosting (R2)

Development is unchanged: `public/catalog-previews/` and `public/models/kenney/` are served by Vite
as-is. A production build with `VITE_ASSET_BASE_URL` set does **not** copy those trees (about 112 MB)
into `dist/`; the client resolves every preview and GLB against the bucket instead. Without the
variable the build still works, but warns that it is bundling the binary assets.

```bash
# 1. Upload once, then again after any re-import (`npm run assets:import` + `assets:kenney`).
#    Credentials come from the environment only; nothing is committed.
export CATALOG_R2_BUCKET="loftlife-assets"
export CLOUDFLARE_API_TOKEN="<token with R2 write access>"
export CLOUDFLARE_ACCOUNT_ID="<account id, when the token spans accounts>"
npm run assets:upload -- --dry-run     # lists the objects and exits
npm run assets:upload                  # writes catalog/v1/models/..., catalog/v1/catalog-previews/..., catalog/v1/manifest/...

# 2. Point the build at the public bucket/CDN root. It must end in /catalog/v1.
VITE_ASSET_BASE_URL="https://assets.example.com/catalog/v1" npm run build
```

The bucket needs public read access (R2 → Settings → Public access, either the `r2.dev` URL or a
custom domain) and a CORS policy allowing `GET`/`HEAD` from the site origin, because the browser
loads GLBs and PNG textures from it:

```json
[{"AllowedOrigins":["https://app.example.com"],"AllowedMethods":["GET","HEAD"],"AllowedHeaders":["*"],"MaxAgeSeconds":86400}]
```

Exact object keys, the uploader's validation and the current status are in
[docs/KENNEY-ASSET-LIBRARY.md](docs/KENNEY-ASSET-LIBRARY.md#7-cloudflare-r2-storage).

### Optional: Cloudflare edge + Neon identity

The Worker in `src/cloudflare/worker.ts` can front the app: it serves `dist/`, handles
register/login/logout against Neon Postgres, and proxies the game API and realtime socket to the
Node server. The Node server trusts the Worker's signed token with the same secret.

```bash
npm run build
npx wrangler secret put DATABASE_URL                 # Neon pooled connection string
npx wrangler secret put LOFTLIFE_SESSION_SECRET      # same value as the Node env var
export LOFTLIFE_SESSION_SECRET="$(openssl rand -hex 32)"   # for the Node server
npx wrangler dev --local                             # verify locally first
```

Set `GAME_ORIGIN` in `wrangler.toml` to wherever the game server runs. Without `DATABASE_URL` the
edge answers auth requests with `503 unconfigured`; local email/password accounts on the Node server
keep working either way. See [ARCHITECTURE §8](docs/ARCHITECTURE.md) for the token format, ownership
split and the pieces that still need a live Neon sign-in test.

---

## Product vision

**LoftLife is a living 3D social gaming world.** Its guiding principles are:

- **Explore a world, not a lobby:** a coherent, believable city with districts, streets, landmarks,
  destinations and interiors designed to feel connected.
- **Play without forced roleplay:** players choose how to spend their time; roleplay is not required
  to enjoy the world.
- **Interact with the world:** visible objects and places should be evaluated for meaningful,
  consistent interactions rather than serving only as decoration.
- **Give every destination a purpose:** locations should offer something to explore, something to
  interact with, or something to do with other players.
- **Create and share:** customizable characters, personal spaces, buildable destinations and
  collaborative experiences are core gameplay, not side features.
- **Make multiplayer feel alive:** accurate presence, synchronized movement and interactions,
  proximity voice, parties and shared activities must work reliably across devices.

The design shorthand is **FiveM-inspired world immersion + HighRise-inspired social creativity +
LoftLife gameplay and interaction**. These are inspirations, not templates to copy.

See the new root [`plan.md`](plan.md) for the complete product vision, design rules, feature pillars,
known gaps, priorities and long-term roadmap. The more implementation-specific status remains in
[`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## What works right now

> Systems listed here exist in code. Per-requirement verification status is in
> [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md); the recovery sequence is in
> [docs/RECOVERY-PLAN.md](docs/RECOVERY-PLAN.md).

**Game (pre-existing, preserved)**
- Third-person and isometric camera, WASD + pointer-lock mouse look, sprint, jump, emotes, sitting.
- Grid-based room builder: **1,971 catalog items** — 73 original suite pieces, 271 authored
  expansion pieces, and 1,627 imported Kenney models (from 1,676 imported across 21 kits; 49 existing
  pieces now use imported visuals). Covers construction, residential, commercial, nightlife,
  specialty, events, outdoor, vehicles, buildings, roads, nature, food, retail, arcade and static
  character props — with a preview thumbnail rendered from that item's own model, search, category,
  art-style and themed-collection filters. **Up to four stacked storeys** with per-storey finishes, real slabs,
  walls and rooftop railings, stairs that move the avatar between floors, and storey-local
  collision (see [docs/BUILDING-MULTIFLOOR.md](docs/BUILDING-MULTIFLOOR.md)).
  Recolour/rotate/move/duplicate/delete, undo/redo, 5 floor finishes, 6 wall paints, 3 lighting moods,
  3 starter layouts. **Creator Asset Library**: 13 curated shelves, 33 asset families that swap
  variations in place, 38 named material finishes, an asset browser with search, interaction/style
  filters, lazy previews and a details pane, multi-select, grouping, align, scale, precision
  quarter-tile placement, free 15° rotation, six editable room themes, live multiplayer room sync
  and staff-only asset retirement/administration. See
  [docs/CREATOR-ASSET-LIBRARY.md](docs/CREATOR-ASSET-LIBRARY.md).
- Character studio: skin tones, 6 hairstyles, 4 tops, accessories, hair/outfit colours.
- **LoftLife Meridian**: the ten-level city resort, marketplace and residence that replaced the
  earlier casino hotel — a double-height arrival hall with reception, concierge, lounge, lobby bar,
  shops, garden terrace cafeteria, spa and back of house; the B1 Marketplace (fashion, beauty,
  home and living, food hall and metro concourse); a gaming hall with sky bar, VIP salons and a
  full entertainment hall (arcade, theatre, bowling, live stage); six residential gallery levels
  with **281 suites** (47 door slots per floor, 46 on Level 7 around housekeeping; the original
  301–311 … 801–811 are unchanged, suites run to 347/447/…/847, and 24 Garden Gallery rooms are
  reserved for guests); and a rooftop resort with a 36 × 20 m pool, decks, cabanas, pool bar and
  sky garden. Six lift banks, four stairs and two B1↔L1 escalators, keycard door terminals,
  numbered suite doors and resident greetings.   The 3D interiors, the architectural drawings, the suite plans and the map all read the same module (`shared/resort-architecture.mjs`). Every independently enterable space is also its own networked location: **483 shells** (`shared/meridian-shells.mjs`) with unique ids, configurable per-shell capacity, access rules, occupancy, scripts and an independent room design, all inside the one `city:main` instance. `npm run check:meridian-shells` validates the plan, the registry and the designs; see [docs/MERIDIAN-SHELLS.md](docs/MERIDIAN-SHELLS.md). **Current
  limitation:** the city exterior is still a 112.2 × 23.4 m three-wing composition while the
  interiors are planned at 212 × 144 m; resolving that footprint is decision gate G1 in the
  [recovery plan](docs/RECOVERY-PLAN.md). See
  [docs/MERIDIAN-BUILDING.md](docs/MERIDIAN-BUILDING.md), the black-and-white drawing set in
  [docs/architecture/](docs/architecture/README.md) and the interactive map in
  [docs/MAPS-NAVIGATION.md](docs/MAPS-NAVIGATION.md).
- Main City: a 725-block, 13-district world on the A–Z × 1st–30th grid — an eight-lane M Street
  boulevard, avenue/street/residential hierarchy, civic plaza, Central Park, entertainment and
  retail promenades, luxury waterfront, industrial yards and a three-block airport campus.
  Eleven walk-up destinations with interiors, street signals, a district-aware city map and
  walkable streets. The deterministic sidewalk crowd (50 agents on high quality) and the ambient
  traffic system are implemented and validated, but they are **not currently wired into the
  rendered city**; restoring them is Phase 7 of the [recovery plan](docs/RECOVERY-PLAN.md).
  Rideable LoftLine routes and the elevated metro remain part of the transit system. See
  [docs/CITY-MASTERPLAN.md](docs/CITY-MASTERPLAN.md) and
  [docs/CHARACTERS-NPCS-VEHICLES.md](docs/CHARACTERS-NPCS-VEHICLES.md).

**Online (added in this build)**
- Accounts, sessions, rate limiting; first account on a fresh database becomes admin.
- Persistent character, wardrobe ownership, suite decoration, inventory, wallet.
- Economy: **two physical currencies** — **Yuanzi** paper banknotes (元) and **Tongbao** coins
  (通), each with its own wallet balance and its own TG-Banking balance, ATM deposits and
  withdrawals, server-priced shops, daily rewards and player-to-player payments. Prices are
  quoted in one currency and paid from the matching wallet or bank balance; there is no exchange
  rate and no conversion between them. Every balance change is server-authoritative and the
  append-only ledger is the audit trail. MARKS is retired and survives only as frozen audit data;
  the migration and its open product decisions are documented in
  [docs/ECONOMY.md](docs/ECONOMY.md).
- **Age status (Trust & Safety)**: every account is **MINOR** (yellow `#FACC15`), **18+**
  (orange `#F97316`) or **21+** (blue `#3B82F6`), derived server-side from a reviewed date of
  birth. Unverified, pending, rejected, expired and revoked accounts are MINOR. The badge appears
  on profiles, player cards, voice lists, friends, messages, search, venue entry, events and the
  admin console; venue ratings are enforced by the server. See [docs/AGE-STATUS.md](docs/AGE-STATUS.md).
- **Profile and social identity**: a player dashboard with editable profile fields, VERIFIED
  identity (reviewed, never purchasable), membership, both currency balances drawn as real
  banknotes and coins, AURA reputation, PULSE activity, STREAKS lifetime connections and a full
  ACHIEVEMENTS system with staged progress. All scores are server-computed from real events; see
  [docs/PROFILE-IDENTITY.md](docs/PROFILE-IDENTITY.md).
- Furniture/wardrobe shop: **1,971 world assets** + 53 wardrobe pieces at shared-catalog prices,
  with transparent previews, search, category filters and a live per-item 3D inspector.
- Player-owned worlds: create, decorate, publish, five access modes
  (public / private / invite-only / friends-only / collaborative), collaborator build rights.
- Friends, friend requests, blocking, player search, city chat, direct messages, proximity chat
  with whisper (4 m) / say (14 m) / shout (35 m) ranges.
- Live multiplayer: server-authoritative presence, 10 Hz movement broadcast, one canonical
  `city:main` instance, and "join friend" travel between instances. Presence is scene-aware: floor
  and suite number are broadcast, so different floors and different suites never merge.
- Live appearance sync: saving an outfit/hair change re-broadcasts the authoritative profile to
  everyone in the instance without a reconnect. Overhead names are hidden by default; clicking or
  tapping a character opens a player card with profile, avatar preview, friend, message, join,
  mute/volume, report and block actions.
- **Parties**: create, invite, accept, kick, leave, cross-instance party chat, and "join leader".
- **Proximity voice**: opt-in WebRTC mesh, server-relayed SDP/ICE, audible only inside the
  whisper/talk/shout distance bands, with volume following distance. Voice Range (`R` cycles
  Off → Whisper → Talk → Shout) is separate from the microphone mode (`T`): push-to-talk,
  toggle-to-talk, voice activation with a sensitivity slider, open mic and push-to-mute. Settings →
  Audio & Voice holds the mode picker, sensitivity, permission status, input device and a live
  mic test; preferences save on-device offline and to the account when signed in.
- **Rideable transit**: six LoftLine routes (four buses, two elevated light-rail lines) with marked
  stops, plus a Central Station hub and 15 taxi destinations. Seats are assigned by the server,
  rider positions are server-authoritative, and passengers who board the same line share the tram.
- **Device-aware game HUD**: one cohesive interface built from `src/hud/`, composed for six
  presentations (mobile portrait/landscape, tablet portrait/landscape, desktop browser and the
  installed desktop app). Touch gets a single joystick, camera drag plus a Camera popover,
  contextual actions, sprint/jump/emote, voice and chat; desktop keeps keyboard/mouse and never
  mounts touch controls. A light central game menu holds Map, World, Inventory, Character,
  Social, Friends, Messages, Emotes, Settings and Leave world, and gameplay input is suppressed
  while it or the social sheet is open. Contextual actions, HUD states and safe-area layout are
  described in [docs/HUD-REDESIGN.md](docs/HUD-REDESIGN.md); runtime detection and device
  testing are in [docs/DEVICE-COMPATIBILITY.md](docs/DEVICE-COMPATIBILITY.md).
- **Player status HUD**: thin health/stamina/hunger/thirst bars fed by the real sprint and
  health state, a top-right voice chip that opens its panel downward (Open Mic, Push-to-Talk,
  Toggle-to-Talk, mute, whisper/normal/shout), a street minimap with heading, floor and zoom, and
  a vehicle cluster that stays hidden until a real vehicle exists. Every element is anchored,
  scalable and account-synced through a live-preview customizer with five presets and per-element
  accents. Hunger and thirst are live: they drain with time and exertion and are restored by
  real dining anchors (garden terrace counters, sky bar, rooftop pool bar), with no simulated
  values in between. See [docs/PLAYER-HUD.md](docs/PLAYER-HUD.md).
- **Avatar zoom**: `Z` (or the camera button) eases the camera toward the avatar and back to the
  exact previous distance and angle in both isometric and third-person views.
- Wardrobe studio locks unowned clothing with its server price; the 3D viewport is lazy-loaded so
  the sign-in wall no longer ships Three.js.
- **Imported 3D library**: 1,676 Kenney CC0 models across 21 classified kits (furniture, city,
  architecture, roads, vehicles, nature, food, retail, arcade, seasonal, industrial and static
  character props), stored as GLB + textures and loaded on demand through one cached GLTFLoader.
  1,676 previews are rendered from those exact GLBs, and the catalogue is searchable and filterable
  in the real build panel. The character library classifies 51 pedestrian/service/accessibility
  records, and the vehicle library groups 134 models (passenger, SUV/van, commercial, taxi, bus/rail,
  watercraft, karts and parts) with group filters and real previews. See
  [docs/KENNEY-ASSET-LIBRARY.md](docs/KENNEY-ASSET-LIBRARY.md) and
  [docs/CHARACTERS-NPCS-VEHICLES.md](docs/CHARACTERS-NPCS-VEHICLES.md).
- **Asset pipeline**: 1,434 procedural plus 1,676 imported transparent 512×512 PNG previews rendered
  offline from the same object the game places, with manifests tying item id → model signature →
  image hash.
  `npm test` fails if a preview is missing, opaque, off-centre, unlinked from its model, or priced
  differently on the server than in the catalog.
- Reports and admin moderation endpoints; audit log.

**Not implemented yet** (see [plan.md](plan.md) and
[docs/CATALOG-EXPANSION.md](docs/CATALOG-EXPANSION.md#known-limitations)): an expanded *clothing*
line (the wardrobe keeps its existing garments; new shoes/swimwear/outerwear need rig geometry and
character-rendered previews), mitred geometry for curved/angled wall corners, animated stair
traversal and elevator/escalator motion, per-storey presence for visitors, custom uploaded assets,
the Unity 6 Windows/Android clients, server-side collision re-simulation, an earned-income loop, and
CI/load testing. R2 upload and the Neon migration/seed are implemented as guarded scripts but were
**not applied** here — this environment has no `DATABASE_URL`, R2 bucket or Cloudflare token; the
blockers and commands are in [docs/CATALOG-EXPANSION.md](docs/CATALOG-EXPANSION.md#storage-pipeline).

---

## Layout

```
server/            API + realtime (plain ESM JavaScript, no build step)
  db.mjs           SQLite schema, transactions, audit log
  auth.mjs         scrypt passwords, sessions, rate limiting
  economy.mjs      wallets, ledger, TG-Banking, cash/ATMs, shops, daily reward
  worlds.mjs       suites + player worlds, access rules, collaborators
  social.mjs       profiles, friends, blocks, chat, reports
  parties.mjs      in-memory party object, invites, membership
  transit.mjs      server-owned LoftLine routes, vehicles and seats
  realtime.mjs     WebSocket gateway, city instances, presence, chat, party, voice, transit
  index.mjs        Express app, routes, static hosting, error handling
  test/            integration tests (node:test)
  starter.mjs      furnished starter suite for new accounts
src/
  net/api.ts       typed HTTP client
  net/realtime.ts  reconnecting WebSocket client
  net/voice.ts     WebRTC proximity voice with push-to-talk
  session.tsx      account state, sync, presence, chat, party, voice, transit (React context)
  hud/             game interface: layouts (touch/desktop), joystick, actions, top HUD,
                   central menu, social sheet, editing panel, design primitives
  components/      AuthGate, 3D viewport, world menu, shop/worlds/settings modals
  game/            city layout, hotel/world builders, furniture, avatar rig, transit, audio
shared/            pure rules shared by server and client (device detection, HUD presentation)
shared/catalog/    expansion.mjs (authored catalog), kenney-library.mjs (generated import),
                   kenney-replacements.mjs, preview manifests
shared/kenney/     GLB reader and full PNG decoder used by the import/preview pipeline
public/models/     kenney/<kit>/ GLB models + Textures (dev-served; uploaded to R2, excluded from production dist)
scripts/           render-catalog-previews.mjs, import-kenney-library.mjs,
                   render-kenney-previews.mjs, export-catalog-sql.mjs, lib/ (PNG codec, CPU
                   renderer, headless DOM shim)
migrations/        Postgres/Neon schema, incl. 0009 catalog metadata + generated seed
docs/              AUDIT.md, ARCHITECTURE.md, CATALOG-EXPANSION.md, ROADMAP.md, HUD-REDESIGN.md,
                   PLAYER-HUD.md
```

## Documentation

- [docs/DISCORD-INTEGRATION.md](docs/DISCORD-INTEGRATION.md) — the official Discord community
  and the account bridge: eight-role hierarchy, channel layout, linking, role sync, private
  tickets and reports, approved announcements, security, audit and the verification checklist.
- [docs/CREATOR-ASSET-LIBRARY.md](docs/CREATOR-ASSET-LIBRARY.md) — the creator system: shelves,
  variation families, material finishes, placement tools, room themes, server-validated
  customization, live room sync, admin asset management, verification and limitations.
- [docs/INTERACTIONS.md](docs/INTERACTIONS.md) — the universal click-to-interact standard:
  controls, interaction registry, approach/occupancy rules, seating, doors and how to add an object.
- [docs/CITY-MASTERPLAN.md](docs/CITY-MASTERPLAN.md) — the city's districts, street hierarchy,
  destination register, transit network, implementation and validation record.
- [docs/AGE-STATUS.md](docs/AGE-STATUS.md) — the official MINOR / 18+ / 21+ badges, the
  verification lifecycle and every place venue access is enforced.
- [docs/PROFILE-IDENTITY.md](docs/PROFILE-IDENTITY.md) — the profile dashboard and the AURA,
  PULSE, STREAKS, VERIFIED and ACHIEVEMENTS systems, their limits and their tests.
- [docs/AUDIT.md](docs/AUDIT.md) — honest audit of the codebase as found, plus the work done.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — server design, data model, realtime protocol,
  hosting and costs, and the path to Unity.
- [docs/HUD-REDESIGN.md](docs/HUD-REDESIGN.md) — HUD systems, states, the six device layouts,
  screenshots and the verification report.
- [docs/PLAYER-HUD.md](docs/PLAYER-HUD.md) — player status, voice, minimap and vehicle HUD:
  data sources, module interfaces, account storage, customization, mobile layout and verification.
- [docs/DEVICE-COMPATIBILITY.md](docs/DEVICE-COMPATIBILITY.md) — runtime/input matrix, HUD rules,
  mobile renderer budget and the device test report.
- [docs/PLATFORM-COMPATIBILITY.md](docs/PLATFORM-COMPATIBILITY.md) — the platform module: supported
  platforms, Windows app, Android/PWA, responsive rules, graphics profiles, performance, audio,
  accessibility, testing procedures and results.
- [docs/MERIDIAN-SHELLS.md](docs/MERIDIAN-SHELLS.md) — the 483 independently networked Meridian
  locations: ids, capacity, access, transitions, presence, scripts and per-room design.
- [docs/BUILDING-MULTIFLOOR.md](docs/BUILDING-MULTIFLOOR.md) — storey model, editor controls,
  stairs and movement, persistence/Worker parity, wall joining and limits.
- [plan.md](plan.md) — living status table: shipped, blocked storage, clothing expansion next.
- [docs/CATALOG-EXPANSION.md](docs/CATALOG-EXPANSION.md) — the authored catalog, model kinds,
  preview-rendering pipeline, database/storage changes, verification and known limitations.
- [docs/KENNEY-ASSET-LIBRARY.md](docs/KENNEY-ASSET-LIBRARY.md) — the imported 1,676-model Kenney
  library: kit classification and exclusions, catalog metadata, preview provenance, runtime loader,
  replacements, R2 layout, character/animation audit, verification and limitations.
- [docs/CHARACTERS-NPCS-VEHICLES.md](docs/CHARACTERS-NPCS-VEHICLES.md) — character/avatar separation,
  the 13-state animation foundation, city crowd behaviour and LOD, vehicle groups, in-world traffic
  and transit, performance and verification.
- [docs/ROADMAP.md](docs/ROADMAP.md) — phased plan with current status.
- [docs/MULTIPLAYER-VALIDATION.md](docs/MULTIPLAYER-VALIDATION.md) — multiplayer and
  production validation: what the automated checks prove, what still needs a deployed run.
- [docs/MULTIPLAYER-SOCIAL-OVERHAUL.md](docs/MULTIPLAYER-SOCIAL-OVERHAUL.md) — the presence,
  scene, appearance-sync, voice-boundary, player-card and social-system design, with the test record
  and remaining limitations.
