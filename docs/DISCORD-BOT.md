# LoftLife Discord — One-Bot Architecture

The official LoftLife Discord bot combines the community layout, the official role hierarchy, account linking, private support tickets, approved development announcements, temporary voice rooms, moderation commands and music playback under one Discord application.

## Components

- **Gateway service (`discord-bot/`)**: a long-running Node.js 24 process that holds the Discord Gateway connection, registers the slash-command catalog on boot, provisions and reconciles roles and channels, runs the support-ticket and announcement workflows, and serves the authenticated control API.
- **Docker image (`discord-bot/Dockerfile`)**: the same process packaged to run on any standard Docker host — a spare machine, a free-tier VM or a small VPS. It has no Cloudflare runtime dependency.
- **LoftLife Worker (`loftlife`)**: the Neon-backed platform API, including the `/api/discord/service/*` endpoints the gateway calls. The Node development backend (`server/discord.mjs`) implements the same service routes over SQLite.
- **Secrets**: `DISCORD_BOT_TOKEN`, `CONTROL_SECRET` and `LOFTLIFE_API_SECRET` are environment variables on the host. They are never committed, logged or returned from an endpoint.

## The role hierarchy

`/update` reconciles exactly eight roles. Each carries the `LoftLife | ` prefix, its own colour and a deliberate permission set; `lib/roles.mjs` is the source of truth and `test/roles.test.mjs` asserts every row.

| # | Role | Colour | Hoisted | Discord permissions |
| --- | --- | --- | --- | --- |
| 1 | **LoftLife \| Founder** | `#FF4FA3` | yes | `Administrator` |
| 2 | **LoftLife \| Director** | `#F35FB7` | yes | `ManageRoles`, `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ManageEvents`, `ManageWebhooks`, `ViewAuditLog`, `MentionEveryone` |
| 3 | **LoftLife \| Management** | `#E772CB` | yes | `ManageRoles`, `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `ManageThreads`, `ManageEvents`, `ViewAuditLog` |
| 4 | **LoftLife \| Administrator** | `#63B0EF` | yes | `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ViewAuditLog` |
| 5 | **LoftLife \| Moderator** | `#51A3E7` | yes | `ManageMessages`, `ModerateMembers`, `ManageThreads` |
| 6 | **LoftLife \| Support** | `#428FDD` | yes | `ManageThreads` |
| 7 | **LoftLife \| City Creator** | `#A5A5EF` | yes | none |
| 8 | **LoftLife \| Member** | `#386FC6` | no | none |

Rules enforced by the code:

- `Administrator` belongs to Founder alone. No other role — staff included — receives it.
- `ManageRoles` belongs to Founder, Director and Management, the three tiers the platform lets appoint staff. A manager may only appoint the tiers in its scope: Founder appoints Director downwards, Director appoints Management downwards, Management appoints Moderator and Support. Nobody can grant a role at or above their own tier, and Founder is owner-only.
- Moderators time members out and clean up messages; they cannot kick or ban. Kick and ban require Administrator or above, and the command layer checks the capability bit as well as the rank.
- Support manages threads for the ticket queue and has no member moderation. City Creator and Member carry no permissions at all; their access comes from channel overwrites.
- **City Creator is granted from approved city ownership on the platform**, never by hand. **Founder is never granted automatically**, even when the platform reports the founder staff role; only the server owner assigns it.
- Every legacy name from the previous 41-role ladder is mapped onto one of these eight roles (`ROLE_ALIASES`). `/update` renames aliases in place where it can, migrates members of every leftover role, verifies the migration, and only then deletes the old role. Integration-managed roles and roles whose members could not all be migrated are retained and reported.
- Colours, hoisting, permissions and order are read back from Discord after each run; mismatches are reported rather than assumed.

The bot role must sit **above all eight LoftLife roles** so it can position and assign them. If a role is deliberately placed above the bot, `/update` leaves it untouched and names it in its reply.

## Channels and privacy

`/setup` provisions the layout below. Existing channels are reused: legacy names are renamed in place (keeping IDs, pins and history) and moved between categories, and only empty duplicates are removed.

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

Access is declarative. Every channel states what `@everyone` gets (`none`, `read`, `write`) and, where a role needs more or less, a role → level map; `/setup` re-asserts every overwrite on each run and then verifies it against Discord.

- `CITY CREATORS`, `SUPPORT`, `STAFF` and `DEVELOPMENT` deny `View Channel` to `@everyone` at category level. Founder can reach every private surface.
- `#support-tickets` is support-only; Member has no overwrite there. `#bug-reports` and `#technical-support` are public intake, and `#account-help` is read-only guidance that points at `/support`.
- `#moderation` and `#reports` are writable by moderation and readable by Support; `#audit-log` is visible to moderation and administration only. A report thread itself is private to the reporter and the moderation team. `#staff-announcements`, `#staff-chat` and `#staff-resources` are readable or writable by every staff tier.
- `#creator-announcements`, `#creator-discussion` and `#asset-updates` are private to City Creator plus leadership; `#creator-support` adds Support. Member cannot see any of them.
- `#development-updates`, `#release-notes` and `#known-issues` are public read-only inside the private DEVELOPMENT category; `#testing` is public and writable.
- Announcements, rules, welcome and updates are read-only for members. `#general`, `#introductions`, `#media`, `#suggestions`, `#questions`, `#player-help`, `#bug-reports`, `#technical-support` and `#testing` are writable.
- Guides posted by `/setup` are matched by a hidden footer marker, so a second run edits its own message instead of reposting.

## Features implemented

- **`/setup`** provisions the categories, channels, guides and Join-to-Create lobby, reuses and renames legacy channels, re-asserts privacy, verifies every access rule and reports duplicates.
- **`/update`** reconciles the eight roles, colours, permissions and order, migrates the old ladder and verifies the result from Discord.
- **26 slash commands** covering player self-service, tickets, moderation, leadership and administration. Every command re-checks the caller's LoftLife role and the capability server-side; Discord's `defaultMemberPermissions` only hides commands in the picker.
- **Account linking**: `/link-account`, `/verify`, `/unlink-account`, `/sync`, `/player-info`. A one-time code from the game proves both sides; the platform remains the only authority for staff role, city ownership and player status.
- **Support tickets**: `/support` opens a private thread in `#support-tickets` with a category, subject and details; `/ticket assign|note|close|reopen|status` and the thread buttons drive the record.
- **Member reports**: `/report` opens a private thread in `#reports` visible only to the reporter and the moderation team.
- **Approved announcements**: the gateway polls the platform outbox and publishes only items the platform has marked `approved`; `/publish-updates` runs the same pipeline on demand, and `/updates` shows recent published items.
- **Onboarding**: joining grants `LoftLife | Member`; a linked member's game-derived roles are applied immediately. There is no separate Guest/Verified/Player ladder any more.
- **Join-to-Create**: joining `➕ Create a Room` creates a private voice room and paired text chat. Owners can rename, limit, lock, unlock, invite, kick and delete; empty rooms are swept every ten minutes and rebuilt from Discord state after a restart (the category lookup needs `VOICE_CATEGORY_NAME` to match the category name — see Deployment).
- **Moderation**: warn, timeout/untimeout, purge, slowmode, lock/unlock, kick, ban/unban, all logged to `#audit-log`. Rapid-message anti-spam deletes the triggering message, applies a 60-second timeout and logs it; staff are exempt.
- **Music** through the authenticated control API (see below).
- Structured logs with token redaction, graceful SIGTERM shutdown, Discord login retry with backoff that stops on a permanently invalid token or intent, REST retries and a `/health` endpoint.

## Account linking

The LoftLife account is the only source of truth; the gateway never reads the platform database.

1. The player signs in to LoftLife and opens **Settings → Account → Discord → Get link code**. The platform creates an 8-character code that is valid for 10 minutes, single use, and stored only as a SHA-256 digest.
2. The player runs `/link-account code:<code>`.
3. The gateway calls the platform `POST /api/discord/service/verify` with an HMAC-SHA256 signature over `<timestamp>.<body>` using the shared `LOFTLIFE_API_SECRET` (the platform stores the same value as `DISCORD_SERVICE_SECRET`).
4. The platform resolves the account and returns the handle, live player status, approved city ownership and the platform staff role. The gateway applies the matching hierarchy roles and removes managed roles the platform no longer authorizes. Founder is never granted automatically.
5. `/unlink-account` removes the association and the game-derived roles, and **keeps `LoftLife | Member`** so the person is still a community member. They can reconnect later with a fresh code.
6. Every change is posted to `#audit-log` and appended to `ll_discord_role_sync_audit` through the signed service API.

A suspended LoftLife account cannot link, and `/verify` refuses to synchronize roles for one. Role synchronization is one-way: Discord never feeds back into game permissions.

## Support tickets and reports

Tickets are private threads; the thread is the conversation history and the platform row is the durable index.

- **Categories**: Account, Character, Purchase, Building access, Technical, Bug report.
- **Statuses**: `open`, `assigned`, `pending`, `closed`. Allowed transitions are `open → assigned|pending|closed`, `assigned → open|pending|closed`, `pending → open|assigned|closed`, `closed → open`; anything else is refused.
- **Privacy**: the thread is a private thread with the opener plus the staff tiers that own that queue (Support and above for tickets, moderation for reports), capped by `TICKET_STAFF_LIMIT`. Ticket and report text is sanitized: control characters and `@everyone`/`@here` and user mentions are stripped and lengths capped.
- **Assignment**: `/ticket assign` or the *Assign to me* button records the assignee and moves the ticket to `assigned`.
- **Staff notes**: `/ticket note` or the *Staff note* button. A note is **never posted into the player-visible thread**; it is stored with the record (`ll_discord_ticket_notes`) and mirrored to `#audit-log`.
- **Close**: captures up to the last 100 messages as a transcript (capped by `TICKET_TRANSCRIPT_CHARS`), stores it with the close, removes the opener from the thread, archives and locks it, and posts to the audit log. **Reopen** restores the opener, unarchives and unlocks the thread.
- **Persistence**: `/api/discord/service/tickets*` (create/upsert, list, note, close, reopen, assign) writes `ll_discord_tickets` and `ll_discord_ticket_notes`. At boot the gateway reloads up to 100 open/assigned/pending records so status and assignment survive a restart; the thread itself lives in Discord.
- **Limits**: a member may hold `TICKET_MAX_OPEN` open tickets (default 2), which prevents duplicate tickets from repeated clicks. Ticket IDs look like `LL-YYMMDD-NNNN` and thread names like `0007-account-player`.
- **Reports** use the same table and service routes; the record's category is the report reason (harassment, spam, cheating, content, other) and the gateway records the report kind. They are moderation-only. **A Discord moderation action never becomes an in-game punishment**: the audit log explicitly records that the in-game effect is none until staff validate it in the LoftLife console.

## Approved announcements

The gateway never composes announcements from development status. Only the platform decides what is public.

- `ll_discord_announcements` is an outbox. Rows can be `draft`, `approved`, `published` or `failed`; **only `approved` rows are claimable**.
- `POST /api/discord/service/announcements/claim` selects approved rows and flips them to `published` in one statement (`UPDATE … WHERE status='approved' … RETURNING`), so a restart or a second gateway instance can never post the same item twice. The gateway keeps a second in-process set as a guard.
- `lib/announcements.mjs` maps each kind to a channel: `feature → #game-news`, `building → #building-updates`, `character`/`hud`/`asset → #character-updates`, `release → #release-notes`, `testing → #testing`, `known-issue → #known-issues`, `development → #development-updates`, `update → #updates`.
- Before posting, the gateway re-checks the item: approved status, known kind, non-empty title and body, bounded length, and a private-material guard that refuses connection strings, tokens, `.env`, environment-variable names, private-repository links and PEM keys. A refused item is reported back as failed instead of published.
- Results (`discord_message_id`, or a 300-character error) go back to `POST /api/discord/service/announcements/result`. Failures are visible in the outbox and `#audit-log`.
- A poller runs every `ANNOUNCEMENT_POLL_SECONDS` (default 300, minimum 60) and claims up to `ANNOUNCEMENT_BATCH` items (default 5). `/publish-updates` (Management+) runs it immediately. `/updates` lists the five most recent published items.

## Commands

| Command | Minimum tier | Capability | Notes |
| --- | --- | --- | --- |
| `/help` | Member | — | Commands and where to get help |
| `/verify` | Member | — | Link status; re-applies roles |
| `/link-account` | Member | — | Redeems a one-time code |
| `/unlink-account` | Member | — | Removes game-derived roles, keeps Member |
| `/support` | Member | — | Private ticket, six categories |
| `/report` | Member | — | Private report to moderation |
| `/player-info` | Member | — | Self; staff may look up others |
| `/game-status` | Member | — | Gateway, platform, rooms, tickets, last poll |
| `/updates` | Member | — | Recent approved releases |
| `/room …` | Member | — | Owner or staff controls |
| `/ticket …` | Support | — | Assign, note, close, reopen, status |
| `/warn`, `/timeout`, `/untimeout`, `/purge`, `/slowmode`, `/lock`, `/unlock` | Moderator | `ModerateMembers` / `ManageMessages` | |
| `/kick`, `/ban`, `/unban` | Administrator | `KickMembers` / `BanMembers` | Founder protected |
| `/sync` | Management | — | Re-apply a member's platform role |
| `/announce` | Director | — | Branded post to `#announcements` |
| `/publish-updates` | Management | — | Publish approved outbox items |
| `/setup`, `/update` | Founder / server owner | — | Layout and hierarchy |

`/link-account` is rate limited per member (one attempt every three seconds). Moderation re-checks the target's rank, the bot's position and Founder protection before acting.

## Music source and playback boundary

The music endpoints on the control API accept a direct HTTPS audio-stream URL that responds with an audio content type. The bot does not extract or rip audio from video/music platform pages, and a normal webpage or track-page URL will not play. Use an audio stream you own or are authorized to play. Search-by-song-name and commercial streaming-service integrations are not implemented. There is no `/music` slash command; playback is driven by the trusted backend through the control API.

## Deployment (standard Docker)

The gateway is a normal Node.js 24 process. It holds the Discord Gateway connection, registers the slash-command catalog on boot and serves the authenticated control API. It needs no Cloudflare Containers, no Workers Paid plan and no proprietary runtime.

### Requirements

- An always-on Linux host with Docker Engine and Compose: a spare machine, a free-tier VM (for example Oracle Cloud Always Free or a GCP e2-micro) or a small VPS.
- Outbound HTTPS/WSS to Discord. The bot dials out, so slash commands need no inbound port.
- The bot's Discord role **above all eight LoftLife roles**. If Founder is deliberately kept above the bot, `/update` leaves it untouched and says so.
- `VOICE_CATEGORY_NAME` set to the category name exactly as Discord shows it. `/setup` creates `VOICE LOUNGES`, while the built-in default is `voice-lounges`; until the default is aligned, set `VOICE_CATEGORY_NAME=VOICE LOUNGES` so Join-to-Create can find the category after a restart.

### Run it

```sh
cd discord-bot
cp .env.example .env      # DISCORD_BOT_TOKEN, GUILD_ID, CONTROL_SECRET
docker compose up -d --build
docker compose logs -f
curl -fsS http://127.0.0.1:8788/health
```

Compose restarts the process after a crash or host reboot and checks `/health` until the Discord client is ready. A healthy response reports `ok: true`, the version, the bot tag, the guild name, open temporary rooms, open tickets, whether account linking is configured, whether announcements are active and whether Join-to-Create is provisioned.

### Secrets

Real values live only in `discord-bot/.env` (git-ignored) or the host's secret manager. `DISCORD_BOT_TOKEN`, `CONTROL_SECRET` (32+ random characters), `LOFTLIFE_API_URL` and `LOFTLIFE_API_SECRET` are never committed, logged or returned from an endpoint. The platform stores the same HMAC value as `DISCORD_SERVICE_SECRET`.

### Reaching the control API

The LoftLife Worker calls `BOT_CONTROL_URL` with the matching `BOT_CONTROL_SECRET`. Point it at the host's HTTPS origin. If the host has no public address, use the optional free Cloudflare Tunnel profile instead of opening a port:

```sh
CLOUDFLARE_TUNNEL_TOKEN=... docker compose --profile tunnel up -d
```

### Command registration

Commands are registered against the guild on every boot, so `/update`, `/setup` and the rest of the catalog appear once the bot connects. `npm run register` (with `DISCORD_CLIENT_ID` set) performs the same upsert without starting the gateway. Commands removed from the catalog are deleted from the guild; commands belonging to other applications are untouched.

### Auditing before changing anything

```sh
cd discord-bot
DISCORD_BOT_TOKEN=... GUILD_ID=... npm run audit
```

`npm run audit` connects read-only, dumps the current roles (position, colour, hoist, managed, permissions), categories, channels and every permission overwrite to `.discord-audit.json`, prints a Markdown audit with the changes `/update` and `/setup` would make, and runs the verification checks. It exits `0` when every check passes, `1` when one fails and `2` when it cannot run. It never writes to Discord.

### Updating

```sh
git pull
cd discord-bot
docker compose up -d --build
```

A successful `/health` response confirms the Discord client is ready and the configured guild was fetched; it does not prove voice networking works. Complete an actual voice-channel test before treating music as live.

## Environment variables

Read once by `lib/config.mjs`. Missing required values abort startup with the missing names and never print a secret.

| Name | Default | Purpose |
| --- | --- | --- |
| `DISCORD_BOT_TOKEN` | — (required) | Bot token |
| `GUILD_ID` | — (required) | Official server ID; commands only work here |
| `CONTROL_SECRET` | — (required) | Bearer secret for the control API (32+ characters recommended) |
| `PORT` | `8788` | Control API port |
| `LOFTLIFE_API_URL` | unset | Platform origin; with the secret, enables linking, tickets and announcements |
| `LOFTLIFE_API_SECRET` | unset | HMAC secret; must equal the platform's `DISCORD_SERVICE_SECRET` |
| `LINK_SYNC_STAFF_ROLES` | `true` | Apply the platform staff role |
| `LINK_SYNC_FOUNDER_ROLE` | `false` | Accepted for compatibility; the gateway still never grants Founder automatically |
| `ROLE_SYNC_RETRIES` | `2` | Retries for retryable platform requests (0–5) |
| `ANNOUNCEMENTS_ENABLED` | `true` | Run the approved-announcement poller |
| `ANNOUNCEMENT_POLL_SECONDS` | `300` | Poll interval (minimum 60) |
| `ANNOUNCEMENT_BATCH` | `5` | Items claimed per poll (1–10) |
| `TICKETS_ENABLED` | `true` | Allow `/support` |
| `TICKET_MAX_OPEN` | `2` | Open tickets per member (1–5) |
| `TICKET_STAFF_LIMIT` | `20` | Staff added to a ticket thread (1–40) |
| `TICKET_TRANSCRIPT_CHARS` | `3800` | Transcript cap (500–10000) |
| `MEMBER_ROLE_NAME` | `LoftLife \| Member` | Baseline role; legacy names are normalized |
| `CREATE_VOICE_CHANNEL_NAME` | `➕ Create a Room` | Join-to-Create lobby name |
| `VOICE_CATEGORY_NAME` | `voice-lounges` | Voice category looked up by name; must match the Discord category exactly (set `VOICE LOUNGES` for the layout `/setup` creates) |
| `MOD_LOG_CHANNEL_NAME` | `audit-log` | Audit channel fallback after the legacy aliases |
| `SUPPORT_CHANNEL_NAME` | `support-tickets` | Parsed for compatibility; ticket threads resolve `#support-tickets` by its canonical name |
| `REPORTS_CHANNEL_NAME` | `reports` | Parsed for compatibility; report threads resolve `#reports` by its canonical name |
| `ROOM_SWEEP_SECONDS` | `600` | Empty-room sweep (minimum 60) |
| `ROOM_DEFAULT_LIMIT` | `0` | Default temporary-room user limit (0–99) |
| `DISCORD_CLIENT_ID` | unset | Only for `npm run register` |

Platform-side secrets are never read by the gateway: `DISCORD_SERVICE_SECRET` (the platform's copy of `LOFTLIFE_API_SECRET`), `DATABASE_URL` (Neon, Worker only), and `BOT_CONTROL_URL` / `BOT_CONTROL_SECRET` (Worker → control API).

## Discord permissions and intents

Enable the **Server Members**, **Guild Voice States** and **Message Content** privileged intents in the Discord Developer Portal. Server Members is required for role synchronization and ticket staff lookup; Voice States for Join-to-Create; Message Content for the anti-spam check.

Grant the bot only the permissions the audit checks for:

`View Channels`, `Send Messages`, `Send Messages in Threads`, `Create Private Threads`, `Read Message History`, `Manage Roles`, `Manage Channels`, `Manage Messages`, `Manage Threads`, `Moderate Members`, `Kick Members`, `Ban Members`, `Move Members`, `Connect`, `Speak`.

The bot does **not** need `Administrator`; `npm run audit` fails if it holds it. Account linking, tickets and announcements also need `LOFTLIFE_API_URL` and `LOFTLIFE_API_SECRET`, matching the platform's `DISCORD_SERVICE_SECRET`.

Human staff permissions are attached to the roles themselves with least privilege. Only Founder holds `Administrator`. `ManageRoles` belongs to Founder, Director and Management, and the bot also enforces each tier's appointment scope and the "strictly below your own tier" rule. Head-level names no longer exist: the previous Head Administrator / Head Moderator / Head Developer tiers are mapped into Administrator, Moderator and Support respectively by `/update`. Junior Administrator and Trial Moderator are mapped into Administrator and Moderator, so an old "junior" role does not survive as a separate lower tier.

## Security

- **No secrets in code or the client.** Token, `CONTROL_SECRET` and the HMAC secret are environment-only. Nothing secret is returned by `/health`, an interaction or a control endpoint, and the Vite client never receives them.
- **Service authentication.** Platform requests are HMAC-SHA256 signed over `<timestamp>.<body>` (or `<METHOD> <path>` for GET). The platform rejects a missing, stale (60-second window) or mismatched signature with constant-time comparison.
- **Control API.** `Authorization: Bearer <CONTROL_SECRET>` compared in constant time, 120 requests per minute per IP, 16 kB JSON body cap, no stack traces in responses.
- **Least privilege.** Role permissions and bot permissions are both deliberately narrow; `Administrator` is Founder-only and not required by the bot.
- **Rate limiting and duplicate protection.** `/link-account` has a three-second per-member cooldown; a member may hold a bounded number of open tickets; Join-to-Create allows one room per member; the announcement claim is atomic; command registration removes stale commands.
- **Resilience.** Discord REST retries (3, 15-second timeout), login backoff that exits on a permanently invalid token or intent, shard reconnect logging, graceful SIGTERM shutdown, platform request retries for 429/5xx with backoff.
- **Logging.** Structured logs redact tokens, bearer headers and secret-looking values; no request body, transcript or note content is written to logs.
- **Privacy.** `/player-info` shows another member's link only to staff, and staff see the platform staff role but never an email or credential. Ticket threads are membership-scoped private threads. Staff notes never enter the player-visible thread.

## Verification status

- **125 gateway unit tests pass** (`cd discord-bot && npm test`): the eight roles, colours, prefix normalization, alias mapping and 41-role migration, appointment scope and Founder protection, capability checks, every channel's access rule, setup idempotency and legacy reuse, role reconciliation (create/rename/migrate/delete/retain/ordering/colour/bitfield verification), command catalog and payload registration, control-API authentication, support status transitions and staff notes, approved-only announcement validation and dedupe, room naming and recovery, and the read-only audit checks.
- **Platform Discord tests pass**: 12 tests across `server/test/discord-link.test.mjs` and `server/test/discord-tickets.test.mjs`, including rejected unsigned service requests, ticket round trips, status transitions, claim-once announcements, draft rows never claimed and failure reporting. `npx tsc --noEmit` passes.
- **`npm run audit`** is the live-guild verification path; it is read-only and exits `1` on a failed check.

**Not verified in this session:** the live official guild has not been connected to, so role creation, channel provisioning, permission overwrites, command registration against Discord, an actual `/link-account`, live voice-room creation, real ticket threads and screenshots of the Discord role list or permission tests do not exist here. Those require `DISCORD_BOT_TOKEN` and `GUILD_ID` on a host; run `npm run audit`, then `/update` and `/setup`, then the manual checklist in `docs/DISCORD-ROLES.md`. Do not treat this document as evidence of a live run.

## Planned modules

1. **OAuth2 linking** instead of the one-time-code flow, if redirect-based linking is preferred later.
2. **Membership outbox**: an authoritative LoftLife-to-Discord event queue for city membership with retries and admin-visible job status (the announcement outbox is implemented; city membership is not).
3. **Persisted city resource mappings**: store the provisioned category/channel/role IDs against the LoftLife world ID.
4. **Owner transfer, rename, suspend and delete** orchestration for city spaces from the game backend.
5. **Warning history and appeals** with a member-visible case record beyond the audit log.
6. **Admin job status** for role sync and announcement delivery.
