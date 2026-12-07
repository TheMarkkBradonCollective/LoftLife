# LoftLife Discord — One-Bot Architecture

The official LoftLife Discord bot combines community automation, temporary voice rooms, moderation foundations and music playback under one Discord application.

## Components

- **Existing Cloudflare Worker (`loftlife-discord`)**: signed Discord interactions, slash commands, role/channel provisioning and Discord REST operations.
- **Cloudflare Container Worker (`loftlife-discord-gateway`)**: persistent Node.js Discord Gateway connection, Join-to-Create events, temporary-room cleanup, moderation events and voice playback.
- **Container image (`discord-bot/`)**: the Node.js process packaged as a Docker image and run by Cloudflare Containers.
- **Secrets**: `DISCORD_BOT_TOKEN` and `CONTROL_SECRET` are Cloudflare Worker secrets. They are passed into the container at startup and never committed.

The game Worker named `loftlife` is separate and must not be overwritten.

## Features implemented

- `/setup` provisions the leadership, administration, moderation, support, events and community categories, branded embeds, the notification role picker and the Join-to-Create lobby. It moves and renames legacy channels in place, re-asserts every access rule on each run, verifies the result against Discord and only removes empty duplicates it created.
- `/update` reconciles the fifteen-tier hierarchy Founder → Directors → Management → Administrators → Head Moderator → Moderator → Support Team → City Creator → Verified Member → LoftLife Member → Player → Guest → Event Team → Event Notifications → Update Notifications, including colours and Discord permissions. Legacy aliases are renamed in place, obsolete roles are migrated and then deleted, and Founder is protected from every lower tier. The complete model is in [`DISCORD-ROLES.md`](./DISCORD-ROLES.md).
- 22 slash commands covering administration, moderation, support and room ownership. Every command re-checks the caller's roles server-side; a raw Discord `Administrator` bit is not enough — only the server owner or a Founder is a platform administrator.
- Automatically grants `Guest` (onboarding access) when someone joins; linking then grants `LoftLife Member` + `Verified Member` and removes `Guest`.
- Join-to-Create: joining `➕ Create a Room` creates a private voice room and paired text chat, moves the member in, and posts a control panel. Owners can rename, limit, lock, unlock, invite, kick and delete. Empty rooms are deleted, swept periodically, and rebuilt after a restart from Discord state.
- Account linking with LoftLife through a signed service API: `/link`, `/unlink`, `/whois`, `/sync`. The platform's active-player flag, approved city ownership and staff role reconcile `Player`, `City Creator` and the matching staff tier in both directions, so promotions and demotions take effect and revoked access disappears. Founder never auto-grants unless explicitly enabled. Role changes are posted to `#internal-operations` and appended to `ll_discord_role_sync_audit`.
- Basic rapid-message anti-spam deletes the triggering message, applies a short timeout and logs the action. Staff are exempt.
- Music playback through the authenticated control API: the gateway joins the requesting member's voice channel. The image includes `opusscript` for Opus encoding and `ffmpeg-static` for audio transcoding.
- Structured logs with token redaction, graceful SIGTERM shutdown, Discord login retry with backoff, and rate-limited control endpoints.

## Music source and playback boundary

`/music play` currently accepts a direct HTTPS audio-stream URL that responds with an audio content type. The bot does not extract or rip audio from video/music platform pages, and a normal webpage or track-page URL will not play. Use an audio stream you own or are authorized to play. Search-by-song-name and commercial streaming-service integrations are not implemented in this version.

## Cloudflare Containers deployment

Cloudflare Containers runs the Gateway's existing Docker image. The separate Worker in `discord-bot/cloudflare/worker.ts` routes authenticated control requests to one Durable Object-backed container.

### One-click deployment workflow

After PR #40 is merged into the repository's default branch:

1. In GitHub, open **Settings → Secrets and variables → Actions**.
2. Add a repository secret named `CLOUDFLARE_API_TOKEN`. It needs Cloudflare Workers product-level **Admin** access on the LoftLife account because the workflow creates the new Gateway Worker and deploys it.
3. Open **Actions → Deploy LoftLife Discord Gateway → Run workflow**, select `deploy`, and run it.
4. The workflow deploys the Gateway, generates a random `CONTROL_SECRET`, and securely writes the matching control secret and Gateway URL to the existing `loftlife-discord` Worker.
5. In Cloudflare, open `loftlife-discord-gateway` → **Settings → Variables and Secrets** and add `DISCORD_BOT_TOKEN` as a secret using the current bot token. Do not put the token in GitHub, chat, or source files.

The workflow also generates a second service secret and sets it as `LOFTLIFE_API_SECRET` on the gateway and `DISCORD_SERVICE_SECRET` on the `loftlife` Worker, which is what enables account linking. It intentionally does not store or request the Discord bot token; add it directly in Cloudflare after the workflow succeeds.

### Configure secrets

The deployment workflow creates and shares a fresh `CONTROL_SECRET` between the two Workers. After it finishes, add the existing Discord bot token to the new Gateway Worker as a Cloudflare secret named `DISCORD_BOT_TOKEN`. Never commit or paste it into chat.

For a manual deployment, from the `discord-bot` directory, set both secrets on the new Worker (never commit or paste them into chat):

```sh
npx wrangler secret put DISCORD_BOT_TOKEN
npx wrangler secret put CONTROL_SECRET
```

Use the existing Discord bot token only in the secret prompt. Generate a separate long random value for `CONTROL_SECRET`. The `GUILD_ID` is already configured in `wrangler.jsonc`.

### Deploy

Prerequisites: Docker must be running locally and Wrangler must be available.

```sh
cd discord-bot
npx wrangler deploy
```

Wrangler builds and pushes the Docker image with the Worker. The first container may take several minutes to provision. Check its health at the deployed Worker URL plus `/health`.

The Worker uses a six-hour inactivity timeout and a five-minute scheduled health request to keep the Gateway process available. This requires Cloudflare Workers Paid: Containers are not included on the Free plan, and the Durable Object scheduling policy is currently public beta. With the five-minute ping keeping the 1 GiB container awake around the clock, a 30-day month is approximately $6.26 in memory charges after the included 25 GiB-hours, plus about $0.68 in provisioned-disk charges after the included 200 GB-hours. The $5 Workers Paid plan is separate, and Worker/Durable Object usage, CPU, and egress may add more. This is an estimate, not a total bill. The container starts as `basic` (1 GiB memory) to give the Node.js Discord client and audio processing more headroom. The Durable Object scheduling policy selects the image and instance size in the Durable Object code; the single stable Durable Object name in this design keeps one Gateway process for the server. Cloudflare can still stop active containers for host maintenance or other platform events; the bot must reconnect when the container restarts. Cloudflare does not guarantee uninterrupted container uptime.

### Connect the existing interaction Worker

After the Gateway Worker deploys:

1. Set `BOT_CONTROL_URL` on the existing `loftlife-discord` Worker to the new Gateway Worker URL.
2. Set `BOT_CONTROL_SECRET` on `loftlife-discord` to exactly the same private value used for the Gateway Worker's `CONTROL_SECRET`.
3. Keep both values in Cloudflare secret/variable storage; never put them in frontend code or Discord messages.
4. Register the updated slash commands by running the existing `/update` command as a server administrator.
5. Test Join-to-Create and permitted audio playback in a private test voice channel.

The Gateway container needs outbound internet access for Discord Gateway WebSockets and voice UDP. A successful `/health` response confirms the Discord client is ready and the configured guild/channels were fetched; it does not prove Discord voice networking works. Complete an actual voice-channel test before treating music as live.

## Discord permissions and intents

Enable Server Members, Guild Voice States and Message Content privileged intents in the Discord Developer Portal. Grant the bot only the permissions required for the enabled features: View Channels, Manage Channels, Manage Roles, Move Members, Connect, Speak, Send Messages, Read Message History, Manage Messages, Manage Threads, Manage Events, Moderate Members, Kick Members and Ban Members. The bot role must sit above Founder and every role it manages. Account linking also needs `LOFTLIFE_API_URL` and `LOFTLIFE_API_SECRET`, matching the platform's `DISCORD_SERVICE_SECRET`.

Human staff permissions are attached to the roles themselves: Founder carries `Administrator`; Directors carry `ManageRoles`/`ManageChannels`/`ManageThreads`/`ManageEvents`; Management carries the channel, thread and event bits; Administrators carry the moderation bits but not `ManageRoles`; Head Moderator/Moderator carry moderation bits; Support Team carries `ManageThreads`; Event Team carries `ManageEvents`. Community and notification roles carry none.

## Verification status

The logic that does not need a live guild is covered by 91 unit tests (`discord-bot/test/`) plus the platform linking integration test (`server/test/discord-link.test.mjs`). These prove the full hierarchy and colour/permission policy, alias renaming, obsolete-role migration and deletion, idempotency, ordering, access rules for every channel, Founder protection, moderation guards, notification self-assignment refusal for staff roles, embed coverage, room naming and restart recovery, command registration payloads, control-API authentication and validation, and signed service requests.

Not yet verifiable from this repository: role application and channel creation against a real guild, live voice-room creation and permission overwrites, command registration, and an actual Discord `/link`. Those require a staging guild and the deployment below; do not advertise them as verified until that run is complete.

## Planned modules

1. Moderation: warning history, configurable AutoMod rules, timeouts, bans, message cleanup, audit log and appeals.
2. Community onboarding: welcome messages, verified/member roles, self-assignable interest roles, account linking and onboarding checks.
3. Support: private tickets, report intake, staff assignment, close/reopen and transcript retention controls.
4. Voice: Join-to-Create, owner controls, temporary room cleanup and music lounges.
5. Music: queue, pause/resume/skip/stop and permitted audio sources.
6. LoftLife integration: account linking, player/city membership synchronization, per-city Discord categories and event/status announcements.
