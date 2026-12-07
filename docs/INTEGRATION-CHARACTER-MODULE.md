# Character module — integration contract

Everything another LoftLife module needs in order to talk to the character and
appearance system: HTTP routes, realtime messages, storage, shared contracts,
configuration, permissions and known limits. Two authorities implement the same
contract: the Node gateway (`server/`) and the Cloudflare Worker + Durable
Object (`src/cloudflare/`).

## 1. HTTP API

Both authorities expose the same paths. `auth` means a signed-in session token;
guests are rejected with `401`.

| Method | Path | Auth | Request | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/auth/me` | yes | — | `{user, profile, wallet, bank, inventory, outfits, suite}` |
| GET | `/api/profile` | yes | — | `{userId, handle, displayName, avatar, bio, voice, createdAt, updatedAt}` |
| GET | `/api/profile/:handle` | optional | — | public profile minus private fields; `403` when the viewer is blocked |
| PATCH | `/api/profile` | yes | `{avatar?, displayName?, bio?, voice?}` | profile view |
| POST | `/api/character/makeover` | yes | `{avatar, idempotencyKey}` | `{profile, wallet, charged, duplicate, changed}` |
| GET | `/api/outfits` | yes | — | `[{id, name, config, createdAt}]` |
| POST | `/api/outfits` | yes | `{name, config}` | saved outfit |
| PATCH | `/api/outfits/:id` | yes | `{name}` | renamed outfit (`404` when another account owns it) |
| DELETE | `/api/outfits/:id` | yes | — | `{deleted: true, id}` |
| GET | `/api/shop` | no | — | `{furniture, clothing, general}` |
| GET | `/api/inventory` | yes | — | `[{kind, catalogId, qty, acquiredAt}]` |
| POST | `/api/economy/purchase` | yes | `{catalogId, idempotencyKey, paymentMethod}` | purchase result |
| GET | `/api/presence` | no | — | counts only; never avatars |

Validation and refusal rules (identical intent on both runtimes):

- `PATCH /api/profile` rejects **foundational** changes with `403 makeover_required`
  and `detail.fields`. Foundational = skin tone, body preset, height, build, face
  shape, eye shape/style, eyebrows, facial hair, facial detail, plus the creator
  base, creator skin, creator facial hair, every creator slider, and *dropping* an
  authored character. Hair, makeup, clothing and colours are always free.
- `PATCH /api/profile` and `POST /api/outfits` reject unowned clothing with
  `403 forbidden` and `detail.missing`. Starter ownership is `tee`, `jeans`, `none`.
- `POST /api/character/makeover` charges the server-owned `CHARACTER_MAKEOVER`
  price (250 yuanzi) through the ledger with an idempotency key; a repeated key
  returns the original result (`duplicate: true`) and a request that changes
  nothing foundational returns `charged: 0`.
- Node throws `400` for an unknown enum/hex; the Worker silently falls back to a
  valid value for the same input. Clients must not depend on 400 from the edge.

## 2. Realtime protocol (appearance)

Presence entry shape (the only way a client learns another player's look):

```
{ connId, userId, handle, name, displayName, isGuest,
  avatar,            // full stored avatar incl. optional `creator`
  x, y, z, yaw, emote, location, floor?, zone, room?, voice, voiceMode, riding? }
```

- `snapshot` is broadcast at 10 Hz by both runtimes; `appearance` changes force a
  snapshot immediately.
- Client → server: `{t: 'appearance', avatar}` (rate-limited to one per 250 ms per
  player).
- **Authority rule added in this module:** the socket may only broadcast a look
  the profile API already authorised. Both runtimes load the stored avatar and
  refuse the message with `{t:'appearance_error', code:'makeover_required' | 'wardrobe_unowned'}`
  when foundations differ or a non-starter garment is not owned. Guests are
  live-only and skip the account check.
- The gateway persists the accepted avatar to `profiles.avatar_json`
  (`ll_profiles.avatar_json`), so a look survives a reconnect.
- Movement sanity: `MAX_CITY_COORD 1500`, `MAX_SPEED 12`, spawn grace 5 s, 12
  teleport strikes disconnect; transitions between coordinate spaces snap.

## 3. Persistence

Node / SQLite (`server/db.mjs`, inline schema at boot — no separate migration):

| Table | Columns used |
| --- | --- |
| `profiles` | `user_id`, `display_name`, `avatar_json`, `bio`, `voice_json`, `controls_json`, `updated_at` |
| `outfits` | `id`, `user_id`, `name`, `config_json`, `created_at` (index `outfits_user`) |
| `inventory` | `user_id`, `kind`, `catalog_id`, `qty`, unique per user/kind/item |
| `ledger` | makeover debits, `reason = 'character_makeover'`, `idempotency_key` |

Neon / Worker (`SCHEMA_STATEMENTS` in `src/cloudflare/worker.ts`, applied
idempotently; `migrations/0009_character_customization.sql` declares the same
`ll_outfits` shape):

| Table | Columns used |
| --- | --- |
| `ll_profiles` | `user_id`, `display_name`, `avatar_json`, `bio`, `voice_json`, `controls_json`, `updated_at` |
| `ll_outfits` | `id`, `user_id`, `name`, `config_json`, `created_at` |
| `ll_inventory` | `user_id`, `kind`, `catalog_id`, `qty` |
| `ll_ledger`, `ll_wallets` | makeover debits and `yuanzi` balance |

`avatar_json` is TEXT on both sides. The creator look carries `creator.v`
(`CREATOR_VERSION`) but there is no JSON schema version column.

## 4. Shared contracts

`shared/character.mjs` — catalogues (`HAIR_STYLES`, `TOP_STYLES`, …),
`DEFAULT_AVATAR`, `STARTER_CLOTHING`, `CLOTHING_CATALOG`, `CHARACTER_MAKEOVER`,
`FOUNDATIONAL_FIELDS`, `OUTFIT_FIELDS`, `OUTFIT_CREATOR_FIELDS`, and the rules:
`foundationalChanges`, `creatorFoundationalChanges`, `makeoverChanges`,
`outfitFromAvatar`, `creatorOutfitSlice`, `applyOutfit`.

`shared/creator-bases.mjs` — `CREATOR_BASES` (7), `CREATOR_SLIDERS` (18),
`CREATOR_SKIN_TONES`, `DEFAULT_CREATOR_LOOK`, `sanitizeCreatorLook`,
`creatorMorphWeights`, `creatorHeightScale`, `creatorWearable`,
`creatorWearablesFor`, `creatorWearableFiles`.

`shared/creator-wearables.mjs` — 49 authored garments (`hair | facial_hair | top |
bottom | shoes | accessory | jewelry`) with GLB file names.

Outfit configs contain `OUTFIT_FIELDS` (legacy wardrobe) and an optional
`creator` slice limited to `OUTFIT_CREATOR_FIELDS` (`hair`, `top`, `bottom`,
`shoes`, `extras`, `colors`). Base body, skin, sliders and facial hair are never
saved in an outfit, and a creator slice is only applied to an account that
already has an authored character.

## 5. Assets

- Authored body: `public/models/loftlife-creator/ll_creator_body.glb` (10.2 MB,
  53 bones, 12 clips) plus 48 wearables.
- Resolved through `assetUrl('models/loftlife-creator/<file>')`, so
  `VITE_ASSET_BASE_URL` (R2/CDN) can serve the same tree.
- `npm run check:creator` validates the catalogue, morph weights and file list;
  `npm run assets:charactercreator` re-imports it.
- `src/game/characterCreatorAvatar.ts` `createAvatarRig(config)` is the single rig
  factory. It returns the authored body when `avatar.creator` exists and the
  lightweight procedural rig otherwise; other modules must call it rather than
  `src/game/avatar.ts`.

## 6. Configuration

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Worker + Durable Object | Neon connection for every profile route and the DO |
| `LOFTLIFE_SESSION_SECRET` | Worker + Node | shared session verification (≥ 32 chars) |
| `GAME_ORIGIN` | Worker | upstream Node API for proxied routes |
| `PORT` / `LOFTLIFE_PORT` | Node | API + websocket port (8787 default) |
| `VITE_ASSET_BASE_URL` | client | CDN root for models and previews; empty = `public/` |
| `CATALOG_R2_BUCKET`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | upload script | mirroring assets to R2 |

Durable Object binding `REALTIME` → `LoftLifeRealtime` (`new_sqlite_classes`,
migration tag `v1`); static assets binding `ASSETS` = `./dist` with
`run_worker_first` for `/ws` and `/api`.

## 7. Permissions and data ownership

- Every appearance and outfit row is scoped by the authenticated account id;
  a client-supplied handle or device id is never trusted.
- Outfit rename/delete return `404` for a row owned by somebody else.
- Guests have no account profile. Their look is live-only (never persisted) and
  their saved outfits stay on the device (`localStorage`).
- Overhead names are hidden unless a player is selected; the PlayerCard is the
  identification surface.

## 8. Known limitations

- The creator wardrobe (`CREATOR_WEARABLES`, free and authored) and the legacy
  priced wardrobe (`CLOTHING_CATALOG`, ownership-checked) are two catalogues.
  Authored characters dress through the Creator tab; the legacy wardrobe tab
  explains this instead of showing controls the rig ignores.
- The Worker's realtime sanitiser accepts any short string for enum-ish fields
  and merges onto the current avatar (it never throws, unlike Node's
  `sanitizeAvatar`); an invalid enum renders a fallback for the viewer.
- Bio length differs: 280 characters on Node, 160 on the Worker.
- Outfit thumbnails are colour/label previews; the 3D preview renders real
  garments.
- No LOD/tier gate for remote authored bodies yet: each remote authored avatar
  clones the cached 10.2 MB body skeleton once and shares geometry thereafter.
  Not benchmarked on low-end hardware.
- Physical Android/desktop device testing was not performed in this module.
