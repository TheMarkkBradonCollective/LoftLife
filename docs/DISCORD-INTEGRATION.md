# LoftLife ↔ Discord integration

The official LoftLife Discord community, and the bridge between it and a player's
LoftLife account: one bot owns the layout, the eight-role hierarchy, account
linking, role sync, private support tickets, member reports, approved development
announcements, moderation, temporary voice rooms and music control.

- Role and channel reference: [`DISCORD-ROLES.md`](./DISCORD-ROLES.md)
- Gateway operations, deployment and configuration: [`DISCORD-BOT.md`](./DISCORD-BOT.md)
- Product vision and phases: [`DISCORD-COMMUNITY-INTEGRATION.md`](./DISCORD-COMMUNITY-INTEGRATION.md)
- In-game administration model the roles mirror: [`ADMINISTRATION.md`](./ADMINISTRATION.md)

> **Verification status.** The role model, channel matrix, reconciliation plan,
> linking rules, ticket workflow and announcement gate are covered by automated
> tests: 125 gateway tests and 12 platform Discord tests pass, and
> `npx tsc --noEmit` is clean. **The live official guild has not been contacted
> in this session**, because no Discord token, guild ID or platform secret is
> available in this environment. No role, channel, colour or permission below has
> been read back from the real server, and there are no screenshots. Use the
> read-only audit (`cd discord-bot && npm run audit`) against the real guild to
> produce the "before" state and the permission verification, then follow
> [Applying and verifying](#applying-and-verifying). Nothing here should be read
> as evidence of a live run.

## 1. What existed, and what changed

The audit was of the integration as shipped in this repository (the gateway, the
platform service routes, the migrations and the docs), not of the live guild,
which cannot be reached from this environment. That distinction matters: the
code told us what the bot *would* do, and the live audit tool now tells an
operator what the server *currently is*.

| Area | Before | Now |
| --- | --- | --- |
| Roles | A 41-tier ladder (`Founder` … `Newcomer`) plus aliases and notification opt-ins | Exactly eight `LoftLife \|` roles; every legacy name maps onto one of them and is migrated, then deleted |
| Role colours | Ad-hoc per tier, unrelated to the game | The platform palette for the six staff tiers, two extension colours for City Creator and Member (`lib/roles.mjs`) |
| Staff authority | Manager tiers held `Administrator`; rank alone granted power | Only Founder has `Administrator`; rank and an explicit capability are both required |
| Channels | Flat set with partial overwrites | Seven categories plus the preserved voice lounges; declarative overwrites re-asserted and verified on every `/setup` |
| Linking | One-time code, staff-role write-back | Same flow, tightened: hashed codes, single use, 10-minute TTL, platform is the only authority, colour verification after writes |
| Support | A single support channel | Private ticket threads with categories, assignment, notes, status transitions, transcripts and durable records |
| Reports | Free-text in a public channel | Private report threads, moderation-only, stored as tickets |
| Announcements | Manual posting | Platform outbox, only approved work is claimable, atomic claim prevents duplicates |
| Verification | None against Discord | Read-only audit tool with 15 checks and a non-zero exit on failure |

Preserved unchanged: city spaces (create/archive/restore, owner controls, archive
codes), Join-to-Create voice rooms with restart recovery, the authenticated
control API used by the game, anti-spam, and music playback controls. The
gateway is still one Docker process with no Cloudflare runtime dependency.

## 2. Role hierarchy

`lib/roles.mjs` is the only source of truth; `test/roles.test.mjs` asserts every
row and `lib/audit.mjs` verifies the live result.

| # | Role | Colour | Key permissions |
| --- | --- | --- | --- |
| 1 | **LoftLife \| Founder** | `#FF4FA3` | `Administrator` |
| 2 | **LoftLife \| Director** | `#F35FB7` | manage roles/channels/messages/threads/events/webhooks, moderate, kick, ban, audit log, mention everyone |
| 3 | **LoftLife \| Management** | `#E772CB` | manage roles/channels/messages/threads/events, moderate, kick, audit log |
| 4 | **LoftLife \| Administrator** | `#63B0EF` | manage channels/messages/threads, moderate, kick, ban, audit log |
| 5 | **LoftLife \| Moderator** | `#51A3E7` | manage messages/threads, moderate members — **no kick or ban** |
| 6 | **LoftLife \| Support** | `#428FDD` | manage threads only |
| 7 | **LoftLife \| City Creator** | `#A5A5EF` | none (access comes from overwrites) |
| 8 | **LoftLife \| Member** | `#386FC6` | none |

Appointment is scoped, not rank-based: Founder appoints Director down to Support;
Director appoints Management down to Support; Management appoints Moderator and
Support. Nobody assigns Founder — it is the server owner's role and the platform
never grants it unless `LINK_SYNC_FOUNDER_ROLE=true` is deliberately set. City
Creator and Member are automation-only. The gateway refuses to grant a role at or
above its own highest role and refuses to touch a role positioned above the bot.

An integration-managed role is never deleted by migration; a legacy role whose
members cannot all be moved is retained and reported instead of being dropped.

## 3. Server layout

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

`CITY CREATORS`, `SUPPORT`, `STAFF` and `DEVELOPMENT` deny `View Channel` to
`@everyone` at category level. Public intake inside them is an explicit channel
override: `#bug-reports`, `#technical-support` and `#testing` are writable,
`#account-help`, `#development-updates`, `#release-notes` and `#known-issues` are
read-only. The full 35-row, eight-role matrix is in
[`DISCORD-ROLES.md`](./DISCORD-ROLES.md#permission-matrix).

`/setup` reuses existing channels by name or legacy alias, renames in place,
moves between categories, removes only empty duplicates, and re-asserts every
overwrite on every run. Renaming never loses pins or history.

## 4. Account linking

A Discord account is not a LoftLife account. Linking is the only way a Discord
member proves which LoftLife player they are, and the platform remains the
authority on everything a link implies.

```
Game client            Platform API                     Discord gateway
-----------            ------------                     ---------------
Settings → Connect  →  POST /api/discord/link-code
                       store sha256(code), 10 min TTL
show CODE (8 chars)                                  player types /link-account code:CODE
                                                       │
                                                       ▼
                       POST /api/discord/service/verify  (HMAC-signed)
                       ├─ constant-time code check, single use, TTL
                       ├─ resolve LoftLife account + staffRole/cityCreator/player
                       ├─ bind discord_user_id ↔ account (unique both ways)
                       └─ return identity + role plan
                                                       │
                                                       ▼
                                                     assign/remove the six game-derived roles
                                                     (never Founder), verify colours, audit log
```

- The code is generated in game, shown once, valid for 10 minutes, usable once,
  and stored only as a SHA-256 digest. There is no token in a URL, no OAuth
  redirect and no client secret in the bot.
- Linking an already-linked Discord account or an already-linked LoftLife account
  is refused with an explanation and the existing link is left intact.
- `/verify` re-runs the sync; `/link-account` reports the current link;
  `/unlink-account` removes the game-derived roles and keeps Member. A platform
  unlink (account deletion, ban) has the same effect on the next sync.
- Rate limits and a short cooldown stop code guessing. Codes are compared in
  constant time. Responses never echo a code, digest or secret.
- Required platform endpoints: `POST /api/discord/link-code`,
  `POST /api/discord/service/verify`, `/lookup`, `/unlink`, `/role-sync`.

Linking answers "who is this player"; it does not grant staff authority by
itself. Staff roles follow the platform's staff assignment, and Founder is never
automatic.

## 5. Role sync

Triggers: a successful link, `/verify`, `/unlink-account`, the platform's
`/role-sync` push when staff or city ownership changes, a periodic reconciliation
after `/update`, and a member rejoin (roles are re-derived from the stored link).

- Platform staff roles map 1:1: `founder → LoftLife | Founder` (opt-in only),
  `director`, `management`, `administrator`, `moderator`, `support` → the matching
  role. `cityCreator` and `player` map to City Creator and Member.
- Writes are diffed first, so a sync that changes nothing performs no API call.
  Failures retry with backoff (`ROLE_SYNC_RETRIES`) and a failed assignment is
  reported, never silently swallowed.
- Every add/remove lands in the audit log channel with the actor, the trigger and
  the reason, and a role-sync record is written through the platform so the same
  change cannot be replayed twice.
- A member cannot assign themselves anything: the self-assignment path is
  refused in `lib/permissions.mjs` and re-checked in the command layer.

## 6. Support tickets and reports

A ticket is a private thread plus a durable record; the public server never sees
its contents.

| Property | Value |
| --- | --- |
| Entry points | `/support` (ticket), `/report` (member report) |
| Categories | Tickets: account, character, purchase, building, technical, bug. Reports: harassment, spam, cheating, content, other |
| Statuses | `open → assigned → pending → closed`, with `closed → open` on reopen only |
| Assignment | staff-only, to a staff member with the matching tier |
| Notes | staff-only, stored on the record and mirrored to `#audit-log`; never posted in the player thread |
| Close / reopen | staff or the opener; closing locks the thread, reopening restores it |
| Record | opener, category, subject, status, assignee, thread/channel ids, transcript excerpt, timestamps |
| Privacy | thread visible to the opener and the responsible staff tiers only; no account details in public channels |

Persistence lives in `ll_discord_tickets` and `ll_discord_ticket_notes`
(migration `0015`), reached through `POST/GET /api/discord/service/tickets` and
`/tickets/note|close|reopen|assign`. Writes are atomic, a ticket cannot jump
between disallowed statuses, and the gateway recovers open ticket threads after a
restart instead of creating duplicates.

A report is the same record with a report category: a private thread in
`#reports`, moderation-only, with the reporter able to see their own thread. It
never triggers an automatic in-game punishment; a human decides.

## 7. Announcements

Only work that is complete, verified and approved for public communication is
announced.

- The platform writes an `approved` row to `ll_discord_announcements`; nothing
  else is claimable.
- The gateway claims a batch with a single atomic `UPDATE … RETURNING`, so two
  instances or a restart can never post the same announcement twice.
- Kind → channel: `release` → `#release-notes`, `development` → `#development-updates`,
  `feature` → `#game-news`, `building` → `#building-updates`,
  `character`/`hud`/`asset` → `#character-updates`, `testing` → `#testing`,
  `known-issue` → `#known-issues`, `update` → `#updates`.
- A private-material guard rejects tokens, keys, private repository links and
  internal discussion before anything is sent; rejected items are reported back
  to the platform rather than dropped.
- `/publish-updates` triggers a poll for staff; the poller runs every
  `ANNOUNCEMENT_POLL_SECONDS`. Success records the Discord message id; failure
  records the error for retry.

## 8. Commands

26 commands (25 top-level plus the `room` group). Tier is the minimum rank;
capability is checked separately.

| Command | Tier | Purpose |
| --- | --- | --- |
| `/help` | everyone | Command overview filtered by the caller's tier |
| `/verify`, `/link-account`, `/unlink-account` | everyone | Link status, refresh, disconnect |
| `/player-info` | everyone | Public player card for a linked member |
| `/game-status`, `/updates` | everyone | Platform status and recent approved updates |
| `/support`, `/report` | everyone | Open a private ticket or report |
| `/room` | everyone | Join-to-Create: create, rename, limit, lock, claim, delete |
| `/ticket` | Support | Ticket controls: assign, note, close, reopen |
| `/warn`, `/timeout`, `/untimeout` | Moderator + capability | Member moderation with audit trail |
| `/purge`, `/slowmode`, `/lock`, `/unlock` | Moderator + capability | Channel hygiene |
| `/kick`, `/ban`, `/unban` | Administrator + capability | Destructive moderation, protected targets refused |
| `/sync` | Management | Re-apply one member's LoftLife role from the platform |
| `/announce` | Director | Post a staff announcement through the approved path |
| `/publish-updates` | Management | Poll the announcement outbox now |
| `/setup`, `/update` | Founder | Provision the layout, reconcile the hierarchy |

The slash-command catalog is registered automatically on boot
(`lib/register.mjs`); there is no player-facing command for it.

Moderators cannot reach kick or ban: the command is hidden from them *and* the
handler checks the capability. Founder-only commands are hidden by default.

## 9. Security

- Secrets live only in the host environment: `DISCORD_BOT_TOKEN`,
  `CONTROL_SECRET`, `LOFTLIFE_API_SECRET`. Never in code, client bundles, logs or
  error messages. `lib/log.mjs` redacts token- and secret-shaped values.
- Gateway → platform calls are HMAC-signed over method, path, timestamp and body,
  with a replay window; comparisons are constant-time. The platform rejects a
  stale or tampered request.
- Platform → gateway control calls require `CONTROL_SECRET` in a header and are
  limited to the configured guild.
- Rate limits cover linking, ticket creation (max open per user), announcements
  and control routes; Discord REST calls retry with backoff on 429/5xx.
- The bot role holds the permissions it needs (view, send, threads, manage
  roles/channels/messages/threads, moderate, kick, ban, move, connect) and is
  expected **not** to hold `Administrator`. The audit check fails if it does.
- Role permissions follow least privilege, and no community role (`City Creator`,
  `Member`) gates a command.

## 10. Configuration

Gateway (`discord-bot/.env`, see `.env.example`): `DISCORD_BOT_TOKEN`, `GUILD_ID`,
`CONTROL_SECRET`, `LOFTLIFE_API_URL`, `LOFTLIFE_API_SECRET`, `PORT`,
`DISCORD_CLIENT_ID`, `MEMBER_ROLE_NAME`, `CREATE_VOICE_CHANNEL_NAME`,
`VOICE_CATEGORY_NAME`, `SUPPORT_CHANNEL_NAME`, `REPORTS_CHANNEL_NAME`,
`MOD_LOG_CHANNEL_NAME`, `TICKETS_ENABLED`, `TICKET_MAX_OPEN`,
`TICKET_STAFF_LIMIT`, `TICKET_TRANSCRIPT_CHARS`, `ANNOUNCEMENTS_ENABLED`,
`ANNOUNCEMENT_POLL_SECONDS`, `ANNOUNCEMENT_BATCH`, `ROOM_SWEEP_SECONDS`,
`ROOM_DEFAULT_LIMIT`, `LINK_SYNC_STAFF_ROLES`, `LINK_SYNC_FOUNDER_ROLE`,
`ROLE_SYNC_RETRIES`. `CONTROL_SECRET` must be at least 32 characters.

Platform: `DISCORD_SERVICE_SECRET` (the same value as `LOFTLIFE_API_SECRET`),
`BOT_CONTROL_URL`, `BOT_CONTROL_SECRET` (same as `CONTROL_SECRET`) and the
existing `DATABASE_URL`. Migrations `0013`–`0015` create the link, role-sync audit
and ticket/announcement tables.

## 11. Applying and verifying

1. **Audit first, read-only:**
   `cd discord-bot && DISCORD_BOT_TOKEN=… GUILD_ID=… npm run audit`
   Prints the current roles with positions and colours, categories and channels,
   the exact role reconciliation `/update` would perform, the channels `/setup`
   would create, and 15 verification checks. Exit code `1` means at least one
   check failed; the report names it. The raw snapshot goes to
   `.discord-audit.json` (git-ignored) so the "before" state is on record.
2. **Apply the hierarchy:** `/update`. Roles are created, renamed in place,
   migrated member by member, colour- and permission-verified, then legacy roles
   are deleted. Integration-managed roles and unmigratable roles are kept and
   reported.
3. **Apply the layout:** `/setup`. Channels are created or reused, moved and
   re-overwritten; the reply lists what changed and what was verified.
4. **Commands register on boot** (`lib/register.mjs`, idempotent). Restart the
   gateway after a command change; there is no `/register` command.
5. **Re-run the audit:** every check should pass.
6. **Permission tests with real accounts** — these need real Discord users and
   have not been run here. Expected results:
   - Member: sees INFORMATION, COMMUNITY, LOFTLIFE GAME, VOICE LOUNGES only; no
     City Creator, Support or Staff channel; cannot post in read-only channels.
   - City Creator: additionally sees the four CITY CREATORS channels; still no
     staff or support channels.
   - Support: sees `#support-tickets`, `#creator-support`, `#questions`; can
     reply in tickets; cannot kick, ban or time out.
   - Moderator: sees `#moderation`, `#reports`, `#audit-log`; can purge, slowmode,
     lock; **no** kick or ban command.
   - Management/Director: see every staff channel, can manage roles and channels;
     no `Administrator` badge.
   - Founder: everything; the only role with `Administrator`.
   - Admin role hierarchy: the bot's role is above Director through Member, and a
     role above the bot is left untouched and reported.
7. **Screenshots** of the role list, category list and each permission test are
   the remaining evidence to capture on the live server.

## 12. Tests

```
cd discord-bot && npm test        # 125 tests: roles, permissions, layout, setup,
                                  # role sync, commands, tickets, announcements,
                                  # control API, audit checks, registration
node --test server/test/discord-link.test.mjs server/test/discord-tickets.test.mjs
npx tsc --noEmit
```

The gateway suite asserts the exact eight roles and colours, prefix
normalization, alias mapping, appointment scope, Founder protection, every
channel's access rule, overwrite generation, setup idempotency, reconciliation
and migration, ticket transitions and staff-note attribution, approved-only
announcements and dedupe, and the audit verification checks.

Not covered by tests, and not performed here: a live gateway login, role/channel
writes against Discord, command registration against Discord, a real
`/link-account`, real ticket threads, voice-room creation, and screenshots.

## 13. Limitations and open work

- **No live verification in this session.** No token, guild or database is
  available in this environment, so the guild was not contacted. The audit tool
  and the checklist above are how that verification is completed on a host.
- **No PR or merge has been made.** The work is committed on a branch once it is
  reviewed; merging to `main` is a separate, authorised step.
- Account linking uses the in-game one-time code, not Discord OAuth2. OAuth2 would
  add a redirect surface and another secret for no gain in authority, since the
  platform already issues the code. It remains listed as a future option.
- City spaces use command-driven membership; the authoritative city-membership
  outbox and persisted resource mappings are still open.
- Owner transfer of a city and admin-visible sync-job status are documented as
  future work, not implemented.
- The gateway needs privileged intents (Server Members, Guild Voice States,
  Message Content) and a bot role above the eight roles.
