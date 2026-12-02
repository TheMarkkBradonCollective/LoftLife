# LoftLife Discord Gateway

The gateway is a separate, long-running Node.js service for the one official LoftLife Discord server.

## Existing capabilities

- Guild connection and health check at `GET /health`.
- Automatic baseline member role assignment.
- Join-to-create temporary voice rooms with paired temporary text chats; both are removed when the voice room becomes empty.
- `/setup` provisions the official server categories/channels, idempotent welcome/rules/announcement/role-picker embeds, opt-in community roles, and the Join-to-Create lobby.
- Authenticated audio control endpoints.
- Basic rapid-message moderation.
- Private player-city category provisioning and city-scoped role controls.

## City-space controls

All endpoints below require:

`Authorization: Bearer <CONTROL_SECRET>`

They are service-to-service endpoints. **Never call them directly from browser code or expose `CONTROL_SECRET` to players.** The Cloudflare Worker/game backend must authorize the LoftLife account, resolve its linked Discord user ID, and relay the operation server-side.

### Provision a city

`POST /control/cities/provision`

```json
{
  "cityId": "world-id-from-loftlife",
  "name": "Los Angeles",
  "ownerDiscordId": "123456789012345678"
}
```

Idempotently creates (or reconciles) one private category, three city-scoped roles (Owner, Staff, Member), and four channels:

- `#city-announcements` — members can read; only owner/staff can post.
- `#city-chat` — city members.
- `#events` — city members.
- `#staff-room` — owner and staff only.

The category denies visibility to `@everyone`. The owner receives all three city roles. The response includes category, role, and channel IDs; persist these against the LoftLife world ID in the authoritative database.

### Grant or revoke city access

`POST /control/cities/membership`

```json
{
  "cityId": "world-id-from-loftlife",
  "discordUserId": "123456789012345678",
  "action": "join",
  "role": "member"
}
```

- `action`: `join` or `leave`
- `role`: `member`, `staff`, or `owner`

A leave operation removes all three city-scoped roles. A join operation grants only the requested role. For staff/owner promotion, the backend should first revoke the old city role and then grant the new role as part of a durable sync workflow.

### Archive a city

`POST /control/cities/archive`

```json
{ "cityId": "world-id-from-loftlife" }
```

Locks the category against ordinary members and renames it as archived. This intentionally preserves channel history rather than silently deleting it.

## Configuration and Discord permissions

Copy `.env.example` into the service's secret environment. Required values are `DISCORD_BOT_TOKEN`, `GUILD_ID`, and a high-entropy `CONTROL_SECRET`.

The bot needs the Guilds, Guild Members, Guild Voice States, Guild Messages, and Message Content privileged intents enabled as appropriate in the Discord Developer Portal. Its server role needs Manage Channels, Manage Roles, View Channels, Send Messages, Read Message History, Connect, Speak, and the existing voice-room permissions. Keep the bot's role above the city roles it manages. Do not grant Administrator unless separately justified.

## Important integration boundary

This gateway does not itself authenticate LoftLife players or know which users belong to which cities. Its protected control endpoints accept commands from the trusted game backend only. The backend must be the source of truth for city ownership, membership, moderation status, and Discord OAuth account links.

The following are still required for a complete product integration:

1. Discord OAuth2 link/unlink flow in the Cloudflare Worker, with state/PKCE, uniqueness constraints, and safe token handling.
2. Neon tables for account links, city resource IDs, durable sync jobs/outbox, and audit events.
3. Backend authorization that derives Discord IDs from the signed-in LoftLife account; no client-supplied Discord ID may grant access.
4. Transactional event creation for city membership, staff, owner transfer, rename, suspension, and deletion.
5. Retry/backoff, periodic reconciliation, admin-visible status, and tests for cross-city privacy.
6. LoftLife account settings and city-owner UI.

Discord remains optional. A Discord outage must never block LoftLife login, city entry, or gameplay.


## Official platform role update

Set `DISCORD_CLIENT_ID` to the Discord application (client) ID. Register the guild command with:

```sh
npm run register
```

Restart the gateway, then run `/update` in the official LoftLife server as a server administrator. The command defers its response immediately, then creates/reconciles the platform roles in this order (highest to lowest): Founder, Directors, Management, Head Administrator, Administrators, Head Moderator, Moderators, Support Team, Event Team, Verified Member, LoftLife Member, Guest. The old `LoftLife Administration` role is renamed to `Head Administrator` when no role with the new name already exists. Existing legacy/duplicate roles are moved below Guest rather than deleted.

The command requires the bot to have **Manage Roles**, and the bot's role must be above every role it manages. Managed platform roles are created with no Discord permissions by default; platform authority must be granted deliberately by server owners. Existing legacy/duplicate roles are not deleted automatically. The command does not assign Founder to anyone; assign that role manually to the authorized founder account after verifying identity.


## Official server layout and onboarding

After deploying the gateway and registering commands, run `/setup` as a server administrator in the official server. It reuses matching channels and posts or updates its own marked embeds in:

- **START HERE**: `#welcome`, `#rules`, `#choose-your-roles`
- **COMMUNITY**: `#announcements`, `#general-chat`, `#introductions`, `#events`
- **VOICE LOUNGES**: `➕ Create a Room`

The role picker offers opt-in `Events`, `Game Nights`, `Development Updates`, and `Creator Community` roles. These are notification/community-interest roles, not staff permissions. Members can change selections from the same menu. Joining the voice lobby creates a temporary voice room and companion text chat; both are deleted when the voice room becomes empty. The bot needs Manage Channels, Manage Roles, View Channel, Send Messages, Read Message History, Connect, and Speak permissions for these workflows.
