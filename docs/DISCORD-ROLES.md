# LoftLife Discord roles, permissions and channels

The official LoftLife Discord has **exactly eight roles**, eight categories (seven managed plus the preserved voice lounges) and 35 channels. This document is the reference for that model: the hierarchy, the shared palette, the Discord permissions each role carries, the appointment rules, every channel's access level, the command catalog and the migration from the older ladder.

The executable source of truth is:

- [`discord-bot/lib/roles.mjs`](../discord-bot/lib/roles.mjs) — roles, colours, permissions, aliases, reconciliation planning and assignment rules
- [`discord-bot/lib/layout.mjs`](../discord-bot/lib/layout.mjs) — categories, channels, access rules and overwrite generation
- [`discord-bot/lib/permissions.mjs`](../discord-bot/lib/permissions.mjs) — server-side authorization for commands and moderation
- [`discord-bot/lib/commands.mjs`](../discord-bot/lib/commands.mjs) — minimum tier and capability per command

Design rule: **the prefix appears once**. Canonical names are `LoftLife | Founder` … `LoftLife | Member`. `normalizeRoleName()` strips the prefix repeatedly, so `LoftLife | LoftLife | Founder` resolves to Founder and can never be created as a real role.

> **Status.** The model, overwrite generation, reconciliation plan and authorization rules are covered by the automated suite (`cd discord-bot && npm test`, 125 tests). The **live guild has not been verified in this session**: no role, channel, colour or permission shown here has been read back from the official server. Run `npm run audit` (see [Auditing and applying the model](#auditing-and-applying-the-model)) to produce the read-only audit and verification report for the real server. No screenshots or live permission tests are included in this document.

## The eight-role ladder

Highest first. Discord's position order mirrors this table: rank 8 is `LoftLife | Founder`, rank 1 is `LoftLife | Member`.

| # | Role | Rank | Department | Colour | Hoisted | Discord permissions | Purpose |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **LoftLife \| Founder** | 8 | Leadership | `#FF4FA3` | yes | `Administrator` | Owns LoftLife and the server; the only role with Administrator |
| 2 | **LoftLife \| Director** | 7 | Leadership | `#F35FB7` | yes | `ManageRoles`, `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ManageEvents`, `ManageWebhooks`, `ViewAuditLog`, `MentionEveryone` | Leadership oversight and staff appointments (Management and below) |
| 3 | **LoftLife \| Management** | 6 | Leadership | `#E772CB` | yes | `ManageRoles`, `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `ManageThreads`, `ManageEvents`, `ViewAuditLog` | Daily operations; appoints Moderators and Support. No bans |
| 4 | **LoftLife \| Administrator** | 5 | Administration | `#63B0EF` | yes | `ManageChannels`, `ManageMessages`, `ModerateMembers`, `KickMembers`, `BanMembers`, `ManageThreads`, `ViewAuditLog` | Administration channels, reports, kicks and bans. No role assignment |
| 5 | **LoftLife \| Moderator** | 4 | Moderation | `#51A3E7` | yes | `ManageMessages`, `ModerateMembers`, `ManageThreads` | Moderation channels, timeouts and message cleanup. No kicks or bans |
| 6 | **LoftLife \| Support** | 3 | Support | `#428FDD` | yes | `ManageThreads` | Support tickets and player help. No member moderation |
| 7 | **LoftLife \| City Creator** | 2 | City Creators | `#A5A5EF` | yes | none | Approved city owner. Granted from approved city ownership only |
| 8 | **LoftLife \| Member** | 1 | Community | `#386FC6` | no | none | Baseline community member. Access comes from channel overwrites |

All roles are `mentionable: false`. Seven roles are hoisted so they appear as their own member-list groups; `LoftLife | Member` is not hoisted because every member holds it.

### Colour palette

The eight shades are one continuous pink → purple → blue palette, and they are the same shades the platform administration surfaces use for the same six staff tiers, so the game and Discord do not describe two different identities.

| Role | Colour |
| --- | --- |
| LoftLife \| Founder | `#FF4FA3` |
| LoftLife \| Director | `#F35FB7` |
| LoftLife \| Management | `#E772CB` |
| LoftLife \| Administrator | `#63B0EF` |
| LoftLife \| Moderator | `#51A3E7` |
| LoftLife \| Support | `#428FDD` |
| LoftLife \| City Creator | `#A5A5EF` |
| LoftLife \| Member | `#386FC6` |

Every role has its own colour; `/update` writes the exact value and reads it back, reporting a mismatch in `colourIssues` instead of assuming success.

## Permission policy

- `Administrator` belongs to **Founder alone**. No other role, staff included, receives it.
- `ManageRoles` belongs to Founder, Director and Management — the three tiers the platform lets appoint staff. Nobody can grant a role at or above their own tier, and Founder is owner-only.
- Moderators can time members out (`ModerateMembers`) and clean up messages (`ManageMessages`), but they have **no** `KickMembers` or `BanMembers`. Kick and ban belong to Administrator and above.
- Support carries `ManageThreads` and nothing else: it can work ticket threads and cannot moderate members.
- `LoftLife | City Creator` and `LoftLife | Member` carry **no permissions at all**; their access comes entirely from channel overwrites.
- Commands check the LoftLife tier **and** the capability. A raw Discord `Administrator` bit on any other role is not LoftLife authority, and a senior tier still cannot use a capability it does not hold.

## Appointment rules

Appointment is enforced by `canManageRole()` and reapplied by `checkRoleAssignment()`; being senior is not enough on its own.

| Actor | May appoint | May not appoint |
| --- | --- | --- |
| Server owner | Any role, including Founder, City Creator and Member | — |
| **LoftLife \| Founder** | Director, Management, Administrator, Moderator, Support | Founder (owner only), City Creator and Member (automation-only) |
| **LoftLife \| Director** | Management, Administrator, Moderator, Support | Director and above, Founder, City Creator, Member |
| **LoftLife \| Management** | Moderator, Support | Management and above, Founder, City Creator, Member |
| Administrator / Moderator / Support | — | Everything |
| City Creator / Member | — | Everything; these roles are granted by automation |

Additional limits: a tier may only manage strictly lower tiers, the actor's own Discord role must sit above the target role, and the bot's role must also sit above it. `LoftLife | City Creator` is granted from approved city ownership on the platform; `LoftLife | Member` is granted on join and by verification. Neither is self-assignable, and no self-role picker exists.

## Categories and channels

Seven categories are managed by `/setup` and ordered top to bottom; `VOICE LOUNGES` is preserved for Join-to-Create.

| Order | Category | Visibility | Channels |
| --- | --- | --- | --- |
| 1 | **INFORMATION** | public | `#welcome`, `#announcements`, `#rules`, `#updates`, `#game-information` |
| 2 | **COMMUNITY** | public | `#general`, `#introductions`, `#media`, `#suggestions`, `#questions` |
| 3 | **LOFTLIFE GAME** | public | `#game-news`, `#building-updates`, `#character-updates`, `#events`, `#player-help` |
| 4 | **CITY CREATORS** | private category | `#creator-announcements`, `#creator-discussion`, `#asset-updates`, `#creator-support` |
| 5 | **SUPPORT** | private category | `#support-tickets`, `#bug-reports`, `#account-help`, `#technical-support` |
| 6 | **STAFF** | private category | `#staff-announcements`, `#staff-chat`, `#moderation`, `#reports`, `#staff-resources`, `#audit-log` |
| 7 | **DEVELOPMENT** | private category | `#development-updates`, `#testing`, `#release-notes`, `#known-issues` |
| 8 | **VOICE LOUNGES** | public | `#voice-rooms`, `➕ Create a Room` (voice) |

The four private categories deny `View Channel` to `@everyone` at category level **and** on every channel inside them. Six channels then override that deny so the community can still reach them:

| Channel | Override | Effect |
| --- | --- | --- |
| `#bug-reports` | `@everyone` write | Public bug intake inside the private SUPPORT category |
| `#technical-support` | `@everyone` write | Public technical help |
| `#account-help` | `@everyone` read | Guidance only; account details belong in a ticket |
| `#development-updates` | `@everyone` read | Approved development progress |
| `#release-notes` | `@everyone` read | Approved release notes |
| `#known-issues` | `@everyone` read | Verified known issues |
| `#testing` | `@everyone` write | Public testing rounds and tester feedback |

`#media` has a 5-second slowmode and `#account-help` has 10 seconds.

## Permission matrix

Channels are rows; columns are the eight roles (short names here, full names are `LoftLife | <name>`). Levels come directly from `CHANNEL_SPECS`:

- **M** — manage: view, send, `ManageMessages`, `ManageThreads`, `PinMessages`
- **W** — write: view, send, threads, reactions, attachments, embeds
- **R** — read: view and history, no sending
- **—** — no view at all
- **C** — voice: connect and speak, no text

Where a channel names a role, that level wins over the inherited `@everyone` level. Founder is added at **M** on a private channel only when the channel does not already name Founder; if a channel names Founder at **R**, that explicit level applies.

| Category | Channel | @everyone | Founder | Director | Management | Administrator | Moderator | Support | City Creator | Member |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| INFORMATION | `#welcome` | R | M | M | M | M | M | R | R | R |
| INFORMATION | `#announcements` | R | W | W | W | R | R | R | R | R |
| INFORMATION | `#rules` | R | M | M | M | M | M | R | R | R |
| INFORMATION | `#updates` | R | W | W | W | R | R | R | R | R |
| INFORMATION | `#game-information` | R | W | W | W | R | R | R | R | R |
| COMMUNITY | `#general` | W | M | M | M | M | M | W | W | W |
| COMMUNITY | `#introductions` | W | M | M | M | M | M | W | W | W |
| COMMUNITY | `#media` | W | M | M | M | M | M | W | W | W |
| COMMUNITY | `#suggestions` | W | R | R | R | M | M | W | W | W |
| COMMUNITY | `#questions` | W | M | M | M | M | M | M | W | W |
| LOFTLIFE GAME | `#game-news` | R | W | W | W | R | R | R | R | R |
| LOFTLIFE GAME | `#building-updates` | R | W | W | W | R | R | R | R | R |
| LOFTLIFE GAME | `#character-updates` | R | W | W | W | R | R | R | R | R |
| LOFTLIFE GAME | `#events` | R | M | M | M | M | M | R | R | R |
| LOFTLIFE GAME | `#player-help` | W | M | M | M | M | M | M | W | W |
| CITY CREATORS | `#creator-announcements` | — | W | W | W | — | — | — | R | — |
| CITY CREATORS | `#creator-discussion` | — | R | R | R | — | — | — | W | — |
| CITY CREATORS | `#asset-updates` | — | W | W | W | — | — | — | R | — |
| CITY CREATORS | `#creator-support` | — | R | R | R | M | — | M | W | — |
| SUPPORT | `#support-tickets` | — | R | R | R | R | — | W | — | — |
| SUPPORT | `#bug-reports` | W | R | R | R | R | R | M | W | W |
| SUPPORT | `#account-help` | R | R | R | R | M | R | M | R | R |
| SUPPORT | `#technical-support` | W | M | M | M | M | M | M | W | W |
| STAFF | `#staff-announcements` | — | W | W | W | R | R | R | — | — |
| STAFF | `#staff-chat` | — | W | W | W | W | W | W | — | — |
| STAFF | `#moderation` | — | R | R | R | R | W | R | — | — |
| STAFF | `#reports` | — | R | R | R | R | W | R | — | — |
| STAFF | `#staff-resources` | — | W | W | W | R | R | R | — | — |
| STAFF | `#audit-log` | — | R | R | R | R | R | — | — | — |
| DEVELOPMENT | `#development-updates` | R | W | W | W | R | R | R | R | R |
| DEVELOPMENT | `#testing` | W | M | M | M | M | M | W | W | W |
| DEVELOPMENT | `#release-notes` | R | W | W | W | R | R | R | R | R |
| DEVELOPMENT | `#known-issues` | R | R | R | R | W | R | W | R | R |
| VOICE LOUNGES | `#voice-rooms` | R | M | M | M | M | M | R | R | R |
| VOICE LOUNGES | `➕ Create a Room` | C | C | C | C | C | C | C | C | C |

The matrix reflects the same access rules `/setup` writes, and `verifyChannelAccess()` reads every overwrite back from Discord and reports `missing overwrite`, `cannot view`, `can still view`, `cannot send` or `can still send` per role. `/setup` prints those mismatches; it does not claim success when an overwrite did not stick.

## Commands

26 commands, registered on boot. `defaultPermission` only hides a command in Discord's picker; `handlers.mjs` re-checks the caller's role and capability on every use.

| Command | Minimum tier | Capability | Notes |
| --- | --- | --- | --- |
| `/help` | Everyone | — | Command list and where to get help |
| `/verify` | Everyone | — | Show link status and re-apply your role |
| `/link-account` | Everyone | — | Redeem a one-time code from Settings |
| `/unlink-account` | Everyone | — | Disconnect the LoftLife account |
| `/support` | Everyone | — | Open a private ticket (account, character, purchase, building, technical, bug) |
| `/report` | Everyone | — | Private report to moderation (harassment, spam, cheating, content, other) |
| `/player-info` | Everyone | — | Your own summary; staff can look up other members |
| `/game-status` | Everyone | — | Gateway, platform, rooms, open tickets, last announcement poll |
| `/updates` | Everyone | — | Recent approved releases |
| `/room` | Everyone | — | Rename, limit, lock, unlock, invite, kick, delete your temporary voice room |
| `/ticket` | LoftLife \| Support | — | `assign`, `note`, `close`, `reopen`, `status`; hidden behind `ManageThreads` |
| `/warn` | LoftLife \| Moderator | `ModerateMembers` | DM plus audit-log record |
| `/timeout` | LoftLife \| Moderator | `ModerateMembers` | Maximum 28 days |
| `/untimeout` | LoftLife \| Moderator | `ModerateMembers` | |
| `/purge` | LoftLife \| Moderator | `ManageMessages` | Last 100 messages, 14-day safe |
| `/slowmode` | LoftLife \| Moderator | `ManageMessages` | |
| `/lock` | LoftLife \| Moderator | `ManageMessages` | |
| `/unlock` | LoftLife \| Moderator | `ManageMessages` | |
| `/kick` | LoftLife \| Administrator | `KickMembers` | Moderators cannot kick |
| `/ban` | LoftLife \| Administrator | `BanMembers` | Founder protected |
| `/unban` | LoftLife \| Administrator | `BanMembers` | |
| `/sync` | LoftLife \| Management | — | Re-apply a member's platform role |
| `/announce` | LoftLife \| Director | — | Branded staff announcement (default `#announcements`) |
| `/publish-updates` | LoftLife \| Management | — | Publish approved development announcements now |
| `/setup` | LoftLife \| Founder | — | Categories, channels, guides, privacy; owner or Founder only |
| `/update` | LoftLife \| Founder | — | Reconcile the eight roles; owner or Founder only |

No command duplicates plain Discord functionality: there is no `/serverinfo`, `/userinfo` or `/ping`.

## Migration from the old ladder

The previous model had 41 roles plus aliases and notification opt-ins. Reconciliation renames a legacy role in place when the canonical name is free (keeping the role ID, members and overwrites), migrates members of a duplicate into the canonical role, verifies the result and only then deletes the old role. Integration-managed roles and roles whose members could not all be migrated are retained and reported.

### Role aliases

`ROLE_ALIASES` maps every legacy name onto one of the eight roles:

| Becomes | Legacy names |
| --- | --- |
| **LoftLife \| Founder** | `Founders`, `LoftLife Founder` |
| **LoftLife \| Director** | `Directors`, `LoftLife Director`, `Co-Founder`, `Executive Director`, `Assistant Director`, `LoftLife Administration` |
| **LoftLife \| Management** | `Management`, `Managers` |
| **LoftLife \| Administrator** | `Administrator`, `Administrators`, `Admin`, `Admins`, `Head Administrator`, `Head Admin`, `Assistant Head Administrator`, `Senior Administrator`, `Junior Administrator` |
| **LoftLife \| Moderator** | `Moderator`, `Moderators`, `Head Moderator`, `Senior Moderator`, `Trial Moderator` |
| **LoftLife \| Support** | `Support`, `Support Team`, `Support Agent`, `Senior Support`, `Trial Support`, `Head of Support`, `Assistant Head of Support`, `Head Developer`, `Lead Developer`, `Senior Developer`, `Developer`, `Junior Developer`, `Frontend Developer`, `Backend Developer`, `Game Systems Developer`, `UI/UX Designer`, `3D Artist`, `Technical Artist`, `QA Lead`, `QA Tester`, `Community Manager`, `Events Manager`, `Event Team`, `Events` |
| **LoftLife \| City Creator** | `CityCreator`, `City Creators`, `Creator Community` |
| **LoftLife \| Member** | `Member`, `Members`, `LoftLife Member`, `Verified Member`, `Player`, `Guest`, `Content Creator`, `Partnership Manager`, `Event Notifications`, `Update Notifications`, `Game Nights`, `Development Updates` |

There is no development role in the official hierarchy, so the old development tiers fold into **LoftLife | Support** — staff visibility without member moderation. Community & operations leads and the event team fold there too; individual content creators and partnership managers fold into **LoftLife | Member**. The server owner can reassign any of these by hand afterwards.

### Explicitly retired roles

`OBSOLETE_ROLES` covers the opt-ins and the one community role that has no direct replacement:

| Retired role | Migrates to | Reason |
| --- | --- | --- |
| `Creator Community` | **LoftLife \| City Creator** | Replaced by the platform-authorized City Creator role |
| `Event Notifications` | **LoftLife \| Member** | Opt-in notification roles were retired |
| `Update Notifications` | **LoftLife \| Member** | Opt-in notification roles were retired |
| `Game Nights` | **LoftLife \| Member** | Opt-in notification roles were retired |
| `Development Updates` | **LoftLife \| Member** | Opt-in notification roles were retired |

### Channel renames

Existing channels are renamed and moved in place, so history, pins and links survive. Names already in use are not duplicated.

| Canonical channel | Reused from |
| --- | --- |
| `#updates` | `#loftlife-updates` |
| `#game-information` | `#game-info`, `#faq` |
| `#general` | `#general-chat` |
| `#media` | `#media-share` |
| `#suggestions` | `#feature-requests` |
| `#questions` | `#member-questions`, `#game-discussion` |
| `#events` | `#community-events` |
| `#player-help` | `#member-support` |
| `#creator-announcements` | `#city-creators` |
| `#support-tickets` | `#support-chat`, `#support-headquarters` |
| `#bug-reports` | `#report-a-bug` |
| `#account-help` | `#account-linking` |
| `#staff-announcements` | `#admin-announcements` |
| `#staff-chat` | `#admin-chat`, `#administrator-headquarters`, `#moderator-chat`, `#moderator-headquarters`, `#executive-chat`, `#founder-headquarters` |
| `#moderation` | `#mod-channel` |
| `#reports` | `#moderation-reports`, `#member-reports`, `#admin-reports` |
| `#staff-resources` | `#leadership-meetings`, `#management-office` |
| `#audit-log` | `#administrative-logs`, `#internal-operations`, `#mod-log`, `#moderation-logs`, `#executive-logs`, `#support-logs` |
| `#development-updates` | `#development-announcements` |
| `#testing` | `#testing-and-qa` |
| `#release-notes` | `#releases-and-deployments` |
| `#known-issues` | `#bug-tracker` |
| `#voice-rooms` | `#voice-lounges` |

### Category renames

| Canonical category | Reused from |
| --- | --- |
| INFORMATION | `START HERE`, `PUBLIC COMMUNITY`, `INFO` |
| COMMUNITY | `COMMUNITY` |
| LOFTLIFE GAME | `LOFTLIFE`, `GAME` |
| CITY CREATORS | `COMMUNITY & OPERATIONS`, `CREATORS` |
| SUPPORT | `HELP & SUPPORT` |
| STAFF | `EXECUTIVE HEADQUARTERS`, `ADMINISTRATION`, `MODERATION`, `LOFTLIFE STAFF` |
| DEVELOPMENT | `DEVELOPMENT HEADQUARTERS` |
| VOICE LOUNGES | — |

Empty legacy categories are deleted; a legacy category that still holds channels the bot does not own is kept and reported for a human to resolve. A duplicate channel is only deleted when it has never held a message.

## Auditing and applying the model

1. **Audit before changing anything.** `cd discord-bot && npm run audit` connects read-only, prints the current roles, colours, positions, categories, channels and overwrites with the proposed role/channel changes, and runs 15 verification checks. It writes the raw snapshot to `.discord-audit.json` in the current directory (use `--out <path>` to put it elsewhere; that file is not currently in `.gitignore`, so do not commit it) and exits `1` if any check fails. It is safe to run against production: nothing is written to Discord.
2. **Place the bot role.** Move the LoftLife bot role above all eight LoftLife roles in Server Settings → Roles. Founder may sit above the bot if the owner prefers; the bot then leaves Founder untouched and reports it. In that arrangement the audit's "Bot role sits above every LoftLife role" check reports a failure by design — verify Founder manually instead. A bot at the bottom of the list is refused rather than half-applied.
3. **Run `/update`** (server owner or Founder). It creates the eight roles, renames aliases in place, migrates and retires obsolete roles, applies colours and permissions, orders the ladder and reads everything back. If Discord had no room below the bot role it says so; raise the bot role and run it again.
4. **Run `/setup`** (server owner or Founder). It reuses and renames channels, creates what is missing, applies every overwrite, posts or edits the guides and reports access mismatches.
5. **Run both again.** A second run must report no created roles or renamed channels; that is the idempotency check.
6. **Re-run `npm run audit`.** All 15 checks should pass; anything that fails names the role or channel.

Verification checks in `npm run audit`:

1. All eight official roles exist
2. Role hierarchy order is correct
3. Role colours match the LoftLife palette
4. No duplicated LoftLife prefix
5. No obsolete roles conflict with the hierarchy
6. Only Founder holds Administrator
7. Private categories are hidden from `@everyone` and from Member
8. City Creator reaches creator channels and Member does not
9. Support can work tickets and Member cannot see them
10. Moderators reach moderation channels
11. Every planned channel is present
12. No duplicate channels in a category
13. Category order matches the plan
14. Bot holds the permissions it needs and no Administrator requirement
15. Bot role sits above every LoftLife role

## Known limitations

- The live official guild has **not** been audited or modified from this repository session; the checks above are the procedure, not a recorded result.
- Permission verification covers view and send. Finer overwrite bits (pin, mention, thread creation) are written but are not individually read back.
- Founder's automatic `manage` on private channels applies only where the channel does not already list Founder; `#support-tickets`, `#creator-support`, `#moderation` and `#reports` list Founder at read, and `#suggestions` lists leadership at read, which is the explicit level that applies.
- `LoftLife | Member` is not hoisted, so it does not get its own member-list group.
- Legacy development roles have no exact equivalent and fold into Support; the owner may want to reassign those members.
