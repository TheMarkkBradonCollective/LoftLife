# Multiplayer & social overhaul

Status after the multiplayer/social pass: presence, movement, live appearance,
scene isolation, character selection and proximity-voice boundaries now agree
across the browser client, the Node development gateway and the shipping
Cloudflare Worker/Durable Object runtime.

## 1. Canonical source of truth (audited before changing anything)

Nothing was replaced or duplicated. The existing architecture is the only one:

```
Browser (React + Three.js)
  └─ /ws  ──► Cloudflare Worker ──► LoftLifeRealtime Durable Object (per instance)
                └─ Neon Postgres (accounts, profiles, social, chat history)
Local dev: Browser ──► Vite ──► Node HTTP + WebSocket gateway ──► SQLite
```

- **Production instance resolution:** `shared/instance.mjs`. The client asks for
  `city`; the resolver canonicalizes it to `city:main`. There is exactly one
  shared city instance (64 places) and one instance per player world
  (`world:<id>`). No numbered city shards, no second registry.
- **Production auth:** the Worker verifies the HMAC session token and checks the
  Neon session row. There is no separate multiplayer account store.
- **Local parity:** `server/realtime.mjs` implements the same message contract
  on SQLite. Both runtimes are tested because both ship in the repository.
- **Social data:** `friendships`, `blocks`, `chat_messages`, `dm_reads`,
  `profiles`, `reports` and `audit_log` were already the canonical stores. This
  pass did not add a competing store or migration.

## 2. Presence model

A player is present when their authenticated socket is a live member of an
instance:

- The gateway/DO keeps the socket's attachment (`Player`) as the authoritative
  record: `connId`, `userId`, `instanceId`, pose, scene fields, `lastSeen`.
- Instance membership is deduplicated by `userId` for each broadcast and for
  presence counts. A reconnect never counts twice.
- A second account socket replaces the older one: the old socket receives
  `{t:'replaced'}`, is removed, and closes with code `4003`. Presence then has
  one entry. This is covered in both runtimes' tests.
- Disconnects broadcast `leave` and remove the player; idle sockets are closed
  by the gateway heartbeat (Node: 60 s) or the Durable Object alarm (90 s idle,
  session expiry checked every 15 s).
- Capacity is enforced at join (`instance_full`, close `1013`). A player already
  inside is never rejected when reconnecting.
- `GET /api/presence` merges the live instance counts. The HUD's "here" count
  comes from the same instance membership, not from a fabricated number.

Guest sessions are real sessions: they use a signed guest token, appear as
`Guest User - <name>`, count toward city presence, can use nearby/city chat and
proximity voice listening, and are refused account-only features (parties,
DMs, friends, private worlds, `joinFriend`).

## 3. Scene model: what "together" means

`shared/presence.mjs` is the single rule used by visibility, nameplates, text
range, voice and the server relay:

> Two players share a scene when their location matches (TheCity `world` and
> `transit` are the same city scene), their floor matches, and — inside a suite
> or residential room — their room number matches.

Why: hallway and suite coordinates repeat on every floor, and every suite uses
the same local coordinate space. Before this pass the client filtered only by
location + floor, so two players in different suites on the same floor were
drawn into one another's rooms. The production Durable Object also omitted the
floor from all snapshots, so every production player appeared on floor 1.

Both defects are fixed:

- Poses carry `floor` (1–9) and `room` (numeric suite id).
- The Worker/DO `publicPlayer` includes `floor`; snapshots and `join` include it.
- The client filters the world HUD/render list with `isSameScene`.
- `RoomViewport` applies the same filter at render time, and nested interior
  zones still hide players through walls.
- Local text chat is range-gated **and** scene-gated in both runtimes.
- Voice signalling is refused across scenes by both gateways, so an offer never
  leaks to another suite or floor.

## 4. Movement synchronisation

Unchanged contract, extended with the missing scene fields:

- Client → server: `pose` at 10 Hz (`x, y, z, yaw, emote, location, zone, room,
  floor, voice, voiceMode`). No pose is sent before the scene reports a real
  position.
- Server → clients: `snapshot` at 10 Hz with the full member list, plus
  incremental `join` / `leave`.
- The remote rig interpolates toward the last authoritative position, settles
  exactly when stationary, and derives walk/run from actual position deltas.
  Emotes in the shared vocabulary (`idle, walk, sit, lie, wave, dance, cheer,
  jump`) are relayed and animated; arbitrary labels are rejected.
- Server checks: bounded world (±1500 m), bounded step by elapsed time
  (12 m/s + slack), spawn grace on join, teleport strikes, transit ownership.
  `run` is part of the shared animation vocabulary; the remote rig also derives
  gait from position deltas so a stale label cannot make a stopped player walk.
- A stationary player keeps sending poses but at the same values, so no
  interpolation drift occurs and updates remain bounded.

## 5. Live appearance (outfits, hair, accessories)

Previously a player's avatar was read once at `hello`. Changing an outfit saved
the profile but every other player kept the old model until a reconnect.

New flow:

1. The client saves the outfit through the existing `PATCH /api/profile`
   (wardrobe ownership and paid-foundation checks still apply server-side).
2. On success the client sends `{t:'appearance'}`.
3. The gateway re-reads the **saved profile** for an account (never trusts the
   message) or validates a guest avatar with the same allow-list used at hello.
4. If the serialized avatar changed, it updates the player attachment and
   broadcasts `{t:'appearance', connId, avatar}` to the instance.
5. Receiving clients replace only that player's avatar; the 3D rig rebuilds its
   appearance while preserving position, animation and identity.

Rate-limited to one change per 750 ms per socket, and no broadcast when nothing
changed. Implemented in `server/realtime.mjs` and `src/cloudflare/realtime.ts`,
with the client option `onAppearance` in `src/net/realtime.ts`.

## 6. Overhead names and the player card

- Overhead nameplates are created **hidden**. A selected character's nameplate
  becomes visible while their card is open; all others stay hidden.
- Clicking/tapping a character raycasts the remote rigs before pointer lock or
  furniture interaction. It opens `src/hud/PlayerCard.tsx`.
- The card shows display name, handle, resident/guest status, the authoritative
  avatar preview (from the public profile when visible, otherwise the presence
  avatar), optional bio, and these actions:
  - add friend (`POST /api/friends/request`),
  - direct message (same DM socket path, persisted server-side),
  - go to player (`joinFriend`, canonical resolver),
  - mute (local, removes the peer from the voice mesh),
  - individual listen volume (0–100 %, local, multiplies the distance curve),
  - report (`POST /api/reports` with the existing reason list),
  - block (`POST /api/blocks`; also mutes locally and closes the card).
- Guests show only the avatar, mute and volume, matching their account limits.
- Mute/volume choices persist on the device
  (`loftlife_social_audio_v1`) and never become account data.

No internal user id is displayed. Public profiles are fetched by handle through
the existing privacy-gated endpoint.

## 7. Proximity voice

Unchanged architecture: opt-in WebRTC mesh, signalling relayed by the gateway,
audio peer-to-peer. No paid voice service or media server is involved; the only
external dependency is the public Google STUN server already in the build. For
production NAT traversal across restrictive networks a TURN service would be the
next dependency to evaluate (cost and privacy impact would need documenting
before adding it).

This pass makes audibility match the scene model:

- Voice ranges remain whisper 4 m / talk 14 m / shout 35 m, with the local
  microphone policy (open mic, push-to-talk, toggle, voice activation, mute)
  unchanged.
- `VoiceManager.sync` refuses peers on another floor, another suite or another
  location (`isSameScene`), and the gateway refuses to relay their signalling.
- Walls/nested zones still attenuate with the shared occlusion model.
- Muted players are dropped from the mesh entirely.
- Each peer has a local 0–100 % listen volume applied on top of the distance
  gain.
- Voice activity is only shown from the actual local transmission/analyser
  state; no synthetic indicators were added.

Voice range "Off" stops advertising voice, so nearby clients drop the peer.

## 8. Friends, messages, profiles and moderation

These were already implemented and persistent; this pass wired the new player
card into them and did not duplicate them.

| Feature | API / transport | Persistence |
| --- | --- | --- |
| Friend requests / accept / decline | `POST /api/friends/request`, `POST /api/friends/accept`, `DELETE /api/friends/:userId` | `friendships` (canonical `a<b`, `requested_by`) |
| Friends list + online/world presence | `GET /api/friends`, realtime instance resolver | account + live instance |
| Join a friend | `joinFriend` socket message → canonical instance resolver | none (transient) |
| Direct messages | socket `chat` scope `dm` | `chat_messages` (`scope_id = a|b`) |
| Conversation list / unread | `GET /api/messages/conversations`, `POST /api/messages/read` | `dm_reads` |
| History | `GET /api/chat/history` | `chat_messages` |
| Blocks | `GET/POST /api/blocks`, `DELETE /api/blocks/:handle` | `blocks` (both directions enforced) |
| Reports | `POST /api/reports` | `reports` + `audit_log` |
| Profiles | `GET /api/profiles/:handle` | `profiles` with privacy check |

Duplicate requests are rejected (`conflict`), an incoming request is accepted
instead of creating a second row, and blocking removes the friendship. Message
rate limits (125 ms gap, 8 per 10 s on Node; 700 ms on the edge) and a 240/280
character cap apply. Blocked players cannot DM, hear each other's voice
signalling, or find each other in player search.

Moderation actions (report, block, suspend, admin console) remain permission
checked and audited; no client-supplied role is trusted.

## 9. Database

No migration was required. The overhaul uses the existing schema:

- `friendships`, `blocks`, `chat_messages`, `dm_reads`, `profiles`, `reports`,
  `audit_log` (Node and Neon definitions already present).
- `ll_*` equivalents in `migrations/0004_platform.sql` for the Worker.
- Guest sessions live in `ll_guest_sessions`; guest rooms remain in memory by
  design.

Local mute/volume is deliberately device-local; it is not a database record.

## 10. Testing record

Automated:

- `npm test`: **400 tests, 400 pass** (includes `presence.test.mjs`,
  `multiplayer-acceptance.test.mjs`, `worker-multiplayer.test.mjs`).
- New Node acceptance cases:
  - an outfit change is broadcast without a reconnect and carries the saved
    style/colour;
  - two players in different suites on the same floor are not signalled, and
    voice works after they enter the same suite;
  - a second session replaces the first (`4003`) and presence never counts the
    account twice.
- New production-path cases:
  - pose `floor` and `room` are present in Durable Object snapshots;
  - a live guest outfit change broadcasts `appearance`;
  - voice signalling is refused across floors and suites, and delivered when
    both players are on the same floor.
- `npm run lint` (tsc) and `npm run build` pass.

Live two-client browser check (local Node gateway, Vite, real UI):

- Desktop guest `Desktop Reede` entered Guest Room 811, floor 8.
- A second client `Android Reede` (guest identity, Android user agent) joined
  the same canonical instance (`city:main`) and posed in the same room/floor.
- The desktop HUD changed to **2 players**, rendered the second customized
  character (red tee, buzz cut) in the room, and the second client reported both
  players in its snapshots:
  `Desktop Reede@811:8:0.5,1.8`, `Android Reede@811:8:1.5,1.5:#d1372b`.
- The second client sent `{t:'appearance', topColor:'#d1372b'}`; subsequent
  snapshots carried the new colour.
- Clicking the second character opened the player card for `Android Reede`;
  the nameplate stayed hidden until selection.
- A city message from the second client appeared in the desktop's real chat UI.
- Screenshots: `artifacts/multiplayer/desktop-guest-lobby.png` (one client) and
  `artifacts/multiplayer/desktop-with-second-client.png` (two clients, second
  character visible, HUD count 2).

## 11. Not verified / limitations

These are stated as not verified, not as passing:

- **Physical Android hardware.** The Android side of the live check was an
  Android user-agent/identity WebSocket client, not a phone rendering the scene,
  and the full 3D scene in a headless Pixel 7 emulation could not complete in
  this workspace (the page became unresponsive under the software renderer).
  The mobile HUD/device detection suites still pass, but a real device run over
  a carrier network remains required.
- **Installed Windows app.** Not run here.
- **Live Cloudflare + Neon deployment.** The shipping Worker/DO code is covered
  by the in-process harness (esbuild bundle, Neon `/sql` stub, WebSocketPair
  shim), not by a production deployment. No deployment was performed in this
  pass.
- **TURN / symmetric NAT.** The mesh uses STUN only; two players behind strict
  NATs may fail to connect audio. Documented for a future dependency decision.
- **Server-side collision and lag compensation.** Positions remain
  client-authoritative within movement bounds; there is no re-simulation.
- A short post-join placement window (5 s) lets a client choose its spawn inside
  the map. Deliberate, unchanged.
- `npm test` does not exercise real microphone audio (jsdom has no media
  devices); voice policy and signalling are tested, actual audio is not.

## 12. Integration with the other LoftLife modules

- **Building Rebuild / floors:** scene identity uses `floor` and suite `room`
  from the shared hotel layout; the nine-level floor numbering is unchanged.
- **Character System / Creator Asset Library:** appearance is the saved avatar
  document validated by `sanitizeAvatar`; the card reuses `CharacterPreview`, so
  it renders exactly the same rig and clothing as the world.
- **HUD:** the player card is a normal HUD overlay (`ll-social-sheet`,
  `HudButton`, safe-area-aware) and does not mount gameplay controls; nameplates
  no longer clutter the world.
- **Interaction System:** character picking runs before the interaction
  dispatcher and returns early for a remote character, so furniture, doors and
  NPC interactions are unaffected.
- **Existing multiplayer gateway/DO:** extended in place; no second socket, no
  second room registry, no alternate instance resolver.
