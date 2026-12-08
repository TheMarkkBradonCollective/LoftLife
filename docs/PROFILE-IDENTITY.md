# LoftLife — Profile, identity and social reputation

The profile is a player's identity and social home: who they are, what they
have earned, who they are connected to and what they have achieved. Everything
on it comes from the server; the client can read it and describe it, but cannot
submit a score, a balance, a connection total, an achievement or a verification
flag.

## The profile dashboard

`GET /api/profile/dashboard` returns one payload:

```json
{
  "profile": { "displayName": "…", "handle": "…", "bio": "…", "avatar": {…}, "createdAt": 0 },
  "identity": {
    "aura":      { "value": 0, "tier": "Newcomer", "breakdown": […], "recent": […], "rules": {…} },
    "pulse":     { "value": 0, "tier": "Quiet", "today": 0, "breakdown": […], "rules": {…} },
    "streaks":   { "lifetime": 0, "activeCount": 0, "expiredCount": 0, "active": [], "expired": [] },
    "verified":  { "status": "unverified", "verified": false, "canRequest": true, "…": "…" },
    "membership":{ "tier": "member", "label": "Member", "since": 0 },
    "achievements": { "total": 21, "unlocked": 0, "progress": […], "recent": [] },
    "stats":     { "friends": 0, "furniture": 0, "messages": 0, "…": 0 }
  },
  "wallet": { "yuanzi": 300, "tongbao": 100, "retained": { "marks": 0, "cash": 0 } },
  "bank":   { "balances": { "yuanzi": 0, "tongbao": 0 }, "…": "…" },
  "inventorySummary": { "furniture": 0, "clothing": 0 }
}
```

Display name and bio are edited through `PATCH /api/profile` and persist to the
account. Everything else is derived. Empty states are honest: a new account
shows zero AURA, zero PULSE, zero connections and unearned achievements rather
than sample values.

## AURA — social reputation (purple `#A78BFA`)

AURA is earned only from server-observed positive community contributions.
Each signal has a per-UTC-day cap and an idempotency key:

| Signal | Points | Cap/day | Notes |
| --- | --- | --- | --- |
| Complete your profile | 5 | 1 | once per account |
| Make a connection | 3 | 5 | once per unique peer |
| Unlock an achievement | 2 | 10 | once per achievement stage |
| Host a public space | 4 | 3 | published world visited |
| Verified identity | 15 | 1 | once, after staff approval |

Anti-abuse: `AURA_RULES.dailyEarnCap` (60/day), `maxPointsPerEvent` (15), no
self-award, unique `idempotency_key` on every `aura_events` row, and an
incremented `player_identity.aura` that no route accepts from a request body.
`GET /api/identity` returns the breakdown of how each point was earned.

## PULSE — activity and engagement (blue `#38BDF8`)

PULSE measures meaningful activity, not clicks. Signals and caps:

| Signal | Points | Cap/day | Source |
| --- | --- | --- | --- |
| Talk with the city | 1 | 10 | chat messages (deduplicated per room in a 30-minute window) |
| Build and decorate | 2 | 15 | validated build operations |
| Take part in the economy | 3 | 5 | completed purchases |
| Meet someone new | 2 | 5 | new accepted connection |
| Ride the city | 1 | 8 | completed journeys |

The same action with the same reference inside `PULSE_RULES.repeatWindowMs`
earns nothing, so repeating one action cannot farm points. Scores and events
are written by the server only.

## STREAKS — social connections (pink `#EC4899`)

* A **lifetime connection** is one unique player pair, recorded once in
  `player_connections` (both directions) and counted by an increment-only
  `connections_lifetime` column.
* Removing a friendship, or a streak expiring, **never lowers** a lifetime
  total. Re-adding the same player never counts twice.
* `streaks` keeps one row per pair with `active` / `expired` status, the start
  date, the last interaction and the best day count. A streak expires after 14
  inactive days; the row stays as history.
* Connections are created only by real accepted interactions (friend request
  accepted by the other player), never by a one-way request.

The profile shows the lifetime total, active connections and expired history
separately.

## Age status — MINOR / 18+ / 21+ (Trust & Safety)

Age status is separate from identity authenticity and is covered in full in
[AGE-STATUS.md](AGE-STATUS.md): MINOR yellow `#FACC15`, 18+ orange `#F97316`,
21+ blue `#3B82F6`. The verification request now also collects a private date of
birth; staff approval sets a 12-month expiry, and expiry or revocation returns
the account to MINOR. The dashboard exposes `identity.age` and every player
payload carries only `{status, label, color, canAccess18, canAccess21}`.

## VERIFIED — identity authenticity (green `#22C55E`)

Verification is an account state, not a badge and not a reputation score. It
cannot be bought and cannot be earned through play.

1. The player submits a request with a statement (20–600 characters):
   `POST /api/identity/verify/request`.
2. The request becomes `pending` and appears in the staff queue.
3. A reviewer holding the `verify_players` permission approves or declines:
   `POST /api/admin/console/verification/:userId`.
4. Only then does `verified` become true, add the green profile badge and grant
   the one-time 15 AURA signal.

States: `unverified`, `pending`, `verified`, `rejected` (a new request is
available after a 24-hour cooldown). Every change writes a row to
`verification_events` (and `audit_log`), including who reviewed it and any
note. Approval requires the explicit `verify_players` capability in
`shared/staff-permissions.mjs` on both the Node authority and the Cloudflare
console; a player can never review their own request.

## ACHIEVEMENTS (yellow `#FACC15`)

Definitions live in `shared/identity.mjs`: each has a real metric, 1–3 stages
and thresholds. The server computes the metric from the tables that own it and
writes one `achievement_awards` row per stage — unique per
`(user_id, achievement_id, stage)`, so re-evaluating is a no-op.

Metrics: furniture owned, lifetime connections, PULSE, AURA, best streak days,
published worlds, validated builds, messages, completed purchases and verified
identity.

`GET /api/achievements` returns every definition with current value, stage,
next threshold and progress, plus recent unlocks. The profile shows a progress
summary and the recent unlocks; the dedicated Achievements page shows the full
catalogue with stage details.

## Membership

The membership line is derived from real account state, never set by hand:
`staff` for staff roles, `city_creator` for approved published city spaces,
otherwise `member`. The member-since date is the account creation date.

## Data model

SQLite (`server/db.mjs`) and Neon (`migrations/0019_profile_social_identity.sql`)
hold the same tables:

| Table | Purpose |
| --- | --- |
| `player_identity` | AURA, PULSE, lifetime connections, best streak, membership |
| `aura_events` | append-only AURA awards (kind, points, day, idempotency key) |
| `pulse_events` | append-only PULSE events (kind, points, ref, day, idempotency) |
| `player_connections` | one row per unique pair, for ever |
| `streaks` | active/expired streak per pair with best day count |
| `achievement_awards` | one row per unlocked stage with timestamp |
| `player_verifications` | current verification state + submitted statement |
| `verification_events` | append-only verification audit history |

## Tests

`server/test/profile-identity.test.mjs` covers the whole experience against the
real HTTP API and a temporary database:

* profile payload and honest empty states;
* profile edits persist, and profile AURA is granted once;
* a connection counts once, survives unfriending, re-adding and duplicate
  requests;
* PULSE grows from a real purchase and cannot be submitted;
* verification requires a statement, refuses self-review and duplicate
  requests, and only a reviewer can approve it;
* achievements unlock from real activity and never double-award.

## Remaining limitations

* The profile page in the platform shell shows wallet balances read-only; the
  wallet/bank/shop modals live in the in-game HUD.
* Verification statements are held as text for review; no document uploads are
  collected.
* Host-a-public-space AURA is defined but only awarded once a published world
  actually hosts visitors; no synthetic host events are generated.
