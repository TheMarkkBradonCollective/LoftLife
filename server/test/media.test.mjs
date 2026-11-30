/**
 * Shared media sync: YouTube id checks, authoritative playback, permissions,
 * late-join positions, and proximity / wall-muffling volume.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MEDIA_MAX_RANGE,
  WALL_OCCLUSION_GAIN,
  acousticZoneAt,
  audibleGain,
  boundaryOcclusionGain,
  consumeMediaBudget,
  deckMix,
  deviceIdForPlacement,
  deviceMatchesSpace,
  effectiveVolume,
  livePosition,
  mediaKindForCatalog,
  occlusionForZones,
  parseYouTubeVideoId,
  proximityGain,
  publishMedia,
  resolveAccessDecision,
  runMediaCommand,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
} from '../../shared/media.mjs';

const VIDEO = 'dQw4w9WgXcQ';
const OTHER = 'jNQXAC9IVRw';

const owner = (now, recent = []) => ({
  userId: 'user_owner',
  name: 'Avery',
  now,
  recent,
});

const allowed = { access: 'private', allowed: true };
const pub = { access: 'public', allowed: true };

function play(spaceId, deviceId, now, extra = {}) {
  return runMediaCommand({
    state: extra.state ?? null,
    command: {
      action: 'play',
      spaceId,
      deviceId,
      input: extra.input ?? VIDEO,
      deck: extra.deck,
      presentation: extra.presentation,
    },
    actor: owner(now, extra.recent),
    access: extra.access ?? allowed,
  });
}

test('YouTube ids are accepted and arbitrary URLs are not', () => {
  assert.equal(parseYouTubeVideoId(VIDEO), VIDEO);
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/watch?v=${VIDEO}&t=12`), VIDEO);
  assert.equal(parseYouTubeVideoId(`https://youtu.be/${VIDEO}?si=abc`), VIDEO);
  assert.equal(parseYouTubeVideoId(`https://m.youtube.com/shorts/${VIDEO}`), VIDEO);
  assert.equal(parseYouTubeVideoId(`https://music.youtube.com/watch?v=${VIDEO}`), VIDEO);
  assert.equal(parseYouTubeVideoId(`https://www.youtube-nocookie.com/embed/${VIDEO}`), VIDEO);
  assert.equal(parseYouTubeVideoId('https://example.com/watch?v=' + VIDEO), null);
  assert.equal(parseYouTubeVideoId('javascript:alert(1)'), null);
  assert.equal(parseYouTubeVideoId('https://youtube.com/playlist?list=PL123'), null);
  assert.equal(parseYouTubeVideoId('not a video'), null);
  assert.equal(parseYouTubeVideoId(''), null);
  assert.equal(parseYouTubeVideoId(VIDEO + 'x'), null);

  const embed = youtubeEmbedUrl(VIDEO, 'https://loftlife.example');
  assert.ok(embed.startsWith(`https://www.youtube-nocookie.com/embed/${VIDEO}?`));
  assert.equal(embed.includes('example.com/watch'), false);
  assert.equal(youtubeEmbedUrl('https://evil.example/' + VIDEO), null);
  assert.equal(youtubeThumbnailUrl(VIDEO), `https://i.ytimg.com/vi/${VIDEO}/hqdefault.jpg`);
  assert.equal(youtubeThumbnailUrl('../etc/passwd'), null);
});

test('playback is server-authoritative and late joiners get the live offset', () => {
  const started = play('suite:402', 'tv:suite:402:item:screen', 1_000_000);
  assert.equal(started.ok, true);
  assert.equal(started.state.deckA.videoId, VIDEO);
  assert.equal(started.state.deckA.status, 'playing');
  assert.equal(started.state.deckA.position, 0);
  assert.equal(started.state.controller.name, 'Avery');
  assert.equal(started.state.source, 'youtube');

  const later = publishMedia(started.stored, 1_000_000 + 12_500);
  assert.equal(later.deckA.position, 12.5);
  assert.equal(livePosition(later.deckA, 5_000, 8_000), 15.5);

  const paused = runMediaCommand({
    state: started.stored,
    command: { action: 'pause', spaceId: 'suite:402', deviceId: started.state.deviceId },
    actor: owner(1_000_000 + 12_500),
    access: allowed,
  });
  assert.equal(paused.state.deckA.status, 'paused');
  assert.equal(paused.state.deckA.position, 12.5);
  const still = publishMedia(paused.stored, 1_000_000 + 40_000);
  assert.equal(still.deckA.position, 12.5);

  const sought = runMediaCommand({
    state: paused.stored,
    command: { action: 'seek', spaceId: 'suite:402', deviceId: started.state.deviceId, seconds: 40 },
    actor: owner(1_000_000 + 40_000),
    access: allowed,
  });
  assert.equal(sought.state.deckA.offsetSec, 40);
  assert.equal(sought.state.deckA.status, 'paused');

  const resumed = runMediaCommand({
    state: sought.stored,
    command: { action: 'resume', spaceId: 'suite:402', deviceId: started.state.deviceId },
    actor: owner(1_000_000 + 50_000),
    access: allowed,
  });
  assert.equal(publishMedia(resumed.stored, 1_000_000 + 53_000).deckA.position, 43);
});

test('the queue, skip and master volume stay on the device', () => {
  let state = null;
  const enqueue = (input, now) =>
    runMediaCommand({
      state,
      command: { action: 'enqueue', spaceId: 'lobby', deviceId: 'tv:lobby:feature', input },
      actor: owner(now),
      access: pub,
    });
  // First enqueue creates the device. Public cooldown starts after it.
  let result = enqueue(VIDEO, 10_000);
  assert.equal(result.ok, true);
  state = result.stored;
  result = enqueue(OTHER, 14_000);
  assert.equal(result.ok, true);
  state = result.stored;
  assert.equal(state.deckA.queue.length, 2);

  const skipped = runMediaCommand({
    state,
    command: { action: 'skip', spaceId: 'lobby', deviceId: 'tv:lobby:feature' },
    actor: owner(18_000, result.recent),
    access: pub,
  });
  assert.equal(skipped.state.deckA.videoId, VIDEO);
  assert.equal(skipped.state.deckA.status, 'playing');
  assert.equal(skipped.state.deckA.queue.length, 1);

  const volume = runMediaCommand({
    state: skipped.stored,
    command: { action: 'volume', spaceId: 'lobby', deviceId: 'tv:lobby:feature', volume: 42.2 },
    actor: owner(22_000, skipped.recent),
    access: pub,
  });
  assert.equal(volume.state.masterVolume, 42);

  const gone = runMediaCommand({
    state: volume.stored,
    command: { action: 'dequeue', spaceId: 'lobby', deviceId: 'tv:lobby:feature', index: 0 },
    actor: owner(26_000, volume.recent),
    access: pub,
  });
  assert.equal(gone.state.deckA.queue.length, 0);
});

test('a DJ deck crossfades two queues and speakers share its zone', () => {
  const space = 'venue:nightclub';
  const deviceId = 'audio:venue:nightclub';
  assert.equal(deviceIdForPlacement(space, 'speaker_stack', 'left'), deviceId);
  assert.equal(deviceIdForPlacement(space, 'dj_deck', 'booth'), deviceId);
  assert.equal(deviceIdForPlacement(space, 'media_tv', 'screen'), `tv:${space}:item:screen`);
  assert.equal(mediaKindForCatalog('tv_wall_mount'), 'tv');
  assert.equal(mediaKindForCatalog('record_console'), 'speaker');

  const loaded = play(space, deviceId, 5_000, { presentation: 'dj' });
  const other = runMediaCommand({
    state: loaded.stored,
    command: { action: 'load', spaceId: space, deviceId, input: OTHER, deck: 'b' },
    actor: owner(9_000, loaded.recent),
    access: pub,
  });
  assert.equal(other.ok, true, other.error);
  assert.equal(other.state.presentation, 'dj');
  assert.equal(other.state.deckB.videoId, OTHER);
  assert.equal(deckMix(other.stored, 'a'), 1);
  assert.equal(deckMix(other.stored, 'b'), 0);

  const faded = runMediaCommand({
    state: other.stored,
    command: { action: 'crossfade', spaceId: space, deviceId, crossfade: 0.25 },
    actor: owner(13_000, other.recent),
    access: pub,
  });
  assert.equal(faded.state.crossfade, 0.25);
  assert.equal(deckMix(faded.stored, 'a'), 0.75);
  assert.equal(deckMix(faded.stored, 'b'), 0.25);

  const tvFade = runMediaCommand({
    state: null,
    command: { action: 'crossfade', spaceId: space, deviceId: 'tv:venue:nightclub:screen', crossfade: 0.5 },
    actor: owner(20_000),
    access: pub,
  });
  assert.equal(tvFade.ok, false);
});

test('private rooms are owner-and-guest only; public spaces cooldown', () => {
  assert.deepEqual(resolveAccessDecision({ spaceClass: 'public' }), { access: 'public', allowed: true });
  assert.deepEqual(
    resolveAccessDecision({ spaceClass: 'suite', isOwner: true }),
    { access: 'private', allowed: true }
  );
  assert.deepEqual(
    resolveAccessDecision({ spaceClass: 'world', isPermitted: true }),
    { access: 'private', allowed: true }
  );
  assert.deepEqual(
    resolveAccessDecision({ spaceClass: 'suite', isGuest: true }),
    { access: 'private', allowed: false }
  );
  assert.deepEqual(
    resolveAccessDecision({ spaceClass: 'suite', isPublic: true, isGuest: true }),
    { access: 'public', allowed: true }
  );
  assert.equal(
    resolveAccessDecision({ spaceClass: 'world' }).allowed,
    false
  );

  const denied = play('suite:402', 'tv:suite:402:item:screen', 1_000, {
    access: { access: 'private', allowed: false },
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'media_forbidden');

  const first = play('lobby', 'tv:lobby:feature', 0, { access: pub });
  const rushed = play('lobby', 'tv:lobby:feature', 500, {
    access: pub,
    state: first.stored,
    recent: first.recent,
  });
  assert.equal(rushed.code, 'media_rate_limited');

  const burst = consumeMediaBudget([0, 1000, 2000, 3000, 4000, 5000, 6000, 7000], 8000, {
    cooldownMs: 3000,
    burst: 8,
    windowMs: 30_000,
  });
  assert.equal(burst.ok, false);

  assert.equal(deviceMatchesSpace('tv:lobby:feature', 'suite:402'), false);
  assert.equal(deviceMatchesSpace('audio:suite:402', 'suite:402'), true);
  assert.equal(
    runMediaCommand({
      state: null,
      command: { action: 'play', spaceId: 'suite:402', deviceId: 'tv:lobby:feature', input: VIDEO },
      actor: owner(0),
      access: allowed,
    }).ok,
    false
  );
  assert.equal(
    runMediaCommand({
      state: null,
      command: { action: 'play', spaceId: 'lobby', deviceId: 'tv:lobby:feature', input: 'https://evil.test/embed/x' },
      actor: owner(0),
      access: pub,
    }).code,
    'bad_request'
  );
});

test('volume falls off with distance, stays in the room, and muffles through a wall', () => {
  assert.equal(proximityGain(0), 1);
  assert.equal(proximityGain(2.5), 1);
  assert.equal(proximityGain(MEDIA_MAX_RANGE), 0);
  assert.equal(proximityGain(MEDIA_MAX_RANGE + 4), 0);
  const mid = proximityGain((2.5 + MEDIA_MAX_RANGE) / 2);
  assert.ok(mid > 0.4 && mid < 0.6, `expected a smooth midpoint, got ${mid}`);

  const main = acousticZoneAt('suite:402', 0, 0);
  const bath = acousticZoneAt('suite:402', 4.8, -5.2);
  const closet = acousticZoneAt('suite:402', 4.5, 5);
  const outdoors = acousticZoneAt('city', 0, 0);
  const club = acousticZoneAt('venue:nightclub', 0, 0);
  assert.equal(main.id, 'suite:402:main');
  assert.equal(bath.id, 'suite:402:bathroom');
  assert.equal(closet.parentId, 'suite:402');

  assert.equal(boundaryOcclusionGain(main, main), 1);
  assert.equal(boundaryOcclusionGain(bath, main), WALL_OCCLUSION_GAIN);
  assert.equal(boundaryOcclusionGain(main, outdoors), 0);
  assert.equal(boundaryOcclusionGain(club, main), 0);
  const occluded = occlusionForZones(bath, main, 4);
  assert.equal(occluded.gain, WALL_OCCLUSION_GAIN);
  assert.equal(occluded.lowpassHz, null);

  const clear = audibleGain({
    distance: 1,
    listenerZone: main,
    sourceZone: main,
    master: 100,
    personal: 100,
  });
  assert.equal(clear, 100);

  const throughWall = audibleGain({
    distance: 1,
    listenerZone: bath,
    sourceZone: main,
    master: 100,
    personal: 100,
  });
  assert.equal(throughWall, Math.round(100 * WALL_OCCLUSION_GAIN));
  assert.ok(throughWall > 0 && throughWall < 30);

  const personal = audibleGain({
    distance: 1,
    listenerZone: main,
    sourceZone: main,
    master: 80,
    personal: 50,
  });
  assert.equal(personal, 40);

  assert.equal(
    audibleGain({ distance: 1, listenerZone: main, sourceZone: main, muted: true, master: 100 }),
    0
  );
  assert.equal(
    audibleGain({ distance: 1, listenerZone: main, sourceZone: outdoors, master: 100 }),
    0
  );
  assert.equal(
    audibleGain({ distance: MEDIA_MAX_RANGE, listenerZone: main, sourceZone: main, master: 100 }),
    0
  );
  assert.equal(effectiveVolume({ master: 100, personal: 100, proximity: 1, occlusion: 0.5 }), 50);

  const dj = { presentation: 'dj', deckB: {}, crossfade: 0.25 };
  const faded = audibleGain({
    distance: 1,
    listenerZone: club,
    sourceZone: club,
    master: 100,
    personal: 100,
    mix: deckMix(dj, 'b'),
  });
  assert.equal(faded, 25);
});
