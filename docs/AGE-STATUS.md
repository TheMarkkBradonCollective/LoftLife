# LoftLife — Official age status (Trust & Safety)

Every player is classified into exactly one of three age statuses. The label and
colour are fixed by product policy and used on every surface:

| Status | Label | Colour | Who it applies to | Access |
| --- | --- | --- | --- | --- |
| `minor` | **MINOR** | Yellow `#FACC15` | Under 18, and **every** unverified, pending, rejected, expired or revoked account | Standard (minor-level) access only |
| `18+` | **18+** | Orange `#F97316` | Successfully verified, aged 18–20 | Approved 18+ venues and activities |
| `21+` | **21+** | Blue `#3B82F6` | Successfully verified, aged 21 or older | Approved 18+ **and** 21+ environments |

MINOR is the default and the restrictive fallback. A verified 21+ account also
satisfies 18+ access. The retired red/green age badge design is gone.

## How the status is decided

`shared/age-status.mjs` owns the labels, colours, derivation and access rules;
`server/ageStatus.mjs` is the only code that reads the database to produce them.

```
effective verification = verified AND not expired AND not revoked
age                     = whole years since the verified date of birth
status                  = minor if verification is not effective or age < 18
                          18+   if 18 <= age < 21
                          21+   if age >= 21
```

* **Never client-selectable.** No route accepts an age status. `PATCH
  /api/profile` ignores submitted `ageStatus`, `dateOfBirth` or `identity`
  fields; the only input is the date of birth on a verification request, which
  staff review before it has any effect.
* **Verification is a prerequisite.** A request starts `pending` and stays
  MINOR. Staff with the `verify_players` permission approve it, which records the
  review, sets a **12-month expiry** and enables the derived adult status.
* **Expiry** falls back to MINOR automatically without deleting history.
* **Revocation** (`decision: "revoked"`) immediately returns the account to
  MINOR, records the reviewer and reason in `verification_events`, and closes
  adult venues.
* **Under-18s** may be identity-verified, but their age status remains MINOR.
* Guests are MINOR.

## Privacy

The date of birth is stored privately in `player_verifications` and is only
returned in the staff review queue. Players see a masked value (`••••-••-DD`)
for their own record; other players receive only `{status, label, color,
canAccess18, canAccess21}`. The public profile, search, friend list,
conversation list, chat authors and in-world presence never include a date of
birth.

## Enforcement

Badges are indicators; permissions are enforced server-side in the same places
the door is:

* `server/worlds.mjs` — `canEnterWorld()` checks the venue's `age_rating`
  against the derived status. Owners are not exempt; staff moderation is the
  only bypass.
* `GET /api/worlds/:id/entry` returns `403 age_verification_required` with a
  precise message before a socket can connect.
* `src/cloudflare/worlds.ts` — the edge repeats the same check (`ageGate`) for
  its own entry route and marks `canEnter` false in listings.
* Creating or editing a venue rating requires the author to already qualify for
  that rating (a MINOR cannot author an 18+ listing; 18+ cannot author 21+).
  Staff may moderate.

## Where the badge appears

| Surface | File |
| --- | --- |
| Profile header and identity panel | `src/platform/ProfilePage.tsx` |
| Player card (in-world, voice controls) | `src/hud/PlayerCard.tsx` |
| Voice / people-here lists | `src/hud/GameMenu.tsx` |
| Friend list and requests | `src/platform/FriendsPage.tsx` |
| Conversations and thread header | `src/platform/MessagesPage.tsx` |
| Player search / public profile payloads | `server/social.mjs`, `GET /api/profiles/:handle` |
| Venue listings and entry | `src/components/WorldsModal.tsx`, `src/platform/cards.tsx` |
| Event listings | `src/platform/ExplorePage.tsx` |
| Moderation / administration | `src/components/AdminDashboard.tsx` |
| In-world presence payload | `server/realtime.mjs` (`playerView`) |

The single component is `src/components/AgeStatusBadge.tsx`; it reads the
server's label and colour, so a new colour can never drift between screens.

## Data

`migrations/0020_age_status.sql` (Neon) and the matching in-place SQLite upgrade
in `server/db.mjs` add:

* `player_verifications.date_of_birth` (private), `age_expires_at`,
  `age_revoked_at`.
* `worlds.age_rating` (`all` | `18+` | `21+`, default `all`).

Existing accounts have no verified date of birth, so they remain MINOR until a
reviewed request completes.

## Tests

`server/test/age-status.test.mjs` covers all three badge states and colours,
pending/verified/revoked/expired transitions, the under-18-but-verified case,
client-supplied age rejection, venue entry refusals for MINOR and 18+ against a
21+ venue, MINOR authors being unable to rate a venue, and that no date of birth
reaches another player. `npm test` runs it with the rest of the suite.
