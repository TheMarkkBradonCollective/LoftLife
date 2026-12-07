# LoftLife Administration, Staff Roles & Permissions

The platform authority model is defined once, in
[`shared/staff-permissions.mjs`](../shared/staff-permissions.mjs), and enforced by
the Cloudflare Worker on every request. Hiding a control in the dashboard is
never authorization: the Worker re-resolves the acting account's role from
`ll_staff_assignments` and checks an explicit permission on each route.

City Creator and Member are community roles, not staff appointments. City
Creator is derived from approved city ownership; Member is the baseline for
every other account. Neither carries a staff permission and neither can be
granted by hand.

## Role hierarchy

Exactly eight roles, highest first. Every role has one unique colour, identical
to the Discord role in [`DISCORD-ROLES.md`](./DISCORD-ROLES.md). Display names
carry exactly one `LoftLife | ` prefix.

| # | Key | Display name | Colour | Type |
|---|-----|--------------|--------|------|
| 1 | `founder` | LoftLife \| Founder | `#FF4FA3` | Staff |
| 2 | `director` | LoftLife \| Director | `#F35FB7` | Staff |
| 3 | `management` | LoftLife \| Management | `#E772CB` | Staff |
| 4 | `administrator` | LoftLife \| Administrator | `#63B0EF` | Staff |
| 5 | `moderator` | LoftLife \| Moderator | `#51A3E7` | Staff |
| 6 | `support` | LoftLife \| Support | `#428FDD` | Staff |
| 7 | `city_creator` | LoftLife \| City Creator | `#A5A5EF` | Community |
| 8 | `member` | LoftLife \| Member | `#386FC6` | Community |

Founders are the two designated founding accounts. A Founder seat is never
created, granted or changed through the console; it exists only through the
bootstrap described below. No account can grant itself a role or edit its own
assignment.

## Permission matrix

Permissions are listed explicitly per role. A rank change never widens access —
`administrator` does not inherit `assign_roles`, and `support` does not inherit
moderation. The dashboard renders this same table from
`GET /api/admin/console/permissions`.

| Permission | Founder | Director | Management | Administrator | Moderator | Support | City Creator | Member |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `view_admin_dashboard` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| `view_staff_directory` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| `view_player_profiles` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| `manage_player_accounts` | ✓ | ✓ | ✓ | ✓ | | | | |
| `assign_roles` | ✓ | ✓ | ✓ | | | | | |
| `moderate_players` | ✓ | ✓ | ✓ | ✓ | ✓ | | | |
| `review_reports` | ✓ | ✓ | ✓ | ✓ | ✓ | | | |
| `view_moderation_history` | ✓ | ✓ | ✓ | ✓ | ✓ | | | |
| `review_appeals` | ✓ | ✓ | ✓ | | | | | |
| `manage_building_access` | ✓ | ✓ | ✓ | ✓ | | | | |
| `manage_public_spaces` | ✓ | ✓ | ✓ | ✓ | | | | |
| `manage_room_permissions` | ✓ | ✓ | ✓ | ✓ | | | | |
| `manage_city_settings` | ✓ | ✓ | | | | | | |
| `manage_approved_assets` | ✓ | ✓ | ✓ | ✓ | | | | |
| `manage_economy` | ✓ | ✓ | | | | | | |
| `manage_announcements` | ✓ | ✓ | ✓ | | | | | |
| `manage_community_settings` | ✓ | ✓ | | | | | | |
| `access_support_tools` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| `manage_support_requests` | ✓ | ✓ | ✓ | ✓ | | ✓ | | |
| `view_audit_logs` | ✓ | ✓ | ✓ | ✓ | | | | |

Deliberate boundaries:

- **Support** answers support requests and reads permitted player profile
  fields. It cannot moderate, suspend, assign roles, read audit logs, touch the
  economy or change any setting.
- **Moderator** reviews reports, warns/restricts/suspends players and reads
  moderation history. It cannot assign roles, change city settings, manage
  assets, the economy or audit logs.
- **Administrator** adds account, building, room and asset management. It still
  cannot assign roles, review appeals, change city settings or use the economy.
- **Management** runs daily operations and appoints Moderator and Support only.
- **Director** holds full operational authority below Founder.
- **City Creator** and **Member** hold no staff permission at all.

## Appointment rules

`canAssignRole` and `canModifyStaffAssignment` in the shared module are the only
appointment rules; both the Worker and the tests use them.

- Only Founder, Director and Management may appoint anyone.
- Founder appoints Director, Management, Administrator, Moderator and Support.
- Director appoints Management, Administrator, Moderator and Support.
- Management appoints Moderator and Support.
- Nobody appoints Founder, City Creator or Member.
- A member may only be modified below the actor's own tier.
- Self-changes are refused (`self_change`).
- Founder targets are refused (`founder_protected`).
- A non-Founder may only grant departments they hold themselves.
- Every appointment and removal is audited with the previous and new role and
  departments, and the member is notified.

Departments: `development`, `community`, `operations`, `marketing`, `finance`,
`player-support`, `executive`.

### Founder bootstrap

Set the Worker variable/secret `LOFTLIFE_FOUNDER_EMAILS` to exactly two
comma-separated email addresses, in order: Markk, then Alijah. The Worker
resolves those exact accounts and upserts the two protected Founder assignments
on login and when the console opens. If one has not registered yet, its seat is
assigned as soon as that account exists. No real address is committed to Git.

## API

All administration routes are same-origin, require a live session, and return
`403` with a reason when the acting role lacks the permission. Responses are
`cache-control: no-store`.

| Method & path | Permission | Purpose |
|---|---|---|
| `GET /api/admin/console/access` | staff | Actor role, display name, colour, permissions |
| `GET /api/admin/console` | `view_admin_dashboard` | Overview, scoped staff/reports/players/audit |
| `GET /api/admin/console/permissions` | `view_staff_directory` | Role/permission matrix |
| `POST /api/admin/console/accounts` | Founder only | Create a player or staff account |
| `POST /api/admin/console/staff` | `assign_roles` | Appoint or change a role |
| `DELETE /api/admin/console/staff/:id` | `assign_roles` | Remove a staff role |
| `GET /api/admin/console/players/:id` | `view_player_profiles` | Permitted profile, history, reports, room grants |
| `POST /api/admin/console/players/:id/suspension` | `moderate_players` | Legacy temporary suspension |
| `POST /api/admin/console/players/:id/moderation` | `moderate_players` | Warning, restriction, suspension, escalation, note |
| `POST /api/admin/console/moderation/:id/revoke` | `moderate_players` | Revoke a restriction or suspension |
| `POST /api/admin/console/reports/:id` | `review_reports` | Mark a report reviewed/actioned |
| `GET /api/admin/console/appeals` | `review_appeals` | Appeal queue |
| `POST /api/admin/console/appeals/:id/review` | `review_appeals` | Uphold or overturn |
| `GET/POST /api/admin/console/support` | `access_support_tools` / `manage_support_requests` | Support queue / log a request |
| `GET/POST /api/admin/console/support/:id` | `access_support_tools` / `manage_support_requests` | Detail and notes |
| `GET/POST/DELETE /api/admin/console/announcements` | staff / `manage_announcements` | Announcements |
| `GET /api/admin/console/buildings` | `manage_building_access` or `manage_public_spaces` | Worlds and suites with status/visibility |
| `POST /api/admin/console/buildings/:id` | per field: building / public space / city | Status, access, publication, official flag, suite visibility |
| `GET/POST/DELETE /api/admin/console/rooms/access` | `manage_room_permissions` | Recorded room grants |
| `GET /api/admin/console/notifications` | staff | Own and role-targeted notices |
| economy routes | `manage_economy` | Wallet inspection, adjustment, grant, refund |
| asset routes | `manage_approved_assets` | Retire/restore catalog assets |

Player-facing routes (own data only):

| Method & path | Purpose |
|---|---|
| `GET /api/moderation/actions` | Own moderation history |
| `GET/POST /api/moderation/appeals` | Own appeals; submit one |
| `GET/POST /api/support/requests` | Own support requests |
| `GET /api/notifications`, `POST /api/notifications/:id/read` | Own notices |

## Database

Apply migrations in order. Both are additive and do not alter existing account,
wallet, room, report or audit records.

- `migrations/0011_founder_admin.sql` — `ll_staff_assignments`, `ll_admin_audit`.
- `migrations/0017_staff_permissions.sql` —
  - `ll_moderation_actions`: append-only warnings, restrictions, suspensions,
    escalations and notes, with actor, reason, duration, expiry, previous/new
    state and revocation record.
  - `ll_moderation_appeals`: the player's appeal and the reviewer's decision.
  - `ll_support_requests`, `ll_support_notes`.
  - `ll_staff_notifications`: unique `dedupe_key`, so a retried request cannot
    duplicate a notice.
  - `ll_admin_announcements`: active/retired in-game announcements.
  - `ll_room_access_grants`: recorded grants with a partial unique index on live
    grants.
  - An append-only trigger on `ll_admin_audit`, matching the ledger: UPDATE and
    DELETE raise `administrative audit history is append-only`.

`ll_staff_assignments.role` intentionally remains restricted to the six staff
roles. City Creator and Member are never rows there.

## Moderation workflow

1. A player submits a report (`POST /api/reports`); the report queue and every
   reviewing tier receive a deduplicated notification.
2. A reviewer marks it `reviewed` or `actioned`. Only a moderator or above can
   act on the player.
3. A moderation action records the kind, reason, staff note, duration, expiry
   and the previous/new account state, attributed to the staff account.
   Suspensions and restrictions also invalidate live sessions.
4. The player is notified and can appeal. An appeal may be upheld or overturned
   by Founder, Director or Management. Overturning lifts the restriction and
   revokes the action, but never edits the original record.
5. Continuations escalate through a new action with its own record. Nothing in
   the history can be rewritten or deleted by an administrative request.

## Audit logging

Every appointment, removal, moderation action, appeal decision, support
change, announcement, room grant and economy adjustment writes to
`ll_admin_audit` (or the narrower moderation/support tables). Records store the
staff account, action, target, timestamp, detail and, where relevant, the
previous and new state and reason. The table is append-only at the database
level.

## Buildings and rooms

- Public spaces and building access are gated by `manage_building_access` and
  `manage_public_spaces`.
- Ordinary staff never inherit private room ownership. A staff member who does
  not own a room can only reach it through a recorded `ll_room_access_grants`
  row created by someone with `manage_room_permissions`, with a mandatory
  reason and optional expiry, and the grantee is notified.
- Owner, friend and invite access rules are unchanged. The grant path is
  additive; it does not replace or weaken them.
- City-wide settings and official city state require `manage_city_settings`,
  which only Founder and Director hold. City Creator does not gain staff rights;
  its own-city rights continue to come from ownership.

## Notifications

New reports notify Founder, Director, Management, Administrator and Moderator.
New appeals notify Management and Founder. Role changes, moderation actions,
appeal decisions, support status changes and room grants notify the affected
account. `dedupe_key` makes each notice idempotent. Notifications respect the
recipient's role; a Support member never receives a moderation queue notice.

## Discord coordination

[`discord-bot/lib/roles.mjs`](../discord-bot/lib/roles.mjs) defines the same
eight role names, order and colours. `server/test/staff-permissions.test.mjs`
fails if the two palettes drift. The gateway syncs staff roles downward from the
platform, removes a role when the platform no longer grants it, never grants
Founder automatically (server owner only), and never grants City Creator by
hand. Discord permissions are access to Discord channels only; they never
replace in-game authorization.

## Testing

```bash
node --test server/test/staff-permissions.test.mjs server/test/admin-authorization.test.mjs
npm test          # full suite
npm run lint      # tsc --noEmit
npm run build
```

`staff-permissions.test.mjs` asserts the hierarchy, unique colours, Discord
palette parity, every permission boundary, appointment scope and normalization.

`admin-authorization.test.mjs` bundles the shipping `admin.ts` and drives real
requests against an in-memory SQL stub. It verifies:

- signed-out `401`; player and City Creator `403` on the console;
- Support cannot suspend, assign, announce or read audit data;
- Moderator can suspend, is audited, cannot assign;
- moderation actions are persisted, attributed and notify the player;
- Management appoints Support but not Director;
- self-changes, Founder seats and cross-department grants are refused;
- player profiles never contain a password hash or token, and email is only
  returned with `manage_player_accounts`;
- staff accounts cannot be moderated through the player workflow;
- appeals, support notes, announcements, the matrix and room grants follow the
  same server-side rules.

## Integration requirements for the final merge (Chat 12)

- **Neon:** apply `0017_staff_permissions.sql` after `0011`; no data migration
  is required. The append-only audit trigger and partial unique index only take
  effect in Postgres and are not exercised by the in-memory tests.
- **Cloudflare Worker:** `admin.ts` exports `handleAdminRoute` and
  `handlePlayerAdminRoute`; `worker.ts` routes `/api/admin/console*`,
  `/api/moderation*`, `/api/support*` and `/api/notifications*`. No new Durable
  Object or binding is required. `LOFTLIFE_FOUNDER_EMAILS` must be set to the
  two founding addresses.
- **Other modules:** reports come from `src/cloudflare/social.ts`; room ids are
  `ll_suites.id` or `ll_worlds.id`; economy routes reuse `ll_wallets`,
  `ll_ledger`, `ll_inventory` and `ll_promo_grants`; the asset tab calls the
  existing creator administration API. No competing account or permission
  system was added.
- **Discord:** no bot code change is required for this module. The gateway's
  existing role sync and audit tables remain authoritative for Discord; the
  platform still decides in-game authority.
- **Client:** `src/components/AdminDashboard.tsx` and `src/net/api.ts`; the
  console is already opened from Game Menu → Administration and is responsive
  from a 360 px phone width up to desktop.

### Known limitations

- The authorization tests use an SQL stub, not a live Neon branch. Database
  constraints and triggers must be verified against a Neon branch before
  production rollout.
- Discord role sync against a real guild was not run in this environment; the
  existing gateway tests and the palette parity test cover the mapping.
- Responsive layout was verified by build and CSS review, not on physical
  Android hardware.
- New in-game announcements are stored and listed in the console; the client
  banner that renders active announcements is part of the HUD module and is a
  documented integration point rather than a competing implementation.
