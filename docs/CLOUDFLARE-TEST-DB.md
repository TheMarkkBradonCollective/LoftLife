# Cloudflare test database — exact setup

Status: **blocked in this workspace.** No database URL or provisioning access is
available. Nothing below was run against a real database, and no credentials are
stored in the repository.

## What the Worker needs

| Name | Kind | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | secret | Postgres connection string (Neon pooled, `sslmode=require`) |
| `LOFTLIFE_SESSION_SECRET` | secret | 32+ character random string used to sign guest sessions |

The Durable Object accepts a socket only after `hello` verifies the guest token
against `ll_guest_sessions`, so without `DATABASE_URL` no lift state is ever
written and the persistence test cannot start.

## 1. Create the database

Use a Neon branch or a dedicated test database. Do not point tests at
production. Copy the **pooled** connection string.

## 2. Apply the schema

Migrations are plain SQL in `migrations/`, applied in filename order:

```bash
for f in migrations/*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

Then seed the catalog if the test needs shop or furniture data:

```bash
DATABASE_URL=... npm run db:seed
```

## 3. Local Worker secrets

Create `.dev.vars` in the repository root. It is git-ignored; never commit it.

```
DATABASE_URL=postgres://...sslmode=require
LOFTLIFE_SESSION_SECRET=<32+ random characters>
```

## 4. Run the Worker locally with persistent Durable Object storage

```bash
npx wrangler dev --local --port 8799 --persist-to .tmp/do-persist
```

Check `GET /api/health` returns 200 with `"realtime": true`.

## 5. Persistence and restart test

1. `POST /api/guest/session` twice; keep both tokens.
2. Connect both sockets to `ws://127.0.0.1:8799/ws?instance=city`.
3. Call the lift, board both guests, press L2, wait for arrival.
4. Confirm both snapshots show the same car, floor 2, two passengers.
5. Stop `wrangler dev` (Ctrl+C). Restart it with the **same** `--persist-to`.
6. Reconnect with the same tokens.
7. Assert: the car is at floor 2, doors closed, passengers empty, and a new
   call is answered.

Expected result: the car keeps its floor and requests; seats are dropped because
the sockets are new, so no rider is trapped in a closed cab.

## 6. Deployed test environment

For a deployed test Worker, set the same two values as secrets:

```bash
npx wrangler secret put DATABASE_URL
npx wrangler secret put LOFTLIFE_SESSION_SECRET
```

Do not deploy from this branch as part of review.

## What is already proven without a database

- The save/restore code is covered by `server/test/worker-multiplayer.test.mjs`
  against an in-process storage double: ride to L2, restart the object over the
  same storage, car restored at L2, empty, doors closed, callable.
- That test proves the logic, not a real workerd eviction.
