# LoftLife Discord — One-Bot Architecture

The official LoftLife Discord bot combines community automation, temporary voice rooms, moderation foundations and music playback under one Discord application.

## Components

- **Gateway service (`discord-bot/`)**: a long-running Node.js 24 process that holds the Discord Gateway connection, registers the slash-command catalog on boot, provisions roles and channels, and serves the authenticated control API.
- **Docker image (`discord-bot/Dockerfile`)**: the same process packaged to run on any standard Docker host — a spare machine, a free-tier VM or a small VPS. It has no Cloudflare runtime dependency.
- **LoftLife Worker (`loftlife`)**: the Neon-backed platform API, including the `/api/discord/service/*` endpoints the gateway calls. Unchanged.
- **Secrets**: `DISCORD_BOT_TOKEN`, `CONTROL_SECRET` and `LOFTLIFE_API_SECRET` are environment variables on the host. They are never committed, logged or returned from an endpoint.

## Features implemented

- `/setup` provisions the executive, development, administration, moderation, support and community & operations categories plus the public community and voice lounges, the branded embeds, the notification role picker and the Join-to-Create lobby. It moves and renames legacy channels in place, re-asserts every access rule on each run, verifies the result against Discord and only removes empty duplicates it created.
- `/update` reconciles the 41-role hierarchy across Executive Leadership, Development, Administration, Moderation, Support, Community & Operations and Community Members, including each role's exact pink → purple → blue shade and Discord permissions. Legacy aliases are renamed in place, obsolete roles are migrated and then deleted, and Founder is protected from every lower tier. The three working roles outside the ladder (`City Creator`, `Event Notifications`, `Update Notifications`) are kept in place. The complete model is in [`DISCORD-ROLES.md`](./DISCORD-ROLES.md).
- 22 slash commands covering administration, moderation, support and room ownership. Every command re-checks the caller's roles server-side; a raw Discord `Administrator` bit is not enough — only the server owner or a Founder is a platform administrator.
- Automatically grants `Guest` (onboarding access) when someone joins; linking then grants `LoftLife Member` + `Verified Member` and removes `Guest`.
- Join-to-Create: joining `➕ Create a Room` creates a private voice room and paired text chat, moves the member in, and posts a control panel. Owners can rename, limit, lock, unlock, invite, kick and delete. Empty rooms are deleted, swept periodically, and rebuilt after a restart from Discord state.
- Account linking with LoftLife through a signed service API: `/link`, `/unlink`, `/whois`, `/sync`. The platform's active-player flag, approved city ownership and staff role reconcile `Player`, `City Creator` and the matching staff tier in both directions, so promotions and demotions take effect and revoked access disappears. Founder never auto-grants unless explicitly enabled. Role changes are posted to `#administrative-logs` and appended to `ll_discord_role_sync_audit`.
- Basic rapid-message anti-spam deletes the triggering message, applies a short timeout and logs the action. Staff are exempt.
- Music playback through the authenticated control API: the gateway joins the requesting member's voice channel. The image includes `opusscript` for Opus encoding and `ffmpeg-static` for audio transcoding.
- Structured logs with token redaction, graceful SIGTERM shutdown, Discord login retry with backoff, and rate-limited control endpoints.

## Music source and playback boundary

`/music play` currently accepts a direct HTTPS audio-stream URL that responds with an audio content type. The bot does not extract or rip audio from video/music platform pages, and a normal webpage or track-page URL will not play. Use an audio stream you own or are authorized to play. Search-by-song-name and commercial streaming-service integrations are not implemented in this version.

## Deployment (standard Docker)

The gateway is a normal Node.js 24 process. It holds the Discord Gateway
connection, registers the slash-command catalog on boot and serves the
authenticated control API. It needs no Cloudflare Containers, no Workers Paid
plan and no proprietary runtime.

### Requirements

- An always-on Linux host with Docker Engine and Compose: a spare machine, a
  free-tier VM (for example Oracle Cloud Always Free or a GCP e2-micro) or a
  small VPS.
- Outbound HTTPS/WSS to Discord. The bot dials out, so slash commands need no
  inbound port.
- The bot's Discord role above every department role it manages, but below `Founder` and `Co-Founder`.

### Run it

```sh
cd discord-bot
cp .env.example .env      # DISCORD_BOT_TOKEN, GUILD_ID, CONTROL_SECRET
docker compose up -d --build
docker compose logs -f
curl -fsS http://127.0.0.1:8788/health
```

Compose restarts the process after a crash or host reboot and checks `/health`
until the Discord client is ready. A successful response reports `ok: true`, the
bot tag and the guild name.

### Secrets

Real values live only in `discord-bot/.env` (git-ignored) or the host's secret
manager. `DISCORD_BOT_TOKEN`, `CONTROL_SECRET` (32+ random characters),
`LOFTLIFE_API_URL` and `LOFTLIFE_API_SECRET` are never committed, logged or
returned from an endpoint. The platform stores the same HMAC value as
`DISCORD_SERVICE_SECRET`.

### Reaching the control API

The LoftLife Worker calls `BOT_CONTROL_URL` with the matching
`BOT_CONTROL_SECRET`. Point it at the host's HTTPS origin. If the host has no
public address, use the optional free Cloudflare Tunnel profile instead of
opening a port:

```sh
CLOUDFLARE_TUNNEL_TOKEN=... docker compose --profile tunnel up -d
```

### Commands

Commands are registered against the guild on every boot, so `/update`, `/setup`
and the rest of the catalog appear once the bot connects. `npm run register`
(with `DISCORD_CLIENT_ID` set) performs the same upsert without starting the
gateway.

`/update` and `/setup` are idempotent and verify their own result against
Discord: role colours, hoisting and permission bitfields are read back, existing
channels are moved and renamed in place, and every access overwrite is
re-checked.

### Updating

```sh
git pull
cd discord-bot
docker compose up -d --build
```

A successful `/health` response confirms the Discord client is ready and the
configured guild was fetched; it does not prove voice networking works. Complete
an actual voice-channel test before treating music as live.

## Discord permissions and intents

Enable Server Members, Guild Voice States and Message Content privileged intents in the Discord Developer Portal. Grant the bot only the permissions required for the enabled features: View Channels, Manage Channels, Manage Roles, Move Members, Connect, Speak, Send Messages, Read Message History, Manage Messages, Manage Threads, Manage Events, Moderate Members, Kick Members and Ban Members. The bot role must sit above every department role it manages and below Founder and Co-Founder, which stay above the bot by design. Account linking also needs `LOFTLIFE_API_URL` and `LOFTLIFE_API_SECRET`, matching the platform's `DISCORD_SERVICE_SECRET`.

Human staff permissions are attached to the roles themselves with least privilege: only Founder carries `Administrator`; `ManageGuild` is Co-Founder only; `ManageRoles` belongs to executive leadership (Founder through Assistant Director). Head Administrator carries administration and moderation bits but no `Administrator`, `ManageGuild` or `ManageRoles`. Development roles carry technical coordination bits only — never kick, ban or moderation. Administration and Moderation carry the member-management bits, with Junior Administrator and Trial Moderator limited to timeouts and message cleanup. Support carries `ManageThreads`; Community & Operations carries `ManageEvents`/`ManageThreads`. Community, `City Creator` and notification roles carry none. Commands enforce both rank and the capability the command needs, so a Junior Administrator cannot ban and a Trial Moderator cannot kick.

## Verification status

The logic that does not need a live guild is covered by 116 unit tests (`discord-bot/test/`) plus the platform linking integration test (`server/test/discord-link.test.mjs`). These prove all 41 roles and their exact shades, the permission capability matrix, alias renaming, obsolete-role migration and deletion, idempotency, ordering, access rules for every channel, Founder protection, moderation guards, notification self-assignment refusal for staff roles, embed coverage, room naming and restart recovery, command registration payloads, control-API authentication and validation, and signed service requests.

Not yet verifiable from this repository: role application and channel creation against a real guild, live voice-room creation and permission overwrites, command registration, and an actual Discord `/link`. Those require a staging guild and the deployment below; do not advertise them as verified until that run is complete.

## Planned modules

1. Moderation: warning history, configurable AutoMod rules, timeouts, bans, message cleanup, audit log and appeals.
2. Community onboarding: welcome messages, verified/member roles, self-assignable interest roles, account linking and onboarding checks.
3. Support: private tickets, report intake, staff assignment, close/reopen and transcript retention controls.
4. Voice: Join-to-Create, owner controls, temporary room cleanup and music lounges.
5. Music: queue, pause/resume/skip/stop and permitted audio sources.
6. LoftLife integration: account linking, player/city membership synchronization, per-city Discord categories and event/status announcements.
