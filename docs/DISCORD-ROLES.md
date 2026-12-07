# LoftLife Discord Roles, Hierarchy and Permissions

_Status: implemented in `discord-bot/` and covered by the gateway test suite.
The role ladder, colours, Discord permissions, channel access, migration and
automation rules below are the single source of truth. Live application to the
official server still requires a deploy with the bot token and a guild where
the bot role sits above Founder (see [Remaining live checks](#remaining-live-checks))._

## 1. Complete hierarchy

Roles are created, ordered and repaired by `/update` (full reconciliation) and
`/setup` (creates anything missing so channels can reference it). Highest first:

| # | Role | Colour | Section | Staff | Discord permissions |
| --- | --- | --- | --- | --- | --- |
| 1 | Founder | `#F1C40F` gold | Leadership | yes | `Administrator` |
| 2 | Directors | `#9B59B6` purple | Leadership | yes | `ManageRoles`, `ManageChannels`, `ManageThreads`, `ManageEvents`, `ViewAuditLog` |
| 3 | Management | `#3498DB` blue | Leadership | yes | `ManageChannels`, `ManageThreads`, `ManageEvents`, `ViewAuditLog` |
| 4 | Administrators | `#E74C3C` red | Leadership | yes | `KickMembers`, `BanMembers`, `ManageMessages`, `ModerateMembers`, `ManageThreads`, `ViewAuditLog` |
| 5 | Head Moderator | `#E67E22` orange | Moderation | yes | `ModerateMembers`, `ManageMessages`, `ManageThreads`, `ViewAuditLog` |
| 6 | Moderator | `#2ECC71` green | Moderation | yes | `ModerateMembers`, `ManageMessages`, `ManageThreads` |
| 7 | Support Team | `#1ABC9C` teal | Moderation | yes | `ManageThreads` |
| 8 | City Creator | `#00BCD4` cyan | Community | no | none |
| 9 | Verified Member | `#3498DB` blue | Community | no | none |
| 10 | LoftLife Member | `#95A5A6` gray | Community | no | none |
| 11 | Player | `#5865F2` blurple | Community | no | none |
| 12 | Guest | `#7F8C8D` muted gray | Community | no | none |
| 13 | Event Team | `#EB459E` pink | Events | no | `ManageEvents` |
| 14 | Event Notifications | `#9B59B6` purple | Events | no | none (self-assignable) |
| 15 | Update Notifications | `#5865F2` blurple | Events | no | none (self-assignable) |

`Administrator` is granted to **Founder only**. Leadership and staff authority is
otherwise expressed with narrow management bits plus channel overwrites. The
LoftLife bot needs its own role, and **that role must sit above Founder**; every
role the bot assigns must also sit below it.

## 2. Responsibilities

### Leadership & administration

- **Founder** — full server administration, complete role and channel management,
  integrations/webhooks, server settings, members, full moderation, every private
  staff channel. Restricted to the designated LoftLife founders (Markk and
  Alijah); never auto-assigned.
- **Directors** — oversee departments and operations, manage authorized staff
  roles and designated channels, review performance and escalations, coordinate
  with Administrators. No `Administrator` default.
- **Management** — day-to-day community operations, department coordination,
  supervision of authorized staff, designated community channels, events and
  announcements.
- **Administrators** — member management, kick/ban, message management, escalated
  moderation, designated server operations. No `Administrator` default and no
  `ManageRoles`, so they cannot promote themselves.

### Moderation & support

- **Head Moderator** — leads the moderation team, escalated reports, timeouts,
  message management, moderation activity, disciplinary recommendations.
- **Moderator** — timeouts, message management, reports, rule enforcement, member
  disputes. No role management or server administration.
- **Support Team** — member support, ticket/thread management, account and game
  issue assistance, technical escalation. No moderation or administrative
  permissions.

### Community

- **City Creator** — city resources, creator channels, city development
  discussion. Authorized by the LoftLife backend (approved city ownership), never
  by Discord alone.
- **Verified Member** — linked LoftLife account; verified community access.
- **LoftLife Member** — registered community member; standard channels.
- **Player** — active, non-suspended LoftLife player; game channels.
- **Guest** — new or unlinked member; welcome, rules and onboarding only. No
  restricted member or staff channels.

### Events & notifications

- **Event Team** — event planning, scheduled Discord events, authorized event
  announcements, activities. Community team, not staff: no moderation authority.
- **Event Notifications** — opt-in reminders about upcoming events. No permissions.
- **Update Notifications** — opt-in LoftLife development, release and maintenance
  news. No permissions.

## 3. Channel access

`/setup` provisions this layout, reusing existing channels and renaming legacy
names in place so history survives (see the migration table). Overwrites are
re-asserted on every run and verified against Discord afterwards.

| Category | Channel | `@everyone` | Additional access |
| --- | --- | --- | --- |
| START HERE | `#rules` | read | staff manage |
| START HERE | `#choose-your-roles` | read | moderation manage |
| START HERE | `#account-linking` | read | staff manage |
| COMMUNITY | `#welcome` | read | staff manage |
| COMMUNITY | `#introductions` | read + write | moderation manage |
| COMMUNITY | `#general-chat` | read + write | moderation manage |
| COMMUNITY | `#loftlife-updates` (was `#announcements`) | read | leadership write/manage |
| COMMUNITY | `#game-discussion` | read + write | moderation manage |
| COMMUNITY | `#city-creators` | hidden | City Creator write; administration manage |
| COMMUNITY | `#community-events` (was `#events`) | read | Event Team write; moderation manage |
| EVENTS | `#event-announcements` | read | Event Team write; leadership manage |
| EVENTS | `#event-planning` | hidden | Event Team write; leadership manage |
| EVENTS | `#event-coordination` | hidden | Event Team write; administration manage |
| VOICE LOUNGES | `#voice-rooms` | read | moderation manage |
| VOICE LOUNGES | `➕ Create a Room` | connect + speak | — |
| SUPPORT | `#member-support` (was `#support`) | read + write | Support Team + moderation manage messages/threads |
| SUPPORT | `#technical-support` | read + write | Support Team + administration manage |
| SUPPORT | `#account-assistance` | read + write | Support Team + administration manage |
| SUPPORT | `#support-headquarters` | hidden | Support Team write; administration manage |
| MODERATION | `#moderator-headquarters` | hidden | Moderator write; administration manage |
| MODERATION | `#member-reports` | hidden | Moderator read; Head Moderator write; administration manage |
| MODERATION | `#moderation-logs` (was `#mod-log`) | hidden | Moderator read; Head Moderator write; administration manage |
| ADMINISTRATION | `#administrator-headquarters` | hidden | Administrators write; leadership manage |
| ADMINISTRATION | `#staff-announcements` (was `#staff-chat`) | hidden | all staff read; leadership write |
| ADMINISTRATION | `#internal-operations` (was `#integration-logs`) | hidden | Administrators write; leadership manage |
| LEADERSHIP | `#founder-headquarters` | hidden | Founder only |
| LEADERSHIP | `#directors-room` | hidden | Directors + Founder |
| LEADERSHIP | `#management-office` | hidden | Management + Founder; Directors read |

Founder is added to every private surface even when a spec omits it, so Founder
HQ is the only room exclusive to Founder. Private categories deny `ViewChannel`
to `@everyone` at **category and channel** level: a member holding several
community roles still cannot see staff areas unless they hold a staff role.
`#city-creators` is the one non-category private channel and behaves the same way.

## 4. Duplicate and obsolete roles

`/update` renames aliases in place (role ID, members, colour and overwrites
survive), migrates members of obsolete roles into their replacement, verifies the
migration, and only then deletes the old role. A role that is managed by an
integration, still has members with no replacement, or fails migration is
**retained** and reported for manual review instead of being removed.

| Old role | Becomes | Action |
| --- | --- | --- |
| `Founders` | Founder | renamed in place |
| `Director` | Directors | renamed in place |
| `Administrator` | Administrators | renamed in place |
| `Administrators` | Administrators | canonical (no change) |
| `Moderators` | Moderator | renamed in place, or migrated + deleted when `Moderator` already exists |
| `Support`, `Support Team` | Support Team | renamed in place |
| `Member`, `LoftLife Member` | LoftLife Member | renamed in place |
| `Events`, `Game Nights` | Event Notifications | renamed / migrated + deleted |
| `Development Updates` | Update Notifications | renamed in place |
| `Head Moderator` | Head Moderator | **canonical** senior moderation tier |
| `Head Administrator`, `Head Admin` | Administrators | members migrated, role deleted |
| `LoftLife Administration` | Administrators | members migrated, role deleted |
| `Creator Community` | — | deleted only when empty; otherwise retained and reported |

Old categories `LOFTLIFE STAFF` and `HELP & SUPPORT` are removed once empty; their
channels are moved into the new categories rather than duplicated.

## 5. Automated role assignment

All assignment is idempotent: a role that is already present is not re-added, and
a member can never receive a duplicate.

| Trigger | Roles |
| --- | --- |
| Join | `Guest` |
| Account linking (`/link`, `/sync`, rejoin while linked) | `LoftLife Member`, `Verified Member`, removes `Guest`; adds `Player` when the account is active |
| LoftLife player status | `Player` (removed when the account is suspended or revoked) |
| Approved city ownership (backend fact) | `City Creator` (removed when ownership ends) |
| Platform staff assignment | Directors / Management / Administrators / Head Moderator / Moderator / Support Team, reconciled on every sync — promotions and demotions both apply |
| `/unlink` | removes `Verified Member`, `Player`, `City Creator`, re-adds `Guest`; keeps `LoftLife Member` and any manually granted staff role |
| `#choose-your-roles` menu | `Event Notifications`, `Update Notifications` only — selecting adds, deselecting removes |

Guests, members, verified members, players and city creators are
**automation-only**: `canManageRole` refuses to grant them by hand, so a staff
member cannot shortcut backend authorization. Staff roles are assigned by
authorized personnel and are never self-assignable; the role picker refuses any
role that is not a notification role, including crafted interaction values.

## 6. LoftLife synchronization

The LoftLife account remains the source of truth. The gateway never reads the
database; it calls the signed service API:

- `POST /api/discord/service/verify` — redeem a link code, return account facts.
- `GET /api/discord/service/lookup` — current facts for a Discord user.
- `POST /api/discord/service/unlink` — disconnect.
- `POST /api/discord/service/audit` — append role-sync events to
  `ll_discord_role_sync_audit` (migration `0014`).

Requests are HMAC-SHA256 signed over `<timestamp>.<body>` with the shared
service secret and rejected outside a 60-second window.

The platform returns and the gateway maps:

| Platform fact | Source | Discord result |
| --- | --- | --- |
| linked account | `ll_discord_links` | Verified Member |
| active account | `suspended_until` | Player |
| staff role | `ll_staff_assignments.role` | Directors / Management / Administrators / Moderator / Support Team |
| senior moderator | staff departments contain `head-moderator`, `moderation-lead` or `moderation-head` | Head Moderator |
| approved city owner | `ll_worlds.status IN ('live','available')` | City Creator |
| Founder | never automatic unless `LINK_SYNC_FOUNDER_ROLE=true` | Founder |

Promotions and demotions are applied in both directions: owned roles that the
platform no longer authorizes are removed. Founder is never auto-granted or
auto-removed. Revoked staff access therefore disappears at the next `/sync`,
rejoin or link, and the change is posted to `#internal-operations` and recorded in
the audit table.

Once a member links their account, the staff tiers listed above are
**platform-managed**: a Discord-only staff grant is not durable and is removed at
the next sync if the platform records no matching staff role. Appoint staff in
the LoftLife administration console first, then run `/sync` (or let the next link
or rejoin apply it). Founder is the exception and is always manual.

Failure handling: a platform outage never blocks gameplay or the Discord
connection. Sync reports "try again shortly", the previous roles remain until a
successful sync, and every failed call is logged without secrets.

**Application security is independent of Discord.** City creation, staff
authority and game permissions are enforced by the LoftLife backend from its own
database. A Discord role is a presentation of that decision, never the decision.
There is no second authorization system: Discord staff tiers map onto the
existing six platform staff roles.

## 7. Security model

- Least privilege: `Administrator` belongs to Founder only; Directors and
  Management get scoped management bits; Administrators do not get `ManageRoles`.
- Only the guild owner or a Founder is a platform administrator. A raw Discord
  `Administrator` bit on another role does not authorize `/setup`, `/update` or
  staff commands.
- Staff can only assign roles strictly below their own tier, and only when both
  their role and the bot role sit above the target. Peer and self edits are
  refused; Founder is protected.
- Moderation refuses peers, senior tiers, Founder, the server owner, the bot and
  anyone whose Discord position is at or above the actor's.
- Private staff channels deny `@everyone`; access is granted per staff role and
  re-verified after every `/setup`. Community roles never accumulate access.
- The role picker accepts only notification roles; managed and staff roles are
  refused.
- Former staff lose Discord access on the next sync, and the platform records the
  revocation. Removed members lose all guild access at once.
- Bot token, control secret and service secret live only in hosting secrets; logs
  redact them. Webhook and integration permissions are not granted to
  non-Founder tiers.

## 8. Setup and maintenance

1. Invite the bot with Manage Roles, Manage Channels, Kick/Ban, Moderate Members,
   Manage Messages, Manage Threads, Manage Events and Create Invite.
2. Move the bot role above Founder in **Server Settings → Roles**.
3. Run `/update` as the server owner or a Founder. It reports created, renamed,
   migrated, deleted, retained and permission results, and refuses to change
   anything when the bot role is too low.
4. Run `/setup` to provision or repair categories, channels, overwrites, embeds
   and the notification role picker. Re-run it after any manual permission edit.
5. Use `/sync @member` after promoting, demoting or unlinking someone.
6. Keep the bot role above Founder after any role reorganisation; `/update`
   fails safely and changes nothing when it is not.

### Remaining live checks

The repository cannot reach the official guild. These require the deployed bot
with `DISCORD_BOT_TOKEN`/`GUILD_ID` and a controlled test guild:

- applying `/update` and `/setup` to a live guild and reading back all 15 role
  positions, colours and permission bitfields;
- connecting with test accounts for each tier and confirming channel visibility,
  including multi-role members and every private staff channel;
- a full `/link` → `/sync` → promotion → demotion → `/unlink` cycle against the
  production API, including a Discord API failure during sync.

Until that run is recorded, treat live Discord state as unverified.
