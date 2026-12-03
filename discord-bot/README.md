# LoftLife Discord Gateway

The gateway is a separate, long-running Node.js service for the one official
LoftLife Discord server. It owns the Gateway connection, the server layout, the
role hierarchy, Join-to-Create voice rooms, onboarding, moderation commands and
the authenticated control API used by the LoftLife backend.

```
discord-bot/
  index.mjs               bootstrap: config, client, HTTP API, lifecycle
  lib/config.mjs          environment parsing and feature flags
  lib/log.mjs             structured, redacting logger
  lib/roles.mjs           canonical seven-tier hierarchy + permission policy
  lib/role-sync.mjs       applies the role plan to a live guild
  lib/layout.mjs          categories, channels and privacy overwrites
  lib/setup.mjs           idempotent `/setup`
  lib/embeds.mjs          branded embed content
  lib/rooms.mjs           Join-to-Create state, naming and restart recovery
  lib/handlers.mjs        commands, components, voice events, anti-spam
  lib/cities.mjs          private per-city spaces
  lib/platform.mjs        signed LoftLife API client
  lib/control-api.mjs     authenticated service API
  lib/register.mjs        slash-command registration
  lib/commands.mjs        command catalog (name, options, minimum tier)
  test/                   unit tests (node:test, no Discord connection)
```

## Roles

`/update` creates and reconciles exactly this ladder, highest first:

1. Founder
2. Director
3. Management
4. Administrator
5. Moderator
6. Support
7. Member

Rules enforced by `lib/roles.mjs` and `lib/permissions.mjs`:

- Aliases are renamed in place (`Directors` → `Director`, `Administrators` →
  `Administrator`, `Moderators` → `Moderator`, `Support Team` → `Support`,
  `LoftLife Member` → `Member`), so role IDs, members and permissions survive.
- `Head Administrator` and `Head Moderator` are redundant senior duplicates.
  Their members are moved to the canonical tier, then the role is parked as
  `Legacy · …` below the ladder. A role that still carries Discord permissions
  is left untouched and reported instead.
- `Verified Member`, `Event Team` and `Guest` are community/status roles that sit
  below `Member` and never split the ladder.
- Founder is never created automatically in a way that grants access, never
  assigned by `/update`, and can only be managed by the server owner or another
  Founder. Moderation commands refuse Founder targets for everyone else.
- Staff tiers can only manage strictly lower tiers, and only when both their
  Discord role and the bot's role sit above the target.
- Platform tiers are created without Discord permissions; authority comes from
  channel overwrites.

The bot role must sit above Founder. `/update` reports precisely when it does
not and makes no changes.

## Channels and privacy

`/setup` provisions, in order:

| Category | Channels |
| --- | --- |
| START HERE | `#welcome`, `#rules`, `#choose-your-roles`, `#account-linking` |
| COMMUNITY | `#announcements`, `#general-chat`, `#introductions`, `#events` |
| HELP & SUPPORT | `#support` |
| VOICE LOUNGES | `#voice-rooms`, `➕ Create a Room` |
| LOFTLIFE STAFF | `#staff-chat`, `#mod-log`, `#integration-logs` |

- `LOFTLIFE STAFF` denies `View Channel` to `@everyone` and grants it only to
  Founder/Director/Management/Administrator/Moderator/Support. The overwrites are
  re-asserted on every run, so drift is corrected rather than trusted.
- `#integration-logs` is management-only; `#mod-log` is readable by all staff and
  writable by management.
- `#announcements` and `#voice-rooms` are read-only for members.
- Existing channels are reused, never recreated. Empty duplicates the bot itself
  created are removed; duplicates with history are reported for a human.
- Embeds are matched by a hidden footer marker, so `/setup` edits its own
  messages instead of posting again.

## Join-to-Create

Joining **➕ Create a Room** creates a private voice room plus a paired text
chat, moves the member in, and posts a control panel.

- The owner can `/room rename`, `/room limit`, `/room lock`, `/room unlock`,
  `/room invite`, `/room kick` and `/room delete`, or use the panel buttons
  (Rename opens a modal).
- One live room per member: joining the lobby again moves them back to their
  existing room instead of creating a duplicate.
- Empty rooms and their chats are deleted immediately, swept every ten minutes,
  and removed on `channelDelete`. A paired chat deleted on its own detaches
  instead of destroying the voice room.
- Restart recovery scans the category: the owner is the member overwrite that
  grants Manage Channel, and the chat topic stores `owner:<id> | voice:<id>`.
  Live rooms are adopted and empty or orphaned ones are removed, so a container
  restart never leaves ghost channels.

## Account linking

The LoftLife account remains the only source of truth. The gateway never reads
the platform database.

1. The player signs in to LoftLife, then **Settings → Account → Discord → Get
   link code** (`POST /api/discord/link/code`). The code is 8 characters, valid
   for 10 minutes, single use, and stored only as a SHA-256 digest.
2. The player runs `/link code:<code>` in Discord.
3. The gateway calls `POST /api/discord/service/verify` with an
   HMAC-SHA256 signature over `<timestamp>.<body>` (`LOFTLIFE_API_SECRET`).
4. On success the platform returns the account handle and platform staff role;
   the gateway grants `Member` + `Verified Member` and, when enabled, the
   matching staff tier. Founder is **not** granted automatically unless
   `LINK_SYNC_FOUNDER_ROLE=true`.
5. `/unlink` deletes the association and removes `Verified Member`.

`/whois` shows your own link; staff can look up members. `/sync` re-applies a
member's roles from the platform. A suspended LoftLife account cannot link.

### Environment

| Name | Purpose |
| --- | --- |
| `DISCORD_BOT_TOKEN` | Bot token (secret) |
| `GUILD_ID` | Official server ID |
| `CONTROL_SECRET` | Backend → gateway control API (secret, 32+ chars) |
| `LOFTLIFE_API_URL` | Main LoftLife API origin |
| `LOFTLIFE_API_SECRET` | Gateway → platform HMAC secret (same value as the platform's `DISCORD_SERVICE_SECRET`) |
| `MEMBER_ROLE_NAME` | Baseline role, default `Member` |
| `LINK_SYNC_STAFF_ROLES` | Default `true` |
| `LINK_SYNC_FOUNDER_ROLE` | Default `false` |
| `ROOM_SWEEP_SECONDS` | Empty-room sweep, default 600 |

Without `LOFTLIFE_API_URL`/`LOFTLIFE_API_SECRET`, `/link` and `/whois` report
that linking is unavailable. Nothing else breaks.

## Commands

| Command | Minimum tier | Notes |
| --- | --- | --- |
| `/setup` | server administrator / Founder | Layout, embeds, privacy, ordering |
| `/update` | server administrator / Founder | Role hierarchy |
| `/announce` | Management | Branded embed to `#announcements` |
| `/warn` | Moderator | DM + mod log |
| `/timeout`, `/untimeout` | Moderator | Max 28 days |
| `/kick` | Moderator | |
| `/ban`, `/unban` | Administrator | Founder protected |
| `/purge` | Moderator | Last 100, 14-day-safe |
| `/slowmode`, `/lock`, `/unlock` | Moderator | |
| `/userinfo`, `/serverinfo`, `/ping`, `/help` | Member | |
| `/link`, `/unlink`, `/whois` | Member | `/whois` of others is staff-only |
| `/sync` | Management | Platform role sync |
| `/room …` | Member | Owner or staff |

Authorization is always enforced server-side; Discord's
`defaultMemberPermissions` only hides commands in the picker. Every command
re-reads the caller's roles, and moderation re-checks the target's position.

## Control API

All routes require `Authorization: Bearer <CONTROL_SECRET>` (constant-time
comparison), are rate limited per IP and accept bodies up to 16 kB.

- `POST /control/music/:action` — existing audio endpoints (`play`, `pause`,
  `resume`, `skip`, `stop`).
- `POST /control/voice/rename|limit|lock|unlock|delete` — temporary room control
  for the trusted backend.
- `POST /control/cities/provision|membership|archive` — private city spaces.
- `GET /health` — unauthenticated readiness (503 until Discord is connected),
  including room count and whether Join-to-Create is provisioned.

## Deployment

`wrangler.jsonc` runs the Docker image as a Cloudflare Container behind a
Durable Object. The repository workflow `.github/workflows/deploy-discord-gateway.yml`
deploys it and wires both service secrets. See `docs/DISCORD-BOT.md`.

## Tests

```sh
cd discord-bot
npm install
npm test          # 75 unit tests: roles, permissions, layout, rooms, platform, commands,
                  # registration payloads, role application, control-API auth
```

The tests cover the parts that can be verified without a live guild. Role
application, channel provisioning, voice events and command execution still
need a staging guild — see `docs/DISCORD-BOT.md` for the manual checklist.
