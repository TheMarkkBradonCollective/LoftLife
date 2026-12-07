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
  lib/roles.mjs           41-role hierarchy, gradient palette + permission policy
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

`/update` creates and reconciles exactly these 41 roles, highest first. Every
role has its own shade of one continuous pink → purple → blue gradient.

| # | Role | Department | Colour | Discord permissions |
| --- | --- | --- | --- | --- |
| 1 | Founder | Executive | `#FF4FA3` | `Administrator` |
| 2 | Co-Founder | Executive | `#F956AD` | guild, role, channel, moderation and audit bits |
| 3 | Executive Director | Executive | `#F35FB7` | role/channel/message/moderation/event/audit bits |
| 4 | Director | Executive | `#ED69C1` | role/channel/message/moderation/event/audit bits |
| 5 | Assistant Director | Executive | `#E772CB` | channel/message/thread/event/audit bits |
| 6 | Head Developer | Development | `#E17BD2` | `ManageChannels`, `ManageThreads`, `ManageWebhooks`, `ViewAuditLog` |
| 7 | Lead Developer | Development | `#D985D9` | `ManageThreads`, `ViewAuditLog` |
| 8 | Senior Developer | Development | `#D08DDF` | `ManageThreads` |
| 9 | Developer | Development | `#C794E4` | none |
| 10 | Junior Developer | Development | `#BE9AE8` | none |
| 11 | Frontend Developer | Development | `#B69FEB` | none |
| 12 | Backend Developer | Development | `#ADA3ED` | none |
| 13 | Game Systems Developer | Development | `#A5A5EF` | none |
| 14 | UI/UX Designer | Development | `#9CA7F0` | none |
| 15 | 3D Artist | Development | `#94A9F1` | none |
| 16 | Technical Artist | Development | `#8BAEF2` | none |
| 17 | QA Lead | Development | `#83B1F2` | `ManageThreads` |
| 18 | QA Tester | Development | `#7BB5F2` | none |
| 19 | Head Administrator | Administration | `#75B5F2` | channel/message/moderation/kick/ban/thread/audit bits |
| 20 | Assistant Head Administrator | Administration | `#6FB4F1` | same as Head Administrator |
| 21 | Senior Administrator | Administration | `#69B2F0` | same as Head Administrator |
| 22 | Administrator | Administration | `#63B0EF` | message/moderation/kick/ban/thread/audit bits |
| 23 | Junior Administrator | Administration | `#5DAEED` | `ManageMessages`, `ModerateMembers`, `ManageThreads` |
| 24 | Head Moderator | Moderation | `#59ABEB` | message/moderation/kick/ban/thread/audit bits |
| 25 | Senior Moderator | Moderation | `#55A7E9` | message/moderation/kick/ban/thread bits |
| 26 | Moderator | Moderation | `#51A3E7` | message/moderation/kick/ban/thread bits |
| 27 | Trial Moderator | Moderation | `#4E9FE5` | `ManageMessages`, `ModerateMembers`, `ManageThreads` |
| 28 | Head of Support | Support | `#4B9BE3` | `ManageThreads`, `ViewAuditLog` |
| 29 | Assistant Head of Support | Support | `#4897E1` | `ManageThreads` |
| 30 | Senior Support | Support | `#4593DF` | `ManageThreads` |
| 31 | Support Agent | Support | `#428FDD` | none |
| 32 | Trial Support | Support | `#408BDB` | none |
| 33 | Community Manager | Community & Ops | `#3E87D8` | `ManageEvents`, `ManageThreads` |
| 34 | Events Manager | Community & Ops | `#3C83D5` | `ManageEvents` |
| 35 | Event Team | Community & Ops | `#3A7FD2` | none |
| 36 | Content Creator | Community & Ops | `#397BCF` | none |
| 37 | Partnership Manager | Community & Ops | `#3977CC` | none |
| 38 | Verified Member | Community | `#3873C9` | none |
| 39 | LoftLife Member | Community | `#386FC6` | none |
| 40 | Player | Community | `#396BC2` | none |
| 41 | Guest | Community | `#64748B` | none |

Three working roles sit outside the 41-role ladder because the platform or the
member drives them. They are created and normalized but grant no permissions and
are not part of the ordered hierarchy: `City Creator` (approved city ownership,
`#A5A5EF`), `Event Notifications` and `Update Notifications` (self-assignable in
`#choose-your-roles`, `#B69FEB` and `#7BB5F2`).

The full table — responsibilities, channel access and the migration map — lives
in [docs/DISCORD-ROLES.md](../docs/DISCORD-ROLES.md).

Rules enforced by `lib/roles.mjs` and `lib/permissions.mjs`:

- Only Founder receives Discord `Administrator`. `ManageGuild` is Co-Founder
  only. `ManageRoles` belongs to executive leadership (Founder through Assistant
  Director), so appointments stay an executive act.
- Development roles carry technical coordination bits only. No development role
  has `KickMembers`, `BanMembers` or `ModerateMembers`, and the bot refuses
  moderation commands from a development tier rather than trusting Discord bits.
- Head Administrator coordinates administration and reviews escalations, but has
  no `Administrator`, `ManageGuild` or `ManageRoles`: never Founder-level access.
- Junior Administrator and Trial Moderator are limited to timeouts and message
  cleanup; they cannot kick or ban.
- Support and Community & Operations manage their own channels and threads;
  neither can moderate members. Community, City Creator and notification roles
  carry no permissions at all — their access is channel overwrites only.
- Commands check rank **and** capability: `/ban` needs a tier holding
  `BanMembers`, `/kick` one holding `KickMembers`.
- Every role's colour, hoist state, position and permission bitfield is written
  on every run and read back afterwards. A mismatch is reported, not assumed.
- Aliases are renamed in place (`Founders` → `Founder`, `Directors` → `Director`,
  `Management` → `Executive Director`, `Administrators` → `Administrator`,
  `Moderators` → `Moderator`, `Support` → `Support Agent`, `Member` → `LoftLife
  Member`, `Events` → `Event Team`), so role IDs, members and channel overwrites
  survive.
- Obsolete roles are migrated member-by-member, verified, then deleted:
  `LoftLife Administration` → `Executive Director`, `Head Admin` → `Head
  Administrator`, `Game Nights` → `Event Notifications`, `Development Updates` →
  `Update Notifications`. `Creator Community` is deleted only when empty, because
  `City Creator` is granted by the LoftLife backend, never by migration.
  Integration-managed roles, and roles whose members could not all be migrated,
  are retained and reported.
- Founder is never assigned by `/update`, is excluded from automatic staff sync
  unless `LINK_SYNC_FOUNDER_ROLE=true`, and can only be managed by the server
  owner or another Founder.
- Only executive leadership may assign hierarchy roles through the bot, and only
  strictly below their own tier, with both their Discord role and the bot role
  above the target.

The bot role must sit above every department role but below Founder and Co-Founder. On a young server
Discord may not have room for 41 positions below it yet: `/update` creates and
normalizes the roles, then tells you to drag the bot role to the top and run it
again to apply the order.

## Channels and privacy

`/setup` provisions, in order (existing channels are moved and renamed in place):

| Category | Channels |
| --- | --- |
| EXECUTIVE HEADQUARTERS | `#executive-chat`, `#executive-announcements`, `#leadership-meetings`, `#executive-logs` |
| DEVELOPMENT HEADQUARTERS | `#developer-chat`, `#development-announcements`, `#development-roadmap`, `#bug-reports`, `#feature-requests`, `#code-reviews`, `#testing-and-qa`, `#releases-and-deployments` |
| ADMINISTRATION | `#admin-chat`, `#admin-announcements`, `#admin-reports`, `#staff-applications`, `#administrative-logs` |
| MODERATION | `#moderator-chat`, `#moderation-reports`, `#moderation-logs`, `#member-appeals` |
| SUPPORT | `#support-chat`, `#support-tickets`, `#support-logs`, `#member-questions` |
| COMMUNITY & OPERATIONS | `#community-chat`, `#event-planning`, `#event-announcements`, `#content-team`, `#partnerships`, `#city-creators`, `#community-events` |
| PUBLIC COMMUNITY | `#welcome`, `#rules`, `#announcements`, `#updates`, `#general-chat`, `#introductions`, `#suggestions`, `#game-discussion`, `#choose-your-roles`, `#account-linking` |
| VOICE LOUNGES | `#voice-rooms`, `➕ Create a Room` |

- Access is declarative: every channel states what `@everyone` gets and which
  roles get view, write or manage. Overwrites are re-asserted on every run and
  then **verified against Discord**; mismatches are reported in the `/setup`
  reply and the administrative log.
- The six department categories deny `View Channel` to `@everyone` at category
  and channel level, so a multi-role community member cannot see staff areas.
  Founder is added to every private surface.
- `#bug-reports` and `#feature-requests` sit inside the private Development
  category but explicitly allow `@everyone` to read and write: they are the public
  intake, overriding the category deny at channel level.
- `#member-questions` is the public support channel; `#support-tickets` and
  `#support-logs` are support-only. `#moderation-reports` and `#moderation-logs`
  are moderation + administration. `#admin-reports` adds moderation read so
  escalations can be reviewed. `#executive-chat` is executive leadership only.
- `#announcements`, `#updates`, `#rules`, `#welcome`, `#event-announcements` and
  `#voice-rooms` are read-only for members. `#general-chat`, `#introductions`,
  `#suggestions`, `#game-discussion`, `#member-questions`, `#bug-reports` and
  `#feature-requests` are writable.
- Existing channels are reused, never recreated. Legacy names are renamed in
  place (`#founder-headquarters` → `#executive-chat`, `#directors-room` →
  `#executive-announcements`, `#management-office` → `#leadership-meetings`,
  `#administrator-headquarters` → `#admin-chat`, `#staff-announcements` →
  `#admin-announcements`, `#internal-operations` → `#administrative-logs`,
  `#moderator-headquarters` → `#moderator-chat`, `#member-reports` →
  `#moderation-reports`, `#mod-log` → `#moderation-logs`,
  `#support-headquarters` → `#support-chat`, `#member-support` →
  `#member-questions`, `#technical-support` → `#bug-reports`,
  `#loftlife-updates` → `#updates`, `#events` → `#community-events`). Empty
  duplicates are removed; duplicates with history are reported for a human.
- Empty legacy categories (`START HERE`, `COMMUNITY`, `EVENTS`, `LEADERSHIP`,
  `LOFTLIFE STAFF`, `HELP & SUPPORT`) are removed only once every managed channel
  has moved out of them.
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
6. Every change is posted to `#administrative-logs` and appended to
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

| Command | Minimum tier | Capability | Notes |
| --- | --- | --- | --- |
| `/setup` | server owner / Founder | — | Layout, access rules, embeds, ordering |
| `/update` | server owner / Founder | — | 41-role hierarchy, permissions, migration |
| `/announce` | Director | — | Branded embed to `#updates` |
| `/warn` | Trial Moderator | `ModerateMembers` | DM + moderation log |
| `/timeout`, `/untimeout` | Trial Moderator | `ModerateMembers` | Max 28 days |
| `/kick` | Moderator | `KickMembers` | |
| `/ban`, `/unban` | Moderator | `BanMembers` | Founder protected |
| `/purge` | Trial Moderator | `ManageMessages` | Last 100, 14-day-safe |
| `/slowmode`, `/lock`, `/unlock` | Trial Moderator | `ManageMessages` | |
| `/userinfo`, `/serverinfo`, `/ping`, `/help` | everyone | — | |
| `/link`, `/unlink`, `/whois` | everyone | — | `/whois` of others is staff-only |
| `/sync` | Administrator | — | Platform role sync, promotions and demotions |
| `/room …` | everyone | — | Owner or staff |

Authorization is always enforced server-side; Discord's
`defaultMemberPermissions` only hides commands in the picker. Every command
re-reads the caller's roles, rejects moderation tiers without moderation powers,
requires the tier to hold the capability the command needs, and moderation
re-checks the target's position.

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
npm test          # 116 unit tests: hierarchy, colours, permissions, migration,
                  # access rules, rooms, platform mapping, commands, registration,
                  # role application, deployment config, control-API auth
```

The tests cover the parts that can be verified without a live guild. Role
application, channel provisioning, voice events and command execution still
need a staging guild — see `docs/DISCORD-BOT.md` for the manual checklist.
