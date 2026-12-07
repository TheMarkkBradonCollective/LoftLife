# LoftLife Discord Community Integration

_Status: The gateway now has the canonical 41-role hierarchy across seven departments with explicit Discord permissions and its pink → purple → blue palette, an executive/development/administration/moderation/support/community-operations/public channel layout with verified access rules, Join-to-Create with restart recovery, 22 commands, and LoftLife account linking through a signed service API with role synchronization and an audit trail. The full role model is in [`DISCORD-ROLES.md`](./DISCORD-ROLES.md). City spaces and archive controls are unchanged. Still open: the authoritative membership outbox/reconciliation worker, OAuth2 instead of the one-time-code flow, admin-visible sync job status, and a recorded live run against the official guild._

**Community invite:** https://discord.gg/X4nADtJxK

## Goal

Create one official **LoftLife Official** Discord server that acts as the community hub outside the game. Approved player-created cities can receive their own private Discord category inside that server. This is a shared community system, not a separate Discord server for every city.

Discord is optional. LoftLife's in-game chat, DMs, parties, and social features remain available and are not replaced by Discord.

## Product experience

### Official server structure

- **EXECUTIVE HEADQUARTERS** — executive chat, executive announcements, leadership meetings and executive logs (executive leadership only).
- **DEVELOPMENT HEADQUARTERS** — developer chat, announcements, roadmap, code reviews, testing/QA and releases, plus public `#bug-reports` and `#feature-requests`.
- **ADMINISTRATION** — admin chat, admin announcements, admin reports, staff applications and the administrative log.
- **MODERATION** — moderator chat, moderation reports, moderation logs and member appeals.
- **SUPPORT** — public `#member-questions`, plus private support chat, ticket queue and support log.
- **COMMUNITY & OPERATIONS** — community chat, event planning, event announcements (public), content team, partnerships, city creators and community events.
- **PUBLIC COMMUNITY** — welcome, rules, announcements, updates, general chat, introductions, suggestions, game discussion, the notification role picker and account linking.
- **VOICE LOUNGES** — Join-to-Create lobby and temporary-room guide.

Access rules for every channel, including the @everyone level and each role, are
tabulated in [`DISCORD-ROLES.md`](./DISCORD-ROLES.md#categories-and-channels).

### City category template

When an eligible city owner requests and receives an approved Discord space, the bot creates a category such as `CITY • Los Angeles` with a starter set:

- `#city-announcements` — owner and authorized city staff can post; city members can read.
- `#city-chat` — city members.
- `#events` — city events and notices.
- `#staff-room` — city owner and assigned staff only.
- `#applications` — optional, if the city uses applications.
- `#reports` — optional private intake channel or, preferably, a bot-created private report thread/ticket flow.

The template should be configurable by the city owner within platform limits. Keep the default small and useful; do not create empty channels for every possible use.

## Roles and permission boundaries

### Platform roles

- The Discord side uses the 41-role hierarchy (Executive Leadership → Development → Administration → Moderation → Support → Community & Operations → Community Members). Only Founder holds Discord `Administrator`; `ManageRoles` stays with executive leadership and Founder can only be managed by the server owner or another Founder. Platform staff map onto it: `management` → Executive Director, `administrator` → Administrator, `head_moderator` → Head Moderator, `moderator` → Moderator, `support` → Head of Support.
- City Creator — approved city ownership, authorized by the LoftLife backend.
- Verified Member — linked and verified game account.
- LoftLife Member — registered community member.
- Player — active, non-suspended LoftLife player.
- Guest — Discord member who has not linked a LoftLife account; onboarding channels only.
- Event Team — community event planning and announcements; not staff.
- Event Notifications / Update Notifications — optional, self-assignable notification roles with no permissions.

Discord staff tiers map onto the existing six platform staff roles
(`founder`, `director`, `management`, `administrator`, `moderator`, `support`).
A recorded senior-moderator department scope promotes the Discord role to Head
Moderator; no second authorization system is introduced, and game permissions are
always enforced by the backend, never by a Discord role.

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

1. A player optionally links Discord from LoftLife account settings using Discord OAuth2 authorization-code flow.
2. LoftLife stores the Discord user ID and provider-link metadata securely; never store a Discord password.
3. The bot verifies the linked account and assigns the baseline member role.
4. When a player joins a city in LoftLife, the integration queues a role/channel permission sync for that city's Discord role.
5. When a player leaves, is removed, or loses city membership, the city-specific role and access are revoked.
6. Unlinking Discord removes integration-managed roles and access without deleting the LoftLife account.
7. Discord outages or rate limits must not block game login, city entry, or gameplay. Sync jobs retry safely and expose a pending/error state to admins.

Do not automatically invite every game player to Discord or require Discord to play.

## City lifecycle

- **Eligibility:** only an active, approved player-created city with a valid owner can request a category. Platform moderation can suspend the integration for a city.
- **Creation:** an idempotent bot job creates the category, starter channels, permission overwrites, and city roles; resulting Discord IDs are saved against the LoftLife city ID.
- **Owner transfer:** update owner permissions only after the authoritative LoftLife ownership change succeeds.
- **Rename:** update category display name safely; retain stable internal city ID mapping.
- **Member changes:** event-driven sync with a retry queue; periodic reconciliation repairs missed events.
- **Closure/deletion:** revoke member access immediately, then archive or remove the category according to a documented retention policy. Do not silently delete city history.
- **Category capacity:** Discord categories have channel-count limits. Enforce a template cap and offer controlled channel management rather than allowing unlimited channel creation.

## Technical architecture

Use the existing LoftLife stack and account/city authority:

- **Game backend:** existing Node/Express API and database remain the source of truth for accounts, city ownership, membership, and platform roles.
- **Cloudflare Worker:** may authenticate account-link callbacks and relay approved integration requests, but must not expose bot credentials.
- **Neon/Postgres:** production persistence for Discord link records, city-to-Discord mappings, sync jobs, and audit events. Keep local SQLite development behavior compatible where practical.
- **Discord bot service:** a separately deployed, long-running bot worker/service using the official Discord API. It receives only authenticated, signed jobs from LoftLife. Never put the bot token in browser code, Vite variables, the repository, or client-visible Worker responses.
- **Queue/outbox:** write membership/ownership changes and sync events transactionally (outbox pattern); process idempotently with retries and backoff.
- **Reconciliation:** scheduled job compares desired LoftLife state with bot-managed Discord roles/overwrites and repairs drift.
- **Observability:** structured logs, job status, retry counts, Discord API error handling, and an admin-visible integration health state.

### Suggested data records

- `discord_account_links`: LoftLife user ID, Discord user ID, linked timestamp, status, OAuth scopes/metadata (no access token unless required; encrypt any refresh token).
- `discord_guild_config`: official guild ID and configured global role/channel IDs.
- `discord_city_spaces`: LoftLife city ID, Discord category ID, channel IDs, role IDs, lifecycle status, created/updated timestamps.
- `discord_sync_jobs`: event type, target user/city, idempotency key, attempts, status, next retry, sanitized error.
- `discord_audit_events`: actor, action, city/user reference, timestamp, outcome; avoid storing message content.

## Security, privacy, and safety requirements

- Enforce city membership and role authorization from LoftLife's database, never from client-supplied role names or Discord display names.
- Use least-privilege Discord bot permissions. The bot needs only the permissions required to manage its designated roles, categories, channels, and member role assignments.
- Keep bot-managed roles below platform staff roles in Discord's role hierarchy.
- Validate and normalize city names; prevent mentions, impersonation, mass-pings, and malformed channel names.
- Prevent cross-city visibility by default-denying @everyone on private city categories and explicitly granting only the intended roles.
- Test permission overwrites for owner, staff, member, non-member, guest, banned player, and platform moderator cases.
- Rate-limit owner channel/role operations and enforce category/channel quotas.
- Log permission and ownership changes. Never log OAuth secrets, bot tokens, or private message content.
- Provide reporting and moderation escalation paths. Discord moderation does not replace in-game reporting or platform enforcement.

## Delivery phases

### Phase 0 — Prerequisites
- Confirm the official Discord server and its current channel/role configuration.
- Confirm the Discord Developer Portal application and bot permissions.
- Keep the bot token and control API secret in the hosting provider's secret manager.
- Confirm the server owner/admin has authorized the bot and configured its role hierarchy.

### Phase 1 — Official community foundation
- [x] Audit and document the existing Discord gateway (`discord-bot/index.mjs`).
- [x] Add authenticated city-space provisioning, private channel templates, per-city roles, member-role updates, and archive controls to the gateway.
- [ ] Verify deployed secrets, bot permissions, health checks, and server configuration against the live official server.
- [x] Implement account linking and unlinking (one-time code flow, signed service API) in both backends, with an in-game settings panel.
- [x] Add tests for token secrecy, signature validation, and account-link uniqueness.
- [ ] Replace the one-time-code flow with Discord OAuth2 if redirect-based linking is preferred later.

### Phase 2 — City spaces
- [x] Add idempotent gateway provisioning for a private category, announcements, city chat, events, and staff room.
- [x] Add separate Owner, Staff, and Member roles with private category/channel permission overwrites.
- [x] Add authenticated membership role grant/revoke and category archive endpoints.
- [ ] Persist Discord category/channel/role IDs against the LoftLife world ID.
- [ ] Add owner transfer, rename, suspend, archive, and delete lifecycle orchestration from the game backend.
- [ ] Add city owner controls in LoftLife for requesting and managing the space.

### Phase 3 — Membership synchronization
- [x] Provide a bot endpoint to grant or revoke a city-specific Member, Staff, or Owner role for a linked Discord user.
- [x] Map Discord identities to LoftLife accounts and sync platform staff roles on link, join and `/sync`.
- [ ] Add the outbox/retry queue for city membership events and periodic reconciliation.
- [ ] Add admin-visible job status.
- Test join/leave/kick/ban/unlink/owner-transfer and Discord outage scenarios against a staging server.

### Phase 4 — Community enhancements
- Publish game status, patch notes, and event announcements.
- Add optional event reminders and city discovery links.
- Consider a safe support-ticket/report workflow after core permissions are proven.

## Acceptance criteria

- One official Discord server supports many independently permissioned city categories.
- A member of City A cannot view City B's private channels unless separately authorized.
- City owners can manage only their own city's permitted resources.
- Membership changes in LoftLife reliably grant/revoke Discord access, including after retries and reconciliation.
- Discord downtime never blocks game authentication or gameplay.
- No bot token or OAuth secret is shipped to the client or committed to Git.
- Account unlinking, city closure, owner transfer, and platform moderation have tested, auditable outcomes.
- The feature can be disabled safely without affecting core LoftLife social systems.

## Current implementation status

An existing Discord gateway is present in `discord-bot/` with a Node.js service, health endpoint, temporary join-to-create voice rooms, authenticated audio/room controls, guest onboarding, and basic message-rate moderation. It provisions the full official layout, the 41-role hierarchy with verified permissions, private city categories with Owner/Staff/Member roles, and link-driven role synchronization with an audit trail. The live bot deployment and its Discord state have not been verified from this repository session. These controls are protected by the gateway's existing `CONTROL_SECRET`. The live bot deployment and permissions have not been verified from this repository session. OAuth account linking, the authoritative LoftLife-to-Discord event/outbox bridge, persisted Discord resource mappings, reconciliation, and player/admin UI are still required before describing the integration as complete.
