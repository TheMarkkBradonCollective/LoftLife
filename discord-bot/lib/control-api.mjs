/**
 * Authenticated service-to-service control API.
 *
 * Every route requires `Authorization: Bearer <CONTROL_SECRET>` compared in
 * constant time. Requests are rate limited per IP, bodies are size capped, and
 * errors return messages without stack traces or secrets.
 *
 * The existing music endpoints and city-space endpoints are preserved for the
 * LoftLife interaction Worker; temporary-room controls are extended so the
 * backend can manage a room without impersonating a Discord user.
 */
import express from 'express';
import { Readable } from 'node:stream';
import { timingSafeEqual } from 'node:crypto';
import {
  AudioPlayerStatus,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  getVoiceConnection,
  joinVoiceChannel,
} from '@discordjs/voice';
import ffmpegPath from 'ffmpeg-static';
import { cityArchive, cityMembership, cityProvision } from './cities.mjs';
import { canControlRoom, parseRoomChatTopic, sanitizeRoomRename } from './rooms.mjs';

if (ffmpegPath) process.env.FFMPEG_PATH = ffmpegPath;

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function validateAudioUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Enter a valid direct audio-stream URL.');
  }
  if (parsed.protocol !== 'https:') throw new Error('Only HTTPS audio-stream URLs are accepted.');
  if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(parsed.hostname.toLowerCase())) {
    throw new Error('That audio host is not allowed.');
  }
  return parsed.toString();
}

export function createControlApi({ client, config, logger, state, gateway }) {
  const router = express.Router();
  const players = new Map();
  const queues = new Map();
  const activeChannels = new Map();
  const hits = new Map();

  router.use((req, res, next) => {
    const header = String(req.header('authorization') ?? '');
    const expected = `Bearer ${config.controlSecret}`;
    if (!safeEqual(header, expected)) {
      logger.warn('Rejected unauthenticated control request', { path: req.path, ip: req.ip });
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const now = Date.now();
    const recent = (hits.get(req.ip) ?? []).filter((at) => now - at < 60_000);
    recent.push(now);
    hits.set(req.ip, recent);
    if (recent.length > 120) return res.status(429).json({ error: 'Too many requests' });
    next();
  });

  router.use(express.json({ limit: '16kb' }));
  router.use((error, _req, res, next) => {
    if (error?.type === 'entity.too.large' || error instanceof SyntaxError) {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
    return next(error);
  });

  async function guildFor(id = config.guildId) {
    const guild = await client.guilds.fetch(id);
    await Promise.all([guild.channels.fetch(), guild.roles.fetch()]).catch(() => null);
    return guild;
  }

  function audioPlayer(guildId) {
    if (!players.has(guildId)) {
      const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
      player.on(AudioPlayerStatus.Idle, () => {
        void playNext(guildId).catch((error) => logger.warn('Queued audio error', { error: error.message }));
      });
      player.on('error', (error) => logger.warn('Audio player error', { error: error.message }));
      players.set(guildId, player);
    }
    return players.get(guildId);
  }

  async function playNext(guildId) {
    const queue = queues.get(guildId) ?? [];
    const next = queue.shift();
    queues.set(guildId, queue);
    if (!next) return;
    try {
      const response = await fetch(next.url, { redirect: 'follow' });
      const type = response.headers.get('content-type') ?? '';
      if (!response.ok || !response.body || (!type.startsWith('audio/') && !type.includes('ogg'))) {
        throw new Error('The next URL did not return a playable audio stream.');
      }
      audioPlayer(guildId).play(
        createAudioResource(Readable.fromWeb(response.body), { inputType: StreamType.Arbitrary })
      );
    } catch (error) {
      logger.warn('Unable to play queued track', { error: error.message });
      await playNext(guildId);
    }
  }

  /* -------------------------------- music -------------------------------- */

  router.post('/music/:action', async (req, res) => {
    const action = req.params.action;
    const body = req.body ?? {};
    const guildId = body.guildId || config.guildId;
    try {
      const guild = await guildFor(guildId);
      const player = audioPlayer(guildId);
      if (action === 'play') {
        if (!body.userId || !body.url) {
          return res.status(400).json({ error: 'userId and a direct audio-stream URL are required' });
        }
        const url = validateAudioUrl(body.url);
        const member = await guild.members.fetch(body.userId);
        const channel = member.voice.channel;
        if (!channel?.isVoiceBased()) {
          return res.status(400).json({ error: 'Join a voice channel first.' });
        }

        const response = await fetch(url, { redirect: 'follow' });
        const type = response.headers.get('content-type') ?? '';
        if (!response.ok || !response.body || (!type.startsWith('audio/') && !type.includes('ogg'))) {
          await response.body?.cancel();
          return res
            .status(415)
            .json({ error: 'That link is not a direct playable audio stream. Use an HTTPS URL that returns audio.' });
        }

        const currentConnection = getVoiceConnection(guildId);
        if (currentConnection && activeChannels.get(guildId) !== channel.id) {
          player.stop(true);
          queues.set(guildId, []);
          currentConnection.destroy();
        }
        const connection = joinVoiceChannel({
          channelId: channel.id,
          guildId,
          adapterCreator: guild.voiceAdapterCreator,
          selfDeaf: true,
        });
        await entersState(connection, VoiceConnectionStatus.Ready, 15000);
        connection.subscribe(player);
        activeChannels.set(guildId, channel.id);

        if (player.state.status !== AudioPlayerStatus.Idle) {
          await response.body.cancel();
          const queue = queues.get(guildId) ?? [];
          queue.push({ url });
          queues.set(guildId, queue);
          return res.json({ ok: true, queued: queue.length, channel: channel.name });
        }
        player.play(createAudioResource(Readable.fromWeb(response.body), { inputType: StreamType.Arbitrary }));
        return res.json({ ok: true, playing: true, channel: channel.name });
      }
      if (action === 'pause') return res.json({ ok: player.pause() });
      if (action === 'resume') return res.json({ ok: player.unpause() });
      if (action === 'skip') {
        player.stop(true);
        return res.json({ ok: true });
      }
      if (action === 'stop') {
        player.stop(true);
        queues.set(guildId, []);
        getVoiceConnection(guildId)?.destroy();
        activeChannels.delete(guildId);
        return res.json({ ok: true });
      }
      return res.status(404).json({ error: 'Unknown music action' });
    } catch (error) {
      logger.warn('Music control failed', { action, error: error.message });
      // Rejected URLs are caller mistakes, not server faults.
      const status = /HTTPS|not allowed|valid direct audio|required/i.test(error.message) ? 400 : 500;
      return res.status(status).json({ error: error.message });
    }
  });

  /* ---------------------------- temporary rooms --------------------------- */

  async function roomForRequest(body) {
    const guild = await guildFor(body.guildId || config.guildId);
    const channel = await guild.channels.fetch(body.channelId).catch(() => null);
    if (!channel) throw Object.assign(new Error('Channel not found'), { status: 404 });
    let voiceId = null;
    if (channel.isVoiceBased()) voiceId = channel.id;
    else {
      const parsed = parseRoomChatTopic(channel.topic);
      voiceId = parsed?.voiceId ?? null;
    }
    if (!voiceId) throw Object.assign(new Error('This channel is not a temporary LoftLife room'), { status: 404 });
    const room = state.rooms.get(voiceId);
    if (!room) throw Object.assign(new Error('LoftLife temporary room not found'), { status: 404 });
    const voice = await guild.channels.fetch(voiceId).catch(() => null);
    if (!voice) throw Object.assign(new Error('LoftLife temporary room not found'), { status: 404 });
    return { guild, room, voice };
  }

  function assertRoomPermission(room, userId) {
    const check = canControlRoom({ room, userId, tier: null });
    if (!check.allowed) throw Object.assign(new Error(check.reason), { status: 403 });
  }

  router.post('/voice/rename', async (req, res) => {
    try {
      const { room, voice } = await roomForRequest(req.body ?? {});
      assertRoomPermission(room, req.body?.ownerUserId);
      const name = sanitizeRoomRename(req.body?.name);
      if (!name) return res.status(400).json({ error: 'Use 2–90 safe characters.' });
      await voice.setName(name.slice(0, 95));
      return res.json({ ok: true, name: voice.name });
    } catch (error) {
      return res.status(error.status ?? 500).json({ error: error.message });
    }
  });

  router.post('/voice/limit', async (req, res) => {
    try {
      const { room, voice } = await roomForRequest(req.body ?? {});
      assertRoomPermission(room, req.body?.ownerUserId);
      const limit = Math.max(0, Math.min(99, Number(req.body?.limit ?? 0)));
      await voice.setUserLimit(limit);
      return res.json({ ok: true, userLimit: voice.userLimit });
    } catch (error) {
      return res.status(error.status ?? 500).json({ error: error.message });
    }
  });

  router.post('/voice/:action', async (req, res) => {
    const action = String(req.params.action ?? '');
    if (!['lock', 'unlock', 'delete'].includes(action)) {
      return res.status(404).json({ error: 'Unknown room action' });
    }
    try {
      const { guild, room, voice } = await roomForRequest(req.body ?? {});
      assertRoomPermission(room, req.body?.ownerUserId);
      if (action === 'delete') {
        await gateway.deleteRoom(voice.id, 'Deleted through the LoftLife control API');
        return res.json({ ok: true, deleted: true });
      }
      const open = action === 'unlock';
      await voice.permissionOverwrites.edit(
        guild.roles.everyone,
        open ? { ViewChannel: true, Connect: true } : { ViewChannel: false, Connect: false }
      );
      return res.json({ ok: true, locked: !open });
    } catch (error) {
      return res.status(error.status ?? 500).json({ error: error.message });
    }
  });

  /* -------------------------------- cities ------------------------------- */

  router.post('/cities/provision', async (req, res) => {
    try {
      const guild = await guildFor();
      const result = await cityProvision(guild, req.body ?? {});
      await gateway.postLog({
        title: 'City space provisioned',
        description: `Private Discord space ready for city ${result.cityId}.`,
      });
      return res.status(201).json(result);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });

  router.post('/cities/membership', async (req, res) => {
    try {
      return res.json(await cityMembership(await guildFor(), req.body ?? {}));
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });

  router.post('/cities/archive', async (req, res) => {
    try {
      const guild = await guildFor();
      const result = await cityArchive(guild, req.body ?? {});
      await gateway.postLog({
        title: 'City space archived',
        description: `Discord space archived for city ${result.cityId}.`,
      });
      return res.json(result);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  });

  router.use((_req, res) => res.status(404).json({ error: 'Not found' }));

  return router;
}
