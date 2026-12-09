/**
 * Shared media devices: televisions, speakers and DJ decks.
 *
 * The server is authoritative for what is playing. Clients only render the
 * official YouTube IFrame player for a validated video id — never an arbitrary
 * URL — and scale that player's volume with distance, room boundaries and the
 * listener's own slider. Both the Node gateway and the Cloudflare Durable
 * Object call these functions so the rules cannot drift.
 *
 * Audio sources are a closed set (`youtube` today) so a licensed provider can
 * be added later without changing the sync, permission or volume model.
 */

import { getAudioOcclusion } from './interior-zones.mjs';
import { l2AudioZoneAt } from './meridian-l2.mjs';

export const MEDIA_SOURCES = Object.freeze(['youtube']);

export const TV_CATALOG_IDS = Object.freeze([
  'world_tv_flat',
  'flat_screen_tv',
  'wall_mounted_tv',
]);

export const SPEAKER_CATALOG_IDS = Object.freeze([
  'world_speaker_small',
  'world_speaker_floor',
  'world_tv_console_black',
]);

export const DJ_CATALOG_IDS = Object.freeze(['world_dj_booth', 'dj_deck']);

/** Heard clearly up to this distance, then a smooth falloff. */
export const MEDIA_ROLLOFF_START = 2.5;
/** Nothing past this, even in the same room. */
export const MEDIA_MAX_RANGE = 18;
/**
 * Same parent space, different sub-room (suite vs its bathroom). Faint, as if
 * the wall is in the way. YouTube iframe audio cannot be low-passed, so this
 * extra attenuation is the muffling.
 */
export const WALL_OCCLUSION_GAIN = 0.18;

export const QUEUE_LIMIT = 12;
export const MAX_OFFSET_SEC = 12 * 60 * 60;

export const PUBLIC_MEDIA_COOLDOWN_MS = 3000;
export const PUBLIC_MEDIA_BURST = 8;
export const PUBLIC_MEDIA_BURST_WINDOW_MS = 30_000;
export const PRIVATE_MEDIA_BURST = 20;
export const PRIVATE_MEDIA_BURST_WINDOW_MS = 10_000;

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const SPACE_RE =
  /^(suite:[A-Za-z0-9-]{1,16}|world:[A-Za-z0-9_-]{1,64}|venue:[a-z0-9_]{1,32}|lobby|airport|hallway|clothing_store)$/;
const DEVICE_RE = /^(tv|audio):[A-Za-z0-9:._-]{1,140}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
]);

const ACTIONS = new Set([
  'sync',
  'play',
  'pause',
  'resume',
  'seek',
  'stop',
  'enqueue',
  'dequeue',
  'skip',
  'volume',
  'crossfade',
  'load',
]);

export function mediaKindForCatalog(catalogId) {
  if (TV_CATALOG_IDS.includes(catalogId)) return 'tv';
  if (DJ_CATALOG_IDS.includes(catalogId)) return 'dj';
  if (SPEAKER_CATALOG_IDS.includes(catalogId)) return 'speaker';
  return null;
}

export function mediaPromptForKind(kind) {
  if (kind === 'tv') return 'Watch TV';
  if (kind === 'dj') return 'DJ';
  if (kind === 'speaker') return 'Play music';
  return null;
}

/** Stable device id. Every speaker and deck in a space shares one audio zone. */
export function deviceIdForPlacement(spaceId, catalogId, uid) {
  const kind = mediaKindForCatalog(catalogId);
  if (!kind || !isSpaceId(spaceId) || !isItemUid(uid)) return null;
  if (kind === 'tv') return `tv:${spaceId}:item:${uid}`;
  return `audio:${spaceId}`;
}

export function isYouTubeVideoId(value) {
  return typeof value === 'string' && VIDEO_ID_RE.test(value);
}

/**
 * Accept a raw 11-character id or a YouTube watch/share/shorts/embed URL.
 * Anything else — other hosts, playlists with no video, javascript URLs — is
 * rejected so an iframe can never be pointed at an arbitrary address.
 */
export function parseYouTubeVideoId(input) {
  if (typeof input !== 'string') return null;
  const raw = input.trim();
  if (!raw || raw.length > 200) return null;
  if (VIDEO_ID_RE.test(raw)) return raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (!YOUTUBE_HOSTS.has(host)) return null;
  let id = null;
  if (host === 'youtu.be') {
    id = url.pathname.split('/').filter(Boolean)[0] ?? null;
  } else {
    id = url.searchParams.get('v');
    const parts = url.pathname.split('/').filter(Boolean);
    if (!id && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) id = parts[1] ?? null;
  }
  if (!isYouTubeVideoId(id)) return null;
  return id;
}

/** Official embed built only from a validated id. */
export function youtubeEmbedUrl(videoId, origin) {
  if (!isYouTubeVideoId(videoId)) return null;
  const params = new URLSearchParams({
    enablejsapi: '1',
    autoplay: '1',
    mute: '1',
    controls: '0',
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
  });
  if (typeof origin === 'string' && /^https?:\/\/[a-z0-9.:_-]+$/i.test(origin) && origin.length < 120) {
    params.set('origin', origin);
  }
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

/** Official thumbnail CDN. This is not the video and is not re-hosted. */
export function youtubeThumbnailUrl(videoId) {
  if (!isYouTubeVideoId(videoId)) return null;
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function isSpaceId(value) {
  return typeof value === 'string' && SPACE_RE.test(value);
}

export function classifySpace(spaceId) {
  if (!isSpaceId(spaceId)) return null;
  if (spaceId.startsWith('suite:')) return 'suite';
  if (spaceId.startsWith('world:')) return 'world';
  return 'public';
}

export function spaceKey(spaceId) {
  if (!isSpaceId(spaceId)) return null;
  const index = spaceId.indexOf(':');
  return index === -1 ? spaceId : spaceId.slice(index + 1);
}

export function deviceMatchesSpace(deviceId, spaceId) {
  if (!isSpaceId(spaceId) || typeof deviceId !== 'string' || !DEVICE_RE.test(deviceId)) return false;
  if (deviceId.startsWith('audio:')) return deviceId === `audio:${spaceId}`;
  return deviceId.startsWith(`tv:${spaceId}:`) && deviceId.length > `tv:${spaceId}:`.length;
}

/** A world instance only carries that world. The city carries everything else. */
export function mediaSpaceOnInstance(instanceKind, instanceWorldId, spaceId) {
  if (!isSpaceId(spaceId)) return false;
  if (instanceKind === 'world') return spaceId === `world:${instanceWorldId ?? ''}`;
  return !spaceId.startsWith('world:');
}

export function isItemUid(uid) {
  return typeof uid === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(uid);
}

/**
 * Zone path for a media source. Ids match shared/interior-zones.mjs so
 * getAudioOcclusion can count the walls. A player world uses the same suite
 * shell, so it shares the hotel suite path while that room is on screen.
 */
export function acousticZoneAt(spaceId, x, z) {
  if (!isSpaceId(spaceId) || spaceId === 'outdoors') return { id: 'city', parentId: null };
  if (spaceId.startsWith('suite:') || spaceId.startsWith('world:')) {
    const base = 'city/hotel/suite';
    let sub = '';
    if (Number.isFinite(x) && Number.isFinite(z)) {
      if (x >= 3.25 && x <= 6.85 && z <= -3.15 && z >= -6.72) sub = '/bath';
      else if (x > 3.15 && z > 3.15) sub = '/closet';
    }
    return { id: `${base}${sub}`, parentId: base };
  }
  if (spaceId.startsWith('venue:')) {
    const id = `city/venue/${spaceId.slice('venue:'.length)}`;
    return { id, parentId: id };
  }
  // Floor 2 is one building level with eight sound zones; the destination
  // under the listener decides which set they hear.
  if (spaceId === 'casino' || spaceId === 'entertainment-wing') {
    return l2AudioZoneAt(x, z);
  }
  const mapped = {
    lobby: 'city/hotel/lobby',
    airport: 'city/airport',
    hallway: 'city/hotel/hall',
    clothing_store: 'city/store',
  }[spaceId];
  if (mapped) return { id: mapped, parentId: mapped };
  return { id: 'city', parentId: null };
}

function clamp01(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(1, number));
}

function clampVolume(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.round(Math.max(0, Math.min(100, number)));
}

/** Smooth falloff to silence at MEDIA_MAX_RANGE. */
export function proximityGain(distance, options = {}) {
  const maxRange = options.maxRange ?? MEDIA_MAX_RANGE;
  const rolloffStart = options.rolloffStart ?? MEDIA_ROLLOFF_START;
  if (!Number.isFinite(distance) || distance < 0) return 0;
  if (distance <= rolloffStart) return 1;
  if (distance >= maxRange) return 0;
  const span = Math.max(0.001, maxRange - rolloffStart);
  const t = (distance - rolloffStart) / span;
  const smooth = t * t * (3 - 2 * t);
  return 1 - smooth;
}

function zonePath(zone) {
  if (!zone) return '';
  if (typeof zone === 'string') return zone;
  return typeof zone.id === 'string' ? zone.id : '';
}

/** The room a sub-zone belongs to. Bath and closet stay inside their parent. */
function roomKey(zone) {
  const parts = zonePath(zone).split('/').filter(Boolean);
  while (parts.length && (parts.at(-1) === 'bath' || parts.at(-1) === 'closet')) parts.pop();
  return parts.join('/');
}

/** Same zone is full. A sub-room boundary is muffled. A different place is silent. */
export function boundaryOcclusionGain(listenerZone, sourceZone) {
  return occlusionForZones(listenerZone, sourceZone, 0).gain;
}

/**
 * Wall muffling from getAudioOcclusion. Distance is handled by proximityGain,
 * so the helper is asked for walls only. Iframe audio cannot be low-passed;
 * a closed filter becomes a little more volume reduction and lowpassHz stays null.
 *
 * @param {{id?: string, parentId?: string|null}|string|null|undefined} listenerZone
 * @param {{id?: string, parentId?: string|null}|string|null|undefined} sourceZone
 * @param {number} [distance]
 * @returns {{gain: number, lowpassHz: null}}
 */
export function occlusionForZones(listenerZone, sourceZone, distance = 0) {
  void distance;
  const listener = zonePath(listenerZone);
  const source = zonePath(sourceZone);
  if (!listener || !source || roomKey(listener) !== roomKey(source)) {
    return { gain: 0, lowpassHz: null };
  }
  const heard = getAudioOcclusion(listener, source, 0);
  const muffled = heard.lowpassHz >= 12000 ? 1 : Math.max(0.45, heard.lowpassHz / 5200);
  return { gain: Math.max(0, Math.min(1, heard.gain * muffled)), lowpassHz: null };
}

/** Master (synced) × personal (local) × proximity × occlusion, as a 0–100 player volume. */
export function effectiveVolume({
  master = 100,
  personal = 100,
  muted = false,
  proximity = 1,
  occlusion = 1,
} = {}) {
  if (muted) return 0;
  const masterGain = clamp01((clampVolume(master) ?? 0) / 100);
  const personalGain = clamp01((clampVolume(personal) ?? 0) / 100);
  return Math.round(masterGain * personalGain * clamp01(proximity) * clamp01(occlusion) * 100);
}

/** DJ crossfade: 0 is deck A, 1 is deck B. A single-deck device ignores it. */
export function deckMix(state, deck) {
  if (!state || state.presentation !== 'dj' || !state.deckB) return deck === 'a' ? 1 : 0;
  const crossfade = clamp01(state.crossfade);
  return deck === 'a' ? 1 - crossfade : crossfade;
}

/**
 * @param {{distance?: number, listenerZone?: {id?: string, parentId?: string|null}|string|null, sourceZone?: {id?: string, parentId?: string|null}|string|null, master?: number, personal?: number, muted?: boolean, mix?: number}} [input]
 * @returns {number}
 */
export function audibleGain({
  distance,
  listenerZone,
  sourceZone,
  master = 100,
  personal = 100,
  muted = false,
  mix = 1,
} = {}) {
  const proximity = proximityGain(distance);
  const occlusion = occlusionForZones(listenerZone, sourceZone, distance).gain;
  return Math.round(effectiveVolume({ master, personal, muted, proximity, occlusion }) * clamp01(mix));
}

export function emptyDeck() {
  return { videoId: null, status: 'stopped', epochMs: 0, offsetSec: 0, queue: [] };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deckPosition(deck, nowMs) {
  if (!deck?.videoId || deck.status === 'stopped') return 0;
  const offset = Math.max(0, Number(deck.offsetSec) || 0);
  if (deck.status !== 'playing') return offset;
  const elapsed = Math.max(0, Number(nowMs) - Number(deck.epochMs || nowMs)) / 1000;
  return offset + elapsed;
}

export function livePosition(deck, receivedAt, nowMs = Date.now()) {
  if (!deck) return 0;
  const base = Number.isFinite(deck.position) ? deck.position : deckPosition(deck, receivedAt || nowMs);
  if (deck.status !== 'playing' || !Number.isFinite(receivedAt)) return base;
  return base + Math.max(0, nowMs - receivedAt) / 1000;
}

function presentDeck(deck, nowMs) {
  if (!deck) return null;
  return {
    videoId: deck.videoId,
    status: deck.status,
    epochMs: deck.epochMs,
    offsetSec: deck.offsetSec,
    position: Math.round(deckPosition(deck, nowMs) * 100) / 100,
    queue: deck.queue.map((item) => ({
      videoId: item.videoId,
      addedBy: item.addedBy,
      addedByName: item.addedByName,
    })),
  };
}

export function publishMedia(state, nowMs) {
  if (!state) return null;
  return {
    deviceId: state.deviceId,
    spaceId: state.spaceId,
    kind: state.kind,
    presentation: state.presentation,
    source: 'youtube',
    masterVolume: state.masterVolume,
    crossfade: state.crossfade,
    controller: state.controller,
    updatedAt: state.updatedAt,
    serverNow: nowMs,
    deckA: presentDeck(state.deckA, nowMs),
    deckB: presentDeck(state.deckB, nowMs),
  };
}

function createDevice(deviceId, spaceId, nowMs, presentation) {
  const dj = presentation === 'dj';
  return {
    deviceId,
    spaceId,
    kind: deviceId.startsWith('tv:') ? 'tv' : 'audio',
    presentation: deviceId.startsWith('tv:') ? 'video' : dj ? 'dj' : 'audio',
    source: 'youtube',
    masterVolume: 80,
    crossfade: 0,
    controller: null,
    updatedAt: nowMs,
    deckA: emptyDeck(),
    deckB: dj ? emptyDeck() : null,
  };
}

function touch(state, actor, nowMs) {
  state.controller = {
    userId: String(actor.userId || '').slice(0, 64),
    name: String(actor.name || 'Player').slice(0, 32),
  };
  state.updatedAt = nowMs;
  return state;
}

function readDeck(state, which) {
  if (which === 'b') {
    state.deckB = state.deckB ?? emptyDeck();
    state.presentation = state.kind === 'tv' ? 'video' : 'dj';
    return state.deckB;
  }
  return state.deckA;
}

function queueItem(videoId, actor) {
  return {
    videoId,
    addedBy: String(actor.userId || '').slice(0, 64),
    addedByName: String(actor.name || 'Player').slice(0, 32),
  };
}

/**
 * Public spaces: anyone, with a short cooldown.
 * Private rooms and lofts: the owner and permitted guests, with only a flood cap.
 * `isPublic` promotes a suite or world to the public cooldown rules.
 *
 * @param {{spaceClass?: string, isPublic?: boolean, isOwner?: boolean, isPermitted?: boolean, isGuest?: boolean}} [input]
 * @returns {{access: 'public'|'private', allowed: boolean}}
 */
export function resolveAccessDecision({
  spaceClass,
  isPublic = false,
  isOwner = false,
  isPermitted = false,
  isGuest = false,
} = {}) {
  if (spaceClass === 'public' || isPublic) return { access: 'public', allowed: true };
  if (isGuest) return { access: 'private', allowed: false };
  if (isOwner || isPermitted) return { access: 'private', allowed: true };
  return { access: 'private', allowed: false };
}

export function consumeMediaBudget(recent, nowMs, { cooldownMs, burst, windowMs }) {
  const kept = (Array.isArray(recent) ? recent : []).filter(
    (stamp) => Number.isFinite(stamp) && nowMs - stamp < windowMs
  );
  if (kept.length >= burst) {
    return { ok: false, recent: kept, retryMs: Math.max(0, windowMs - (nowMs - kept[0])) };
  }
  const last = kept.length ? kept[kept.length - 1] : null;
  if (last != null && cooldownMs > 0 && nowMs - last < cooldownMs) {
    return { ok: false, recent: kept, retryMs: cooldownMs - (nowMs - last) };
  }
  kept.push(nowMs);
  return { ok: true, recent: kept };
}

function budgetFor(access) {
  if (access === 'public') {
    return {
      cooldownMs: PUBLIC_MEDIA_COOLDOWN_MS,
      burst: PUBLIC_MEDIA_BURST,
      windowMs: PUBLIC_MEDIA_BURST_WINDOW_MS,
    };
  }
  return {
    cooldownMs: 0,
    burst: PRIVATE_MEDIA_BURST,
    windowMs: PRIVATE_MEDIA_BURST_WINDOW_MS,
  };
}

function fail(code, message, recent) {
  return { ok: false, code, error: message, recent: recent ?? null };
}

function parseCommand(message) {
  if (!message || typeof message !== 'object') return fail('bad_request', 'Malformed media command');
  const action = String(message.action || '');
  if (!ACTIONS.has(action)) return fail('bad_request', 'Unknown media action');
  const spaceId = typeof message.spaceId === 'string' ? message.spaceId : '';
  if (!isSpaceId(spaceId)) return fail('bad_request', 'Unknown room');
  const source = message.source == null ? 'youtube' : String(message.source);
  if (!MEDIA_SOURCES.includes(source)) return fail('bad_request', 'That media source is not available');
  if (action === 'sync') return { ok: true, command: { action, spaceId, source } };
  const deviceId = typeof message.deviceId === 'string' ? message.deviceId : '';
  if (!deviceMatchesSpace(deviceId, spaceId)) {
    return fail('bad_request', 'That screen is not in this room');
  }
  const deck = message.deck === 'b' ? 'b' : 'a';
  return {
    ok: true,
    command: {
      action,
      spaceId,
      deviceId,
      source,
      deck,
      input: typeof message.input === 'string' ? message.input : '',
      seconds: Number(message.seconds),
      index: Number(message.index),
      volume: Number(message.volume),
      crossfade: Number(message.crossfade),
      presentation: message.presentation === 'dj' ? 'dj' : null,
    },
  };
}

/**
 * Validate, authorize and apply one command.
 * `access` is { access: 'public'|'private', allowed: boolean } from the server.
 * Sync is not a mutation and does not spend the cooldown.
 *
 * @param {{state?: object|null, command?: object, actor?: {userId?: string, name?: string, now?: number, recent?: number[]}, access?: {access?: string, allowed?: boolean}}} input
 * @returns {{ok: false, code: string, error: string, recent: number[]|null}|{ok: true, sync: true, spaceId: string, recent: number[]}|{ok: true, state: any, stored: any, recent: number[]}}
 */
export function runMediaCommand({ state, command, actor, access }) {
  const parsed = parseCommand(command);
  if (!parsed.ok) return parsed;
  const cmd = parsed.command;
  const recent = Array.isArray(actor?.recent) ? actor.recent : [];
  if (!access || (access.access !== 'public' && access.access !== 'private')) {
    return fail('forbidden', 'Only the owner and permitted guests can control this.', recent);
  }
  if (cmd.action === 'sync') return { ok: true, sync: true, spaceId: cmd.spaceId, recent };

  if (!access.allowed) {
    return fail('media_forbidden', 'Only the owner and permitted guests can control this.', recent);
  }

  const budget = consumeMediaBudget(recent, actor.now, budgetFor(access.access));
  if (!budget.ok) {
    return fail('media_rate_limited', 'Give the screen a moment before changing it again.', budget.recent);
  }

  const presentation = cmd.presentation === 'dj' || cmd.deck === 'b' || cmd.action === 'crossfade' ? 'dj' : null;
  let next = state && state.deviceId === cmd.deviceId ? clone(state) : null;
  if (next && next.spaceId !== cmd.spaceId) {
    return fail('bad_request', 'That screen is not in this room', budget.recent);
  }
  if (!next) next = createDevice(cmd.deviceId, cmd.spaceId, actor.now, presentation);
  if (presentation === 'dj' && next.kind === 'audio') {
    next.deckB = next.deckB ?? emptyDeck();
    next.presentation = 'dj';
  }

  const nowMs = actor.now;
  const requireId = () => {
    const videoId = parseYouTubeVideoId(cmd.input);
    if (!videoId) return null;
    return videoId;
  };

  switch (cmd.action) {
    case 'play':
    case 'load': {
      const videoId = requireId();
      if (!videoId) return fail('bad_request', 'Paste a YouTube video link or an 11-character video id.', budget.recent);
      const deck = readDeck(next, cmd.deck);
      deck.videoId = videoId;
      deck.offsetSec = 0;
      deck.epochMs = nowMs;
      deck.status = cmd.action === 'play' ? 'playing' : 'paused';
      break;
    }
    case 'pause': {
      const deck = readDeck(next, cmd.deck);
      if (deck.status === 'playing') {
        deck.offsetSec = deckPosition(deck, nowMs);
        deck.epochMs = nowMs;
        deck.status = 'paused';
      }
      break;
    }
    case 'resume': {
      const deck = readDeck(next, cmd.deck);
      if (deck.videoId && deck.status !== 'playing') {
        deck.epochMs = nowMs;
        deck.status = 'playing';
      }
      break;
    }
    case 'seek': {
      if (!Number.isFinite(cmd.seconds) || cmd.seconds < 0 || cmd.seconds > MAX_OFFSET_SEC) {
        return fail('bad_request', 'That position is out of range.', budget.recent);
      }
      const deck = readDeck(next, cmd.deck);
      if (!deck.videoId) return fail('bad_request', 'Nothing is playing on that deck.', budget.recent);
      deck.offsetSec = cmd.seconds;
      deck.epochMs = nowMs;
      break;
    }
    case 'stop': {
      const deck = readDeck(next, cmd.deck);
      deck.videoId = null;
      deck.status = 'stopped';
      deck.offsetSec = 0;
      deck.epochMs = nowMs;
      break;
    }
    case 'enqueue': {
      const videoId = requireId();
      if (!videoId) return fail('bad_request', 'Paste a YouTube video link or an 11-character video id.', budget.recent);
      const deck = readDeck(next, cmd.deck);
      if (deck.queue.length >= QUEUE_LIMIT) {
        return fail('bad_request', 'The queue is full.', budget.recent);
      }
      deck.queue.push(queueItem(videoId, actor));
      break;
    }
    case 'dequeue': {
      const deck = readDeck(next, cmd.deck);
      const index = cmd.index;
      if (!Number.isInteger(index) || index < 0 || index >= deck.queue.length) {
        return fail('bad_request', 'That queue item is gone.', budget.recent);
      }
      deck.queue.splice(index, 1);
      break;
    }
    case 'skip': {
      const deck = readDeck(next, cmd.deck);
      const nextItem = deck.queue.shift();
      if (!nextItem) return fail('bad_request', 'The queue is empty.', budget.recent);
      deck.videoId = nextItem.videoId;
      deck.offsetSec = 0;
      deck.epochMs = nowMs;
      deck.status = 'playing';
      break;
    }
    case 'volume': {
      const volume = clampVolume(cmd.volume);
      if (volume == null) return fail('bad_request', 'Volume needs to be between 0 and 100.', budget.recent);
      next.masterVolume = volume;
      break;
    }
    case 'crossfade': {
      if (!Number.isFinite(cmd.crossfade)) {
        return fail('bad_request', 'Crossfade needs to be between 0 and 1.', budget.recent);
      }
      if (next.kind !== 'audio') return fail('bad_request', 'Only a DJ deck can crossfade.', budget.recent);
      next.deckB = next.deckB ?? emptyDeck();
      next.presentation = 'dj';
      next.crossfade = clamp01(cmd.crossfade);
      break;
    }
    default:
      return fail('bad_request', 'Unknown media action', budget.recent);
  }

  touch(next, actor, nowMs);
  return { ok: true, state: publishMedia(next, nowMs), stored: next, recent: budget.recent };
}
