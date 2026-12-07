# LoftLife Discord Community Integration

_Status: The gateway now runs the official eight-role hierarchy (`LoftLife | Founder` → `LoftLife | Member`) with direct mapping from the platform's six staff roles, a seven-category community and staff layout plus the preserved voice lounges, verified access rules, Join-to-Create with restart recovery, 26 commands, private support tickets and member reports persisted through signed service routes, and an approved-only announcement outbox. Account linking uses a one-time code from the game, with the platform as the only authority for staff role, city ownership and player status. City spaces and archive controls are unchanged. Still open: the authoritative city-membership outbox, persisted city resource mappings, owner-transfer lifecycle, OAuth2 linking, admin-visible sync job status, and a recorded live run against the official guild. The role model and channel matrix are in [`DISCORD-ROLES.md`](./DISCORD-ROLES.md); the operational guide is [`DISCORD-BOT.md`](./DISCORD-BOT.md)._

**Community invite:** https://discord.gg/X4nADtJxK

## Goal

Create one official **LoftLife Official** Discord server that acts as the community hub outside the game. Approved player-created cities can receive their own private Discord category inside that server. This is a shared community system, not a separate Discord server for every city.

Discord is optional. LoftLife's in-game chat, DMs, parties, and social features remain available and are not replaced by Discord.

## Product experience

### Official server structure

- **INFORMATION** — `#welcome`, `#announcements`, `#rules`, `#updates`, `#game-information`.
- **COMMUNITY** — `#general`, `#introductions`, `#media`, `#suggestions`, `#questions`.
- **LOFTLIFE GAME** — `#game-news`, `#building-updates`, `#character-updates`, `#events`, `#player-help`.
- **CITY CREATORS** — `#creator-announcements`, `#creator-discussion`, `#asset-updates`, `#creator-support` (private).
- **SUPPORT** — `#support-tickets` (private), `#bug-reports`, `#account-help`, `#technical-support`.
- **STAFF** — `#staff-announcements`, `#staff-chat`, `#moderation`, `#reports`, `#staff-resources`, `#audit-log` (private).
- **DEVELOPMENT** — `#development-updates`, `#testing`, `#release-notes`, `#known-issues`.
- **VOICE LOUNGES** — Join-to-Create lobby and temporary-room guide.

Access rules for every channel, including the @everyone level and each role, are tabulated in [`DISCORD-ROLES.md`](./DISCORD-ROLES.md#categories-and-channels).

### City category template

When an eligible city owner requests and receives an approved Discord space, the bot creates a category such as `CITY • Los Angeles · <suffix>` with a starter set:

- `#city-announcements` — owner and authorized city staff can post; city members can read.
- `#city-chat` — city members.
- `#events` — city events and notices.
- `#staff-room` — city owner and assigned staff only.
- `#applications` — optional, if the city uses applications.
- `#reports` — optional private intake channel or, preferably, the bot's private report thread flow.

The gateway also creates three city-scoped roles (`LL Owner`, `LL Staff`, `LL Member`) and denies `@everyone` at category level. The template should be configurable by the city owner within platform limits. Keep the default small and useful; do not create empty channels for every possible use.

## Roles and permission boundaries

### Platform roles

The Discord side uses exactly eight roles, highest first:

| Role | Source | Purpose |
| --- | --- | --- |
| `LoftLife \| Founder` | Server owner / platform founder | The only role with Discord `Administrator`. Never granted automatically. |
| `LoftLife \| Director` | Platform `director` | Leadership oversight and staff appointments. |
| `LoftLife \| Management` | Platform `management` | Daily operations; appoints Moderator and Support. |
| `LoftLife \| Administrator` | Platform `administrator` | Administration channels, reports, kicks and bans. |
| `LoftLife \| Moderator` | Platform `moderator` | Moderation channels, timeouts and message cleanup. |
| `LoftLife \| Support` | Platform `support` | Support tickets and player help. |
| `LoftLife \| City Creator` | Approved city ownership in the platform | Private creator channels. Granted by the platform only. |
| `LoftLife \| Member` | Joining the server | Baseline community role; no permissions. |

The six platform staff roles map directly onto the six Discord staff roles; there is no second authorization system and no extra tiers. Game permissions are always enforced by the backend, never by a Discord role. A recorded senior-moderator department scope remains a platform fact and does not create a separate Discord role.

Only Founder holds `Administrator`. `ManageRoles` belongs to Founder, Director and Management, and each manager may only appoint the tiers in its scope (Director appoints Management downwards, Management appoints Moderator and Support). Founder can only be managed by the server owner. City Creator and Member are automation-only and cannot be assigned by hand.

The previous 41-role ladder is migrated into these eight roles: aliases are renamed in place, members of leftover roles are migrated and verified, and the old role is then deleted. Integration-managed roles and roles whose members could not all be migrated are retained and reported. Development and community-operations tiers fold into Support (staff visibility, no moderation); Content Creator and Partnership Manager fold into Member.

### Per-city roles

- City Owner
- City Co-Owner / Administrator
- City Moderator / Staff
- City Member

City roles are scoped to one city. A city owner can manage that city's channels and assign city staff, but cannot:
- edit the official server's global roles or channels;
- manage another city's category, members, or roles;
- grant themselves platform administrator privileges;
- override LoftLife account bans or platform-level safety restrictions.

Platform staff access should be narrowly granted, logged, and used for safety/support rather than routine city management. Do not make every platform staff member a Discord server administrator.

## Membership and account linking

1. A player optionally links Discord from LoftLife account settings. The platform issues a one-time 8-character code, valid for 10 minutes, stored only as a SHA-256 digest; the player redeems it with `/link-account`. There is no OAuth2 redirect flow in this build.
2. The gateway calls the signed service API to verify the code and receive the account handle, live player status, approved city ownership and platform staff role. It never reads the platform database and never receives a password or access token.
3. The platform is the only authority for the resulting roles: `LoftLife | Member` for everyone, the matching staff role, and `City Creator` for approved ownership. Founder is never granted automatically.
4. When a player joins a city in LoftLife, the integration should queue a role/channel permission sync for that city's Discord role. **This outbox is not implemented yet**; the control API exposes an authenticated city-membership endpoint, but the authoritative event queue and reconciliation worker remain open.
5. When a player leaves, is removed, or loses city membership, the city-specific role and access must be revoked. Same limitation: manual/control-API today, event-driven later.
6. Unlinking Discord removes the game-derived roles but keeps `LoftLife | Member`; the LoftLife account is untouched and the player can reconnect with a fresh code.
7. Discord outages or rate limits must not block game login, city entry, or gameplay. The gateway retries retryable platform requests, and linking/tickets/announcements degrade to a clear message when the platform is unavailable.
8. Staff promotions and demotions reconcile in both directions on `/verify`, `/sync` and link, including removing a role the platform no longer authorizes.

Do not automatically invite every game player to Discord or require Discord to play.

## City lifecycle

- **Eligibility:** only an active, approved player-created city with a valid owner can request a category. Platform moderation can suspend the integration for a city.
- **Creation:** the authenticated control API runs an idempotent provisioning job that creates the category, starter channels, permission overwrites, and city roles; the resulting Discord IDs are returned to the caller.
- **Owner transfer:** update owner permissions only after the authoritative LoftLife ownership change succeeds.
- **Rename:** update category display name safely; retain stable internal city ID mapping.
- **Member changes:** the control API can grant or revoke a city role today; an event-driven queue with retries and periodic reconciliation is still required.
- **Closure/deletion:** revoke member access immediately, then archive the category according to a documented retention policy. Archiving denies `@everyone`, removes role overwrites and prefixes `ARCHIVED • `; it does not delete history.
- **Category capacity:** Discord categories have channel-count limits. Enforce a template cap (the starter set is four channels) and offer controlled channel management rather than unlimited creation.

## Technical architecture

The integration uses the existing LoftLife stack and account/city authority:

- **Game backend:** the existing Node/Express API and database remain the source of truth for accounts, city ownership, membership, and platform roles.
- **Cloudflare Worker:** owns the Neon-backed `/api/discord/*` routes, including the signed `/api/discord/service/*` endpoints the gateway calls. It never exposes bot credentials to the client.
- **Neon/Postgres:** production persistence for Discord links, link codes, the role-sync audit trail, support tickets and their notes, and the announcement outbox. The Node development backend mirrors the same tables in SQLite.
- **Discord gateway (`discord-bot/`):** a separately deployed long-running service. It receives only signed service requests and Discord gateway events, holds no platform credentials beyond the HMAC secret, and never puts the bot token in browser code, Vite variables, the repository, or a Worker response.
- **Outbox:** implemented for announcements (`ll_discord_announcements`, atomic claim so two instances cannot double-post). **Not implemented** for city membership or role synchronization.
- **Reconciliation:** `/update`, `/setup`, `/verify`, `/sync` and the account-role reconciliation are implemented and idempotent; scheduled drift repair and admin-visible job status are not.
- **Observability:** structured logs with token redaction, `/health` readiness (rooms, open tickets, linking and announcement state), the `#audit-log` channel and `ll_discord_role_sync_audit`.

### Data records

Implemented:

- `ll_discord_links` — LoftLife user ID ↔ Discord user ID, username, linked/updated timestamps. No token.
- `ll_discord_link_codes` — SHA-256 digest of the one-time code, owner, created/expires/consumed timestamps.
- `ll_discord_role_sync_audit` — append-only role grant/revoke/create/delete/retain events, joined to the account when a link exists.
- `ll_discord_tickets` — ticket/report record: category, subject, status, assignee, thread/channel IDs, transcript, opened/updated/closed timestamps. The LoftLife account is resolved from the link table; a caller-supplied user ID is ignored.
- `ll_discord_ticket_notes` — append-only staff notes with author and timestamp.
- `ll_discord_announcements` — outbox: kind, title, body, version, status (`draft`/`approved`/`published`/`failed`), approval/publication timestamps, message ID, sanitized error.

Still suggested, not implemented:

- `discord_guild_config` — official guild ID and configured global role/channel IDs (currently environment variables and Discord state).
- `discord_city_spaces` — LoftLife city ID ↔ category/channel/role IDs and lifecycle status.
- `discord_sync_jobs` — event type, target, idempotency key, attempts, status, next retry.

## Security, privacy, and safety requirements

- Enforce city membership and role authorization from LoftLife's database, never from client-supplied role names or Discord display names.
- Use least-privilege Discord bot permissions. The bot needs View Channels, Send Messages, Send Messages in Threads, Create Private Threads, Read Message History, Manage Roles, Manage Channels, Manage Messages, Manage Threads, Moderate Members, Kick Members, Ban Members, Move Members, Connect and Speak — and explicitly **not** `Administrator`.
- The bot's own Discord role must sit **above all eight LoftLife roles** so it can create, position and assign them. Founder is owner-managed and never assignable by the bot.
- Validate and normalize city names; prevent mentions, impersonation, mass-pings, and malformed channel names. Ticket and report text strips control characters and mentions and is length-capped.
- Prevent cross-city visibility by default-denying `@everyone` on private city categories and explicitly granting only the intended roles.
- Test permission overwrites for owner, staff, member, non-member, guest, banned player, and platform moderator cases. `npm run audit` performs the read-only part of this against the live guild.
- Rate-limit owner channel/role operations and enforce category/channel quotas (control API: 120 requests/minute per IP, 16 kB bodies).
- Log permission and ownership changes. Never log OAuth secrets, bot tokens, staff notes, transcripts or private message content.
- Provide reporting and moderation escalation paths. A Discord moderation action never becomes an in-game punishment automatically; `/report` and `/support` are private, and the audit log records the in-game effect as none.

## Delivery phases

### Phase 0 — Prerequisites
- [x] Audit and document the gateway architecture (`discord-bot/`, this file and `DISCORD-BOT.md`).
- [x] Provide a read-only live-server audit and verification tool (`npm run audit`).
- [ ] Confirm the official server's current roles/channels with the audit, and the Developer Portal application, intents and permissions.
- [ ] Keep the bot token and control API secret in the hosting provider's secret manager.

### Phase 1 — Official community foundation
- [x] Eight-role hierarchy with direct platform mapping, colours, permissions and migration from the previous ladder.
- [x] Seven-category layout, preserved voice lounges, in-place channel reuse, verified access rules and branded guides.
- [x] Account linking and unlinking (one-time code, signed service API), role synchronization and the audit trail.
- [x] Player self-service commands, moderation commands with capability checks, and Founder protection.
- [ ] Verify deployed secrets, bot permissions, health checks, `/update`, `/setup` and command registration against the live official server.
- [ ] Replace the one-time-code flow with Discord OAuth2 if redirect-based linking is preferred later.

### Phase 2 — City spaces
- [x] Idempotent gateway provisioning for a private category, announcements, city chat, events, and staff room, plus three city roles.
- [x] Authenticated membership role grant/revoke and category archive endpoints.
- [ ] Persist Discord category/channel/role IDs against the LoftLife world ID.
- [ ] Add owner transfer, rename, suspend, archive, and delete lifecycle orchestration from the game backend.
- [ ] Add city owner controls in LoftLife for requesting and managing the space.

### Phase 3 — Membership synchronization
- [x] Map Discord identities to LoftLife accounts and sync platform staff roles on link, join and `/verify`/`/sync`.
- [x] Provide a control-API endpoint to grant or revoke a city-specific Owner, Staff or Member role.
- [ ] Add the outbox/retry queue for city membership events and periodic reconciliation.
- [ ] Add admin-visible job status.
- [ ] Test join/leave/kick/ban/unlink/owner-transfer and Discord outage scenarios against a staging server.

### Phase 4 — Community enhancements
- [x] Private support tickets with categories, assignment, staff notes, transcript capture, close/reopen and persistence.
- [x] Private member reports to moderation, reusing the ticket record.
- [x] Approved-only development announcements with an atomic outbox, channel mapping and a private-material guard.
- [x] `/updates`, `/game-status` and `/publish-updates`.
- [ ] Publish game status and event announcements automatically (the announcement kinds exist; no live feed is connected yet).
- [ ] Add optional event reminders and city discovery links.

## Acceptance criteria

- One official Discord server supports many independently permissioned city categories.
- A member of City A cannot view City B's private channels unless separately authorized.
- City owners can manage only their own city's permitted resources.
- Membership changes in LoftLife reliably grant/revoke Discord access, including after retries and reconciliation.
- Discord downtime never blocks game authentication or gameplay.
- No bot token or OAuth secret is shipped to the client or committed to Git.
- Account unlinking, city closure, owner transfer, and platform moderation have tested, auditable outcomes.
- Support tickets stay private to the player and authorized staff, and reports stay private to the reporter and moderation.
- Announcements never publish unapproved work and are never duplicated.
- The feature can be disabled safely without affecting core LoftLife social systems.

## Current implementation status

The gateway in `discord-bot/` implements the eight-role hierarchy with migration from the old ladder, the seven-category layout with verified privacy, account linking with signed service requests and role reconciliation, private support tickets and reports with durable records, an approved-only announcement outbox, Join-to-Create, moderation commands and the authenticated control API. City spaces, archive controls and music endpoints are preserved. The platform side implements every service route in both the Neon Worker and the Node/SQLite development backend.

Unit coverage is green — 125 gateway tests, 12 platform Discord tests and `npx tsc --noEmit` — but the live guild, real Discord accounts, screenshots, command registration against Discord and an actual `/link-account` have **not** been verified in this session. The live deployment and its Discord state must be checked with `npm run audit` before anything here is described as live. OAuth account linking, the authoritative city-membership outbox, persisted Discord resource mappings, owner-transfer lifecycle, admin-visible job status and player/admin UI for city spaces remain open.
