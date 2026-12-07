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
  lib/roles.mjs           canonical fifteen-tier hierarchy + permission policy
  lib/role-sync.mjs       applies the role plan, migrates and retires old roles
  lib/layout.mjs          categories, channels and declarative access rules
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

1. Founder (gold, `Administrator`)
2. Directors (purple)
3. Management (blue)
4. Administrators (red)
5. Head Moderator (orange)
6. Moderator (green)
7. Support Team (teal)
8. City Creator (cyan)
9. Verified Member (blue)
10. LoftLife Member (gray)
11. Player (blurple)
12. Guest (muted gray)
13. Event Team (pink)
14. Event Notifications (purple, self-assignable)
15. Update Notifications (blurple, self-assignable)

The full table — colours, Discord permissions, channel access and the migration
map — lives in [docs/DISCORD-ROLES.md](../docs/DISCORD-ROLES.md).

Rules enforced by `lib/roles.mjs` and `lib/permissions.mjs`:

- Only Founder receives Discord `Administrator`. Directors and Management get
  scoped management bits; Administrators get moderation bits but no
  `ManageRoles`; community and notification roles get no permissions at all.
- Every tier's colour, hoist state and permission bitfield is written on every
  run and read back afterwards. A mismatch is reported instead of assumed fixed.
- Aliases are renamed in place (`Founders` → `Founder`, `Director` → `Directors`,
  `Administrator` → `Administrators`, `Moderators` → `Moderator`, `Support` →
  `Support Team`, `Member` → `LoftLife Member`), so role IDs, members and channel
  overwrites survive.
- `Head Administrator`, `Head Admin` and `LoftLife Administration` are obsolete:
  members move into `Administrators`, the migration is verified, then the role is
  deleted. `Creator Community` is deleted only when empty. Integration-managed or
  partially migrated roles are retained and reported.
- Founder is never assigned by `/update`, is excluded from automatic staff sync
  unless `LINK_SYNC_FOUNDER_ROLE=true`, and can only be managed by the server
  owner or another Founder.
- Staff can only manage strictly lower tiers, and only when both their Discord
  role and the bot's role sit above the target. City Creator, Verified Member,
  LoftLife Member, Player and Guest are automation-only.
- Only the guild owner or a Founder is a platform administrator; a raw Discord
  `Administrator` bit elsewhere is not enough.

The bot role must sit above Founder. `/update` reports precisely when it does
not and makes no changes.

## Channels and privacy

`/setup` provisions, in order (existing channels are moved and renamed in place):

| Category | Channels |
| --- | --- |
| START HERE | `#rules`, `#choose-your-roles`, `#account-linking` |
| COMMUNITY | `#welcome`, `#introductions`, `#general-chat`, `#loftlife-updates`, `#game-discussion`, `#city-creators`, `#community-events` |
| EVENTS | `#event-announcements`, `#event-planning`, `#event-coordination` |
| VOICE LOUNGES | `#voice-rooms`, `➕ Create a Room` |
| SUPPORT | `#member-support`, `#technical-support`, `#account-assistance`, `#support-headquarters` |
| MODERATION | `#moderator-headquarters`, `#member-reports`, `#moderation-logs` |
| ADMINISTRATION | `#administrator-headquarters`, `#staff-announcements`, `#internal-operations` |
| LEADERSHIP | `#founder-headquarters`, `#directors-room`, `#management-office` |

- Access is declarative: every channel states what `@everyone` gets and which
  roles get view, write or manage. Overwrites are re-asserted on every run and
  then **verified against Discord**; mismatches are reported in the `/setup`
  reply and the integration log.
- `MODERATION`, `ADMINISTRATION` and `LEADERSHIP` deny `View Channel` to
  `@everyone` at category and channel level, so a multi-role community member
  cannot see them. Founder is added to every private surface.
- `#internal-operations` is leadership + Administrators; `#moderation-logs` is
  readable by Moderators and writable by Head Moderator and above;
  `#staff-announcements` is readable by all staff and writable by leadership.
- `#loftlife-updates`, `#event-announcements` and `#voice-rooms` are read-only for
  members. `#member-support`, `#technical-support` and `#account-assistance` are
  writable by members and managed by the Support Team.
- Existing channels are reused, never recreated. Legacy names are renamed in
  place (`#announcements` → `#loftlife-updates`, `#events` → `#community-events`,
  `#support` → `#member-support`, `#mod-log` → `#moderation-logs`, `#staff-chat` →
  `#staff-announcements`, `#integration-logs` → `#internal-operations`). Empty
  duplicates are removed; duplicates with history are reported for a human.
- Empty legacy categories `LOFTLIFE STAFF` and `HELP & SUPPORT` are removed.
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
  Live rooms are adopted and empty or orphaned ones are removed, so a service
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
4. On success the platform returns the account handle, active-player status,
   approved city ownership, the platform staff role and whether the moderator is
   a recorded senior moderator. The gateway grants `LoftLife Member` plus
   `Verified Member`, removes `Guest`, and reconciles `Player`, `City Creator`
   and the matching Discord staff tier — removing owned roles the platform no
   longer authorizes. Founder is **not** granted automatically unless
   `LINK_SYNC_FOUNDER_ROLE=true`.
5. `/unlink` deletes the association, removes `Verified Member`, `Player` and
   `City Creator`, and restores `Guest`. `/sync` re-runs the same reconciliation.
6. Every change is posted to `#internal-operations` and appended to
   `ll_discord_role_sync_audit` through the signed service API.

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
| `MEMBER_ROLE_NAME` | Baseline role, default `LoftLife Member` |
| `LINK_SYNC_STAFF_ROLES` | Default `true` |
| `LINK_SYNC_FOUNDER_ROLE` | Default `false` |
| `ROOM_SWEEP_SECONDS` | Empty-room sweep, default 600 |

Without `LOFTLIFE_API_URL`/`LOFTLIFE_API_SECRET`, `/link` and `/whois` report
that linking is unavailable. Nothing else breaks.

## Commands

| Command | Minimum tier | Notes |
| --- | --- | --- |
| `/setup` | server owner / Founder | Layout, access rules, embeds, ordering |
| `/update` | server owner / Founder | Role hierarchy, permissions, migration |
| `/announce` | Management | Branded embed to `#loftlife-updates` |
| `/warn` | Moderator | DM + moderation log |
| `/timeout`, `/untimeout` | Moderator | Max 28 days |
| `/kick` | Moderator | |
| `/ban`, `/unban` | Administrators | Founder protected |
| `/purge` | Moderator | Last 100, 14-day-safe |
| `/slowmode`, `/lock`, `/unlock` | Moderator | |
| `/userinfo`, `/serverinfo`, `/ping`, `/help` | everyone | |
| `/link`, `/unlink`, `/whois` | everyone | `/whois` of others is staff-only |
| `/sync` | Management | Platform role sync, promotions and demotions |
| `/room …` | everyone | Owner or staff |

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

A standard Node.js 24 Docker image. Run it on any always-on host — a spare
machine, a free-tier VM or a small VPS — with no Cloudflare Containers and no
Workers Paid plan:

```sh
cd discord-bot
cp .env.example .env      # DISCORD_BOT_TOKEN, GUILD_ID, CONTROL_SECRET
docker compose up -d --build
```

Compose restarts the bot after crashes and reboots and checks `/health`. The
gateway registers `/update`, `/setup` and the rest of the catalog on every boot,
so the commands appear once it connects; outbound-only Discord connectivity
means no inbound port is needed for slash commands. The optional
`--profile tunnel` service exposes the control API through a free Cloudflare
Tunnel. See `docs/DISCORD-BOT.md` for the full procedure.

## Tests

```sh
cd discord-bot
npm install
npm test          # 96 unit tests: hierarchy, colours, permissions, migration,
                  # access rules, rooms, platform mapping, commands, registration,
                  # role application, deployment config, control-API auth
```

The tests cover the parts that can be verified without a live guild. Role
application, channel provisioning, voice events and command execution still
need a staging guild — see `docs/DISCORD-BOT.md` for the manual checklist.
