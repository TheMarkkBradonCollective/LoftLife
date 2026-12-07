# LoftLife Discord Gateway

The gateway is a separate, long-running Node.js 24 service for the one official
LoftLife Discord server. It owns the Gateway connection, the eight-role
hierarchy, the server layout, Join-to-Create voice rooms, account linking,
support tickets, approved development announcements and the authenticated
control API used by the LoftLife backend.

The LoftLife platform stays the authority for accounts, staff roles, city
ownership and in-game permissions. Discord mirrors that state; it never becomes
a second source of truth.

```
discord-bot/
  index.mjs               bootstrap: config, Discord client, HTTP API, lifecycle
  audit.mjs               read-only audit + verification of the live guild
  lib/config.mjs          environment parsing and feature flags
  lib/log.mjs             structured, redacting logger
  lib/roles.mjs           eight-role hierarchy, palette, permissions, migration
  lib/role-sync.mjs       applies the role plan, migrates and retires old roles
  lib/layout.mjs          categories, channels and declarative access rules
  lib/setup.mjs           idempotent /setup with access verification
  lib/embeds.mjs          branded guides, ticket/report/ticket-control content
  lib/support.mjs         ticket and report model, statuses, sanitising
  lib/announcements.mjs   approved-only announcement policy and dedupe
  lib/audit.mjs           snapshot, planned changes and 15 verification checks
  lib/rooms.mjs           Join-to-Create state, naming and restart recovery
  lib/handlers.mjs        commands, components, tickets, voice events, anti-spam
  lib/cities.mjs          private per-city spaces (preserved)
  lib/platform.mjs        signed LoftLife API client
  lib/control-api.mjs     authenticated service API (preserved)
  lib/register.mjs        slash-command registration
  lib/commands.mjs        command catalog (name, options, minimum tier)
  test/                   unit tests (node:test, no Discord connection)
```

## Roles

Exactly eight roles, highest first, with the prefix used once. `/update` creates
and reconciles them; every colour and permission bit is written and then read
back from Discord.

| # | Role | Colour | Discord permissions |
| --- | --- | --- | --- |
| 1 | **LoftLife \| Founder** | `#FF4FA3` | `Administrator` |
| 2 | **LoftLife \| Director** | `#F35FB7` | `ManageRoles`, `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ManageEvents`, `ManageWebhooks`, `ViewAuditLog`, `MentionEveryone` |
| 3 | **LoftLife \| Management** | `#E772CB` | `ManageRoles`, `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `ManageThreads`, `ManageEvents`, `ViewAuditLog` |
| 4 | **LoftLife \| Administrator** | `#63B0EF` | `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ViewAuditLog` |
| 5 | **LoftLife \| Moderator** | `#51A3E7` | `ManageMessages`, `ModerateMembers`, `ManageThreads` |
| 6 | **LoftLife \| Support** | `#428FDD` | `ManageThreads` |
| 7 | **LoftLife \| City Creator** | `#A5A5EF` | none |
| 8 | **LoftLife \| Member** | `#386FC6` | none |

Rules enforced by `lib/roles.mjs` and `lib/permissions.mjs`:

- Only Founder holds `Administrator`. A raw Discord `Administrator` bit on any
  other role is not LoftLife authority.
- `ManageRoles` belongs to Founder, Director and Management. Founder appoints
  Director/Management/Administrator/Moderator/Support; Director appoints
  Management and below; Management appoints Moderator and Support. Nobody
  appoints Founder except the server owner.
- Moderators cannot kick or ban. Kick/ban require `LoftLife | Administrator`
  **and** the matching capability bit.
- Support carries thread management only; it cannot moderate members.
- City Creator and Member are automation-only: City Creator from approved city
  ownership on the platform, Member on join and verification.
- Legacy ladder roles and aliases are renamed in place where possible, migrated
  member by member, then retired. Nothing with members or history is deleted
  blindly, and integration-managed roles are kept and reported.

The full table, appointment rules, migration map and per-channel matrix are in
[docs/DISCORD-ROLES.md](../docs/DISCORD-ROLES.md).

## Channels and privacy

`/setup` provisions, in order (existing channels are moved and renamed in
place):

| Category | Channels |
| --- | --- |
| INFORMATION | `#welcome`, `#announcements`, `#rules`, `#updates`, `#game-information` |
| COMMUNITY | `#general`, `#introductions`, `#media`, `#suggestions`, `#questions` |
| LOFTLIFE GAME | `#game-news`, `#building-updates`, `#character-updates`, `#events`, `#player-help` |
| CITY CREATORS | `#creator-announcements`, `#creator-discussion`, `#asset-updates`, `#creator-support` |
| SUPPORT | `#support-tickets`, `#bug-reports`, `#account-help`, `#technical-support` |
| STAFF | `#staff-announcements`, `#staff-chat`, `#moderation`, `#reports`, `#staff-resources`, `#audit-log` |
| DEVELOPMENT | `#development-updates`, `#testing`, `#release-notes`, `#known-issues` |
| VOICE LOUNGES | `#voice-rooms`, `➕ Create a Room` |

- CITY CREATORS, SUPPORT, STAFF and DEVELOPMENT deny `View Channel` to
  `@everyone` at category and channel level.
- `#bug-reports`, `#technical-support` and `#testing` stay public and writable;
  `#account-help`, `#development-updates`, `#release-notes` and `#known-issues`
  stay public and read-only.
- Access is declarative: every channel states what `@everyone` gets and which
  roles get read, write or manage. Overwrites are re-asserted on every run and
  then **verified against Discord**; mismatches are reported in the `/setup`
  reply, not assumed away.
- Public channels never expose private account details. `/support` is the route
  for anything private.
- Existing channels are reused through legacy names; a duplicate is only
  deleted when it has never held a message.

## Commands

26 guild commands, registered on boot. `defaultPermission` only hides a command
in Discord's picker; every use re-checks the caller's role and capability
server-side.

| Command | Minimum tier | Notes |
| --- | --- | --- |
| `/help`, `/verify`, `/link-account`, `/unlink-account` | Everyone | Commands and account linking |
| `/support`, `/report` | Everyone | Private ticket / private report |
| `/player-info`, `/game-status`, `/updates` | Everyone | Profile summary, status, approved updates |
| `/room` | Everyone | Rename, limit, lock, unlock, invite, kick, delete your voice room |
| `/ticket` | LoftLife \| Support | `assign`, `note`, `close`, `reopen`, `status` |
| `/warn`, `/timeout`, `/untimeout` | LoftLife \| Moderator | `ModerateMembers` |
| `/purge`, `/slowmode`, `/lock`, `/unlock` | LoftLife \| Moderator | `ManageMessages` |
| `/kick`, `/ban`, `/unban` | LoftLife \| Administrator | `KickMembers` / `BanMembers` |
| `/sync` | LoftLife \| Management | Re-apply a platform role |
| `/announce` | LoftLife \| Director | Branded announcement |
| `/publish-updates` | LoftLife \| Management | Publish approved announcements now |
| `/setup`, `/update` | LoftLife \| Founder | Owner or Founder only |

## Support tickets and reports

- `/support` opens a **private thread** in `#support-tickets`, adds the opener
  and staff, and posts a record with **Assign to me**, **Staff note**, **Close**
  buttons.
- Categories: account, character, purchase, building access, technical, bug.
- Statuses: `open → assigned → pending → closed`, and `closed → open` on reopen.
  No other transition is accepted.
- `/ticket` (or the buttons) assigns, adds a staff-only note, closes, reopens and
  shows the record. Staff notes are mirrored to `#audit-log` and the platform;
  they are never posted into the player-visible thread.
- Closing stores a short transcript, removes the opener from the thread and
  archives it. Reopening restores the opener's access.
- `/report` opens the same kind of private thread in `#reports`, visible to the
  opener and the moderation tiers.
- Records are persisted through the signed platform service API
  (`/api/discord/service/tickets*`) so status, assignment and notes survive a
  restart. When the platform connection is not configured, tickets still work
  in-process and the gateway logs that persistence is unavailable.
- A Discord moderation action never becomes an in-game punishment by itself;
  in-game enforcement is validated in the LoftLife console.

## Approved announcements

The gateway never composes updates from development status. It polls the
platform outbox and publishes only items marked `approved`:

| Kind | Channel |
| --- | --- |
| feature | `#game-news` |
| building | `#building-updates` |
| character, hud, asset | `#character-updates` |
| release | `#release-notes` |
| testing | `#testing` |
| known-issue | `#known-issues` |
| development | `#development-updates` |
| update | `#updates` |

- The platform claim route flips approved rows to `published` atomically, so a
  restart or a second gateway cannot post the same item twice.
- The gateway validates every item again: approved status, known kind,
  non-empty bounded text, and no secret/credential/private-repository patterns.
  Anything that fails is withheld and reported to the platform as `failed`.
- `/publish-updates` runs the same path on demand; `/updates` shows recent
  published items.
- Poll interval is `ANNOUNCEMENT_POLL_SECONDS` (default 300).

## Account linking

1. The player signs in to LoftLife, then **Settings → Account → Discord → Get
   link code**.
2. They run `/link-account code:<code>`. The code is 8 characters, single use,
   valid for 10 minutes and stored only as a digest.
3. The gateway calls the signed platform verify route and grants
   `LoftLife | Member` plus the matching staff role or `LoftLife | City Creator`.
   It removes managed roles the platform no longer authorizes.
4. `/verify` re-applies the same reconciliation, `/unlink-account` disconnects
   and removes game-derived roles (keeping the community role), and `/sync`
   re-applies another member's platform state.

Platform staff roles map directly onto the same six Discord staff roles
(`founder`, `director`, `management`, `administrator`, `moderator`, `support`).
Founder is never granted automatically unless `LINK_SYNC_FOUNDER_ROLE=true`
(not recommended). A suspended LoftLife account cannot link.

## Preserved integrations

The rewrite of the role and channel model did not remove the existing
behaviour:

- Join-to-Create voice rooms with owner controls, tiered cleanup, a periodic
  empty-room sweep and restart recovery from Discord state.
- The authenticated control API (`Authorization: Bearer <CONTROL_SECRET>`):
  audio/voice-room controls and private city-space provisioning, membership and
  archiving used by the LoftLife backend.
- Anti-spam (7 messages in 6 seconds → delete and 60-second timeout), staff
  exempt.
- `GET /health`: readiness, bot tag, guild, uptime, open rooms, open tickets,
  whether account linking and announcements are configured, and whether
  Join-to-Create is provisioned.

## Environment

Everything is read once in `lib/config.mjs`. Secrets are never logged or
returned from an endpoint. `.env.example` documents the required values and the
common options; the channel-name overrides below are read from the environment
but are not all listed there.

| Name | Default | Purpose |
| --- | --- | --- |
| `DISCORD_BOT_TOKEN` | — (required) | Bot token |
| `GUILD_ID` | — (required) | Official server ID |
| `CONTROL_SECRET` | — (required) | Backend → gateway control API, 32+ characters |
| `PORT` | `8788` | Control API port |
| `LOFTLIFE_API_URL` | unset | Platform origin for linking, tickets, announcements |
| `LOFTLIFE_API_SECRET` | unset | Shared HMAC secret; must equal the platform's `DISCORD_SERVICE_SECRET` |
| `DISCORD_CLIENT_ID` | unset | Only for `npm run register`; the bot registers on boot |
| `MEMBER_ROLE_NAME` | `LoftLife \| Member` | Baseline community role (normalized) |
| `CREATE_VOICE_CHANNEL_NAME` | `➕ Create a Room` | Join-to-Create lobby |
| `VOICE_CATEGORY_NAME` | `voice-lounges` | Join-to-Create category |
| `ROOM_SWEEP_SECONDS` | `600` | Empty-room sweep interval |
| `ROOM_DEFAULT_LIMIT` | `0` | Default voice-room user limit (0 = unlimited) |
| `MOD_LOG_CHANNEL_NAME` | `audit-log` | Audit-log channel fallback |
| `SUPPORT_CHANNEL_NAME` | `support-tickets` | Ticket parent channel |
| `REPORTS_CHANNEL_NAME` | `reports` | Report parent channel |
| `TICKETS_ENABLED` | `true` | Disable ticket creation |
| `TICKET_MAX_OPEN` | `2` | Open tickets per member (1–5) |
| `TICKET_STAFF_LIMIT` | `20` | Staff added to each ticket thread (1–40) |
| `TICKET_TRANSCRIPT_CHARS` | `3800` | Stored transcript limit (500–10000) |
| `ANNOUNCEMENTS_ENABLED` | `true` | Disable the announcement poller |
| `ANNOUNCEMENT_POLL_SECONDS` | `300` | Poll interval (minimum 60) |
| `ANNOUNCEMENT_BATCH` | `5` | Items claimed per poll (1–10) |
| `LINK_SYNC_STAFF_ROLES` | `true` | Apply platform staff roles |
| `LINK_SYNC_FOUNDER_ROLE` | `false` | Allow automatic Founder (not recommended) |
| `ROLE_SYNC_RETRIES` | `2` | Platform request retries (0–5) |

## Prerequisites

Enable the **Server Members**, **Message Content**, **Guild Voice States** and
**Guilds** privileged intents in the Discord Developer Portal.

The bot needs: View Channels, Send Messages, Send Messages in Threads, Create
Private Threads, Read Message History, Manage Roles, Manage Channels, Manage
Messages, Manage Threads, Moderate Members, Kick Members, Ban Members, Move
Members, Connect and Speak. It does **not** need `Administrator`.

Place the bot's role **above all eight LoftLife roles** in Server Settings →
Roles. Founder may sit above the bot; the bot then leaves those roles untouched
and says so, and the audit's bot-position check reports a failure by design —
verify Founder manually in that arrangement. A bot role at the bottom of the
list is refused rather than half-applying an order it cannot enforce.

## Deployment

Standard Node.js 24 Docker image; no Cloudflare Containers and no Workers Paid
plan.

```sh
cd discord-bot
cp .env.example .env      # token, guild, control secret, platform secret
docker compose up -d --build
docker compose logs -f
curl -fsS http://127.0.0.1:8788/health
```

Compose restarts the gateway after a crash or reboot and checks `/health` until
the Discord client is ready. The optional `--profile tunnel` service exposes the
control API through a free Cloudflare Tunnel instead of opening a port.

First run, as the server owner or a Founder:

1. `/update` — create and reconcile the eight roles (run again if it asks you to
   raise the bot role first).
2. `/setup` — categories, channels, guides and privacy.
3. Run both a second time; they must create and rename nothing.

The Docker image ships `index.mjs` and `lib/` only, so run `npm run audit` from
a checkout on the host, not inside the container.

## Tests and audit

```sh
npm install
npm test          # 125 unit tests
npm run audit     # read-only audit + verification of the live guild
```

`npm test` covers the hierarchy and colours, the permission capability matrix,
appointment rules, alias renaming, obsolete-role migration and retention,
reconciliation idempotency and ordering, every channel's access plan, overwrite
verification, ticket categories/statuses/sanitising, announcement approval,
dedupe and secret blocking, command registration payloads, control-API auth and
the audit checks. It does **not** connect to Discord.

`npm run audit` needs `DISCORD_BOT_TOKEN`, `GUILD_ID` and installed
dependencies. It reads roles, colours, positions, categories, channels and every
overwrite, prints the current state with the proposed `/update` and `/setup`
changes, and runs 15 verification checks (all eight roles, order, colours, a
single prefix, no obsolete roles, Founder-only Administrator, private channels
hidden from `@everyone` and Member, City Creator and Support scoping, moderation
access, channel presence, duplicates, category order, bot permissions and bot
role position). It writes the raw snapshot to `.discord-audit.json` (`--out` to
change it; that file is not currently in `.gitignore`, so do not commit it) and
exits `1` if a check fails. Nothing is written to Discord.

## Verification status

The role model, layout, overwrite rules, migration plan, tickets, announcements
and audit checks are covered by the unit suite above. **The live official guild
has not been verified in this session**: no role, channel, colour, permission
overwrite, ticket thread, link flow or announcement has been exercised against
the real server, and no screenshots are included. Use `npm run audit` plus a
staging guild to verify before advertising the structure as live.

## Limitations

- Account linking uses a one-time code redeemed in Discord, not a redirect-based
  OAuth2 flow. The platform remains the only authority either way.
- City-space membership is provisioned through the control API; an outbox and
  scheduled reconciliation for city joins/leaves are still future work.
- Ticket persistence and approved announcements require
  `LOFTLIFE_API_URL`/`LOFTLIFE_API_SECRET`; without them linking, ticket storage
  and announcements report that they are unavailable.
- Founder's automatic manage level on a private channel applies only where the
  channel does not already list Founder at a lower level.
- `LoftLife | Member` is not hoisted and gets no member-list group of its own.
- Music playback remains a direct HTTPS audio stream through the control API;
  no platform page extraction or search is implemented.
