/**
 * Dev-server guest sessions.
 *
 * Mirrors the Worker's `/api/guest/session` contract: a 12-hour opaque token
 * that can only enter TheCity. Kept separate from auth.mjs so registered
 * account sessions and token handling stay untouched.
 */
import crypto from 'node:crypto';
import { db, newId, now, tx } from './db.mjs';
import { badRequest, unauthorized, tooMany } from './errors.mjs';
import { MAX_GUEST_ROOMS, firstFreeGuestRoom, floorForRoom } from '../shared/hotel-layout.mjs';

const GUEST_TTL_MS = 12 * 60 * 60 * 1000;
const DISPLAY_NAME_MAX = 32;

db.exec(`
CREATE TABLE IF NOT EXISTS guest_sessions (
  token_hash   TEXT PRIMARY KEY,
  guest_id     TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,
  guest_room_number TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS guest_sessions_expiry ON guest_sessions(expires_at);
`);
try { db.exec('ALTER TABLE guest_sessions ADD COLUMN guest_room_number TEXT'); } catch { /* Existing database already migrated. */ }
try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS guest_sessions_room ON guest_sessions(guest_room_number) WHERE guest_room_number IS NOT NULL'); } catch { /* Index already exists. */ }

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

function cleanDisplayName(value) {
  const raw = typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
    : '';
  if (raw.length < 2 || raw.length > DISPLAY_NAME_MAX) {
    throw badRequest(`Choose a display name between 2 and ${DISPLAY_NAME_MAX} characters.`);
  }
  return raw;
}

export function createGuestSession(displayName) {
  const name = cleanDisplayName(displayName);
  const token = crypto.randomBytes(32).toString('base64url');
  const guestId = newId('gst');
  const createdAt = now();
  const expiresAt = createdAt + GUEST_TTL_MS;

  // Borrow any unowned suite, spread across the residential floors. Resident
  // suites and active guest rooms are both excluded, so a guest can never be
  // placed in a room an account owns, and no whole floor is set aside. Expired
  // sessions release their suite.
  const create = () => tx(() => {
    db.prepare('DELETE FROM guest_sessions WHERE expires_at <= ?').run(createdAt);
    const live = db
      .prepare('SELECT COUNT(*) AS n FROM guest_sessions WHERE expires_at > ?')
      .get(createdAt).n;
    if (live >= MAX_GUEST_ROOMS) {
      throw tooMany(
        `All ${MAX_GUEST_ROOMS} guest stays are currently occupied. Please try again later or create an account.`
      );
    }
    const used = new Set([
      ...db.prepare('SELECT number FROM suites').all().map((row) => row.number),
      ...db.prepare('SELECT guest_room_number FROM guest_sessions WHERE guest_room_number IS NOT NULL')
        .all().map((row) => row.guest_room_number),
    ]);
    const guestRoomNumber = firstFreeGuestRoom(used)?.number;
    if (!guestRoomNumber) {
      throw tooMany(
        `All ${MAX_GUEST_ROOMS} guest stays are currently occupied. Please try again later or create an account.`
      );
    }
    db.prepare(
      'INSERT INTO guest_sessions (token_hash, guest_id, display_name, created_at, expires_at, guest_room_number) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(hashToken(token), guestId, name, createdAt, expiresAt, guestRoomNumber);
    return guestRoomNumber;
  });
  const guestRoomNumber = create();

  return {
    guest: {
      id: guestId,
      displayName: name,
      roomNumber: guestRoomNumber,
      floor: floorForRoom(guestRoomNumber),
    },
    token,
    expiresAt,
  };
}

export function guestForToken(token) {
  if (!token) return null;
  const row = db
    .prepare(
      'SELECT guest_id, display_name, expires_at, guest_room_number FROM guest_sessions WHERE token_hash = ?'
    )
    .get(hashToken(token));
  if (!row) return null;
  if (row.expires_at <= now()) {
    revokeGuestSession(token);
    return null;
  }
  return {
    id: row.guest_id,
    displayName: row.display_name,
    roomNumber: row.guest_room_number,
    floor: floorForRoom(row.guest_room_number),
    isGuest: true,
  };
}

/**
 * Rooms currently borrowed by live guest sessions. Account registration must
 * skip these, or a new resident could be handed a room a guest is standing in.
 * @returns {string[]}
 */
export function occupiedGuestRoomNumbers() {
  return db
    .prepare('SELECT guest_room_number FROM guest_sessions WHERE expires_at > ? AND guest_room_number IS NOT NULL')
    .all(now())
    .map((row) => row.guest_room_number);
}

export function revokeGuestSession(token) {
  const result = db.prepare('DELETE FROM guest_sessions WHERE token_hash = ?').run(hashToken(token));
  if (result.changes === 0) throw unauthorized('Guest session is invalid or expired.');
}
