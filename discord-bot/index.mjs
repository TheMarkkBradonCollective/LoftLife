import express from 'express';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { Client, GatewayIntentBits, ChannelType, PermissionsBitField, REST, Routes, SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder } from 'discord.js';
import {
  joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus,
  NoSubscriberBehavior, entersState, VoiceConnectionStatus, getVoiceConnection, StreamType
} from '@discordjs/voice';
import ffmpegPath from 'ffmpeg-static';

if (ffmpegPath) process.env.FFMPEG_PATH = ffmpegPath;
for (const key of ['DISCORD_BOT_TOKEN', 'GUILD_ID', 'CONTROL_SECRET']) {
  if (!process.env[key]) throw new Error('Missing required environment variable: ' + key);
}

const GUILD_ID = process.env.GUILD_ID;
const CREATE_CHANNEL_NAME = process.env.CREATE_VOICE_CHANNEL_NAME || '➕ Create a Room';
const VOICE_CATEGORY_NAME = process.env.VOICE_CATEGORY_NAME || 'voice-lounges';
const MEMBER_ROLE_NAME = process.env.MEMBER_ROLE_NAME || 'LoftLife Member';
const LOG_CHANNEL_NAME = process.env.MOD_LOG_CHANNEL_NAME || 'integration-logs';
const PORT = Number(process.env.PORT || 8788);
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});
const roomsByOwner = new Map();
const roomChats = new Map();
const players = new Map();
const queues = new Map();
const activeChannels = new Map();
const spam = new Map();
let guildReady = false;

async function log(guild, message) {
  const channel = guild.channels.cache.find(c => c.name === LOG_CHANNEL_NAME && c.isTextBased());
  if (channel) await channel.send({ content: message.slice(0, 1900) }).catch(() => {});
}
async function guildFor(id = GUILD_ID) {
  const guild = await client.guilds.fetch(id);
  await Promise.all([guild.channels.fetch(), guild.roles.fetch()]);
  return guild;
}
function requireControl(req, res, next) {
  if (req.header('authorization') !== 'Bearer ' + process.env.CONTROL_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}
function audioPlayer(guildId) {
  if (!players.has(guildId)) {
    const player = createAudioPlayer({
      behaviors: { noSubscriber: NoSubscriberBehavior.Pause }
    });
    player.on(AudioPlayerStatus.Idle, () => {
      void playNext(guildId).catch(error => console.error('Queued audio error:', error.message));
    });
    player.on('error', error => console.error('Audio player error:', error.message));
    players.set(guildId, player);
  }
  return players.get(guildId);
}
async function playNext(guildId) {
  const queue = queues.get(guildId) || [];
  const next = queue.shift();
  queues.set(guildId, queue);
  if (!next) return;
  try {
    const response = await fetch(next.url, { redirect: 'follow' });
    const type = response.headers.get('content-type') || '';
    if (!response.ok || !response.body || (!type.startsWith('audio/') && !type.includes('ogg'))) {
      throw new Error('The next URL did not return a playable audio stream.');
    }
    const player = audioPlayer(guildId);
    player.play(createAudioResource(Readable.fromWeb(response.body), { inputType: StreamType.Arbitrary }));
  } catch (error) {
    console.error('Unable to play queued track:', error.message);
    await playNext(guildId);
  }
}
function validateAudioUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('Enter a valid direct audio-stream URL.'); }
  if (parsed.protocol !== 'https:') throw new Error('Only HTTPS audio-stream URLs are accepted.');
  if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(parsed.hostname.toLowerCase())) {
    throw new Error('That audio host is not allowed.');
  }
  return parsed.toString();
}


const PLATFORM_ROLES = [
  { name: 'Founder', color: 0xF1C40F },
  { name: 'Directors', color: 0xE67E22 },
  { name: 'Management', color: 0xE74C3C },
  { name: 'Head Administrator', color: 0x9B59B6 },
  { name: 'Administrators', color: 0xC0392B },
  { name: 'Head Moderator', color: 0x8E44AD },
  { name: 'Moderators', color: 0x5865F2 },
  { name: 'Support Team', color: 0x3498DB },
  { name: 'Event Team', color: 0x1ABC9C },
  { name: 'Verified Member', color: 0x2ECC71 },
  { name: 'LoftLife Member', color: 0x95A5A6 },
  { name: 'Guest', color: 0x7F8C8D }
];

const LEGACY_PLATFORM_ROLE_NAMES = ['Founders', 'Moderator', 'Support'];

async function updatePlatformRoles(guild, botMember) {
  const managed = [];
  const created = [];
  const legacyRenamed = [];
  const oldHeadAdmin = guild.roles.cache.find(item => item.name === 'LoftLife Administration');
  const newHeadAdmin = guild.roles.cache.find(item => item.name === 'Head Administrator');
  if (oldHeadAdmin && !newHeadAdmin) {
    await oldHeadAdmin.setName('Head Administrator', 'Rename legacy role to Head Administrator');
    legacyRenamed.push('LoftLife Administration → Head Administrator');
  }
  for (const spec of PLATFORM_ROLES) {
    let role = guild.roles.cache.find(item => item.name === spec.name);
    if (!role) {
      role = await guild.roles.create({
        name: spec.name,
        color: spec.color,
        hoist: ['Founder', 'Directors', 'Management', 'Head Administrator', 'Administrators'].includes(spec.name),
        mentionable: false,
        permissions: [],
        reason: 'LoftLife official role hierarchy update'
      });
      created.push(spec.name);
    } else {
      await role.edit({
        color: spec.color,
        hoist: ['Founder', 'Directors', 'Management', 'Administrators'].includes(spec.name),
        mentionable: false,
        reason: 'Normalize LoftLife managed role appearance'
      });
    }
    managed.push(role);
  }

  // Keep old plural/short-name roles for compatibility, but move them below
  // the canonical hierarchy so they cannot split the official role sequence.
  const legacy = LEGACY_PLATFORM_ROLE_NAMES
    .map(name => guild.roles.cache.find(role => role.name === name))
    .filter(Boolean);
  const ordered = [...managed, ...legacy];
  const highestAssignablePosition = botMember.roles.highest.position - 1;
  const lowestPosition = highestAssignablePosition - ordered.length + 1;
  if (lowestPosition < 2) {
    throw new Error('The bot role is not high enough to position all LoftLife roles above the remaining server roles.');
  }

  await guild.roles.setPositions(
    ordered.map((role, index) => ({
      role: role.id,
      position: highestAssignablePosition - index
    }))
  );
  return { managed, legacy, created, legacyRenamed };
}


const SELF_ASSIGNABLE_ROLES = [
  { name: 'Events', description: 'Event announcements and activities', color: 0x1ABC9C },
  { name: 'Game Nights', description: 'Community game nights', color: 0x3498DB },
  { name: 'Development Updates', description: 'LoftLife development news', color: 0x9B59B6 },
  { name: 'Creator Community', description: 'Creator showcases and community projects', color: 0xE67E22 }
];
const EMBED_MARKER = 'LoftLife Server Setup';
async function ensureTextChannel(guild, category, name, topic) {
  let channel = guild.channels.cache.find(c => c.parentId === category.id && c.name === name && c.type === ChannelType.GuildText);
  if (!channel) channel = await guild.channels.create({ name, type: ChannelType.GuildText, parent: category.id, topic, reason: 'LoftLife server setup' });
  else if (channel.topic !== topic) await channel.setTopic(topic);
  return channel;
}
async function postSetupEmbed(channel, title, description, fields = [], components = []) {
  const recent = await channel.messages.fetch({ limit: 30 }).catch(() => null);
  const existing = recent?.find(message => message.author.id === client.user.id && message.embeds.some(embed => embed.footer?.text === EMBED_MARKER + ':' + channel.name));
  const embed = new EmbedBuilder().setColor(0x78C58B).setTitle(title).setDescription(description).addFields(fields).setFooter({ text: EMBED_MARKER + ':' + channel.name });
  if (existing) await existing.edit({ embeds: [embed], components });
  else await channel.send({ embeds: [embed], components });
}
async function setupCommunityServer(guild) {
  const specs = [
    { name: 'START HERE', channels: [['welcome', 'Welcome and getting started'], ['rules', 'Community rules'], ['choose-your-roles', 'Choose optional community roles']] },
    { name: 'COMMUNITY', channels: [['announcements', 'Official LoftLife announcements'], ['general-chat', 'Community conversation'], ['introductions', 'Introduce yourself'], ['events', 'Community events and game nights']] }
  ];
  for (const spec of specs) {
    let category = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === spec.name);
    if (!category) category = await guild.channels.create({ name: spec.name, type: ChannelType.GuildCategory, reason: 'LoftLife server layout setup' });
    for (const [name, topic] of spec.channels) {
      const channel = await ensureTextChannel(guild, category, name, topic);
      if (name === 'welcome') await postSetupEmbed(channel, 'Welcome to LoftLife', 'Welcome to the official LoftLife community! Read the rules, choose optional roles, and introduce yourself. Discord is optional and is not required to play LoftLife.', [{ name: 'Get started', value: '1. Read #rules\n2. Choose roles in #choose-your-roles\n3. Say hello in #introductions' }]);
      if (name === 'rules') await postSetupEmbed(channel, 'LoftLife Community Guidelines', 'Keep the community welcoming, respectful, and safe for everyone.', [
        { name: 'Respect', value: 'No harassment, hate, threats, or targeted abuse.' },
        { name: 'Appropriate content', value: 'Use the right channels and keep content suitable for a broad community.' },
        { name: 'Privacy', value: 'Never share private information, credentials, or someone else’s personal details.' },
        { name: 'No spam or scams', value: 'No flooding, impersonation, phishing, or unsolicited advertising.' },
        { name: 'Staff help', value: 'Contact the moderation team to report issues or ask for help.' }
      ]);
      if (name === 'announcements') await postSetupEmbed(channel, 'Official LoftLife Announcements', 'Platform news, release notes, and community notices will be posted here.');
      if (name === 'choose-your-roles') {
        for (const specRole of SELF_ASSIGNABLE_ROLES) if (!guild.roles.cache.some(r => r.name === specRole.name)) await guild.roles.create({ name: specRole.name, color: specRole.color, permissions: [], mentionable: false, reason: 'LoftLife opt-in community role' });
        const menu = new StringSelectMenuBuilder().setCustomId('loftlife:self-roles').setPlaceholder('Choose your community roles').setMinValues(0).setMaxValues(SELF_ASSIGNABLE_ROLES.length).addOptions(SELF_ASSIGNABLE_ROLES.map(r => ({ label: r.name, description: r.description, value: r.name })));
        await postSetupEmbed(channel, 'Choose Your Roles', 'Select the optional notifications you want. Return here anytime to change your selections.', [{ name: 'Available roles', value: SELF_ASSIGNABLE_ROLES.map(r => '• ' + r.name + ' — ' + r.description).join('\n') }], [new ActionRowBuilder().addComponents(menu)]);
      }
    }
  }
  let voiceCategory = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === VOICE_CATEGORY_NAME);
  if (!voiceCategory) voiceCategory = await guild.channels.create({ name: VOICE_CATEGORY_NAME, type: ChannelType.GuildCategory, reason: 'LoftLife Join-to-Create setup' });
  let createChannel = guild.channels.cache.find(c => c.name === CREATE_CHANNEL_NAME && c.type === ChannelType.GuildVoice);
  if (!createChannel) createChannel = await guild.channels.create({ name: CREATE_CHANNEL_NAME, type: ChannelType.GuildVoice, parent: voiceCategory.id, userLimit: 1, reason: 'LoftLife Join-to-Create lobby' });
  return { categories: specs.map(s => s.name).concat(VOICE_CATEGORY_NAME), voiceChannel: createChannel.name };
}

client.on('interactionCreate', async interaction => {
  if (interaction.isStringSelectMenu() && interaction.customId === 'loftlife:self-roles') {
    try {
      const member = await interaction.guild.members.fetch(interaction.user.id);
      const selected = new Set(interaction.values);
      for (const spec of SELF_ASSIGNABLE_ROLES) {
        const role = interaction.guild.roles.cache.find(r => r.name === spec.name);
        if (!role) continue;
        if (selected.has(spec.name)) await member.roles.add(role);
        else await member.roles.remove(role);
      }
      return interaction.reply({ content: 'Your community roles have been updated.', ephemeral: true });
    } catch (error) {
      return interaction.reply({ content: 'I could not update your roles. Please contact a moderator.', ephemeral: true }).catch(() => {});
    }
  }
  if (interaction.isChatInputCommand() && interaction.commandName === 'setup') {
    await interaction.deferReply({ ephemeral: true });
    if (!interaction.inGuild() || interaction.guildId !== GUILD_ID || !interaction.memberPermissions?.has(PermissionsBitField.Flags.Administrator)) return interaction.editReply('Only a server administrator can run /setup in the official LoftLife server.');
    try {
      await setupCommunityServer(await guildFor());
      return interaction.editReply('LoftLife channel layout, embedded guides, role picker, and Join-to-Create lobby are set up. Existing channels were reused; no channel history was deleted.');
    } catch (error) {
      console.error('LoftLife /setup failed:', error);
      return interaction.editReply('Server setup failed: ' + error.message);
    }
  }
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'update') return;

  // Defer immediately so Discord never leaves the command sitting on "Working…".
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply({ ephemeral: true }).catch(() => {});
  }
  const respond = message => interaction.editReply({ content: message }).catch(() => {});

  if (!interaction.inGuild() || interaction.guildId !== GUILD_ID) {
    return respond('This command is only available in the official LoftLife server.');
  }
  if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.Administrator)) {
    return respond('Only server administrators can run /update.');
  }

  try {
    const guild = await guildFor();
    const botMember = guild.members.me || await guild.members.fetchMe();
    if (!botMember.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
      return respond('I cannot update the roles yet: give the LoftLife bot role the Manage Roles permission, then run /update again.');
    }

    if (botMember.roles.highest.position <= PLATFORM_ROLES.length + LEGACY_PLATFORM_ROLE_NAMES.length + 1) {
      return respond('I can reach the server, but my role is too low to build the full hierarchy. In Server Settings → Roles, move the LoftLife bot role above the Founder role and all other LoftLife roles, then run /update again. The bot needs enough room to position the full official hierarchy above the remaining server roles. No role changes were made.');
    }
    const { managed, legacy, created, legacyRenamed } = await updatePlatformRoles(guild, botMember);

    const lines = managed.map((role, index) => `${index + 1}. ${role.name}`);
    const result = [
      'LoftLife role hierarchy updated successfully.',
      created.length ? 'Created: ' + created.join(', ') : 'No new roles were needed.',
      '',
      ...lines,
      '',
      'Founder is highest and Guest is lowest. Legacy aliases were moved below the official hierarchy and were not deleted.',
      'Legacy roles placed below Guest: ' + (legacy.map(role => role.name).join(', ') || 'none') + '. Renamed: ' + (legacyRenamed.join(', ') || 'none') + '. New roles have no elevated Discord permissions; assign permissions deliberately.'
    ].join('\n');
    await respond(result);
    await log(guild, 'Official platform role hierarchy reconciled by ' + interaction.user.tag + '. Created: ' + (created.join(', ') || 'none') + '.');
  } catch (error) {
    const detail = error?.rawError?.message || error?.message || 'Unknown Discord API error';
    const code = error?.code ? ' (Discord error ' + error.code + ')' : '';
    await respond('Role update failed: ' + detail + code + '. Check that the bot has Manage Roles and its role is above every role it must manage, then run /update again.');
    console.error('LoftLife /update failed:', error);
  }
});

async function registerGuildCommands() {
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN);
  const route = Routes.applicationGuildCommands(client.user.id, GUILD_ID);
  const commands = [
    new SlashCommandBuilder().setName('update').setDescription('Create and reconcile the official LoftLife role hierarchy'),
    new SlashCommandBuilder().setName('setup').setDescription('Set up LoftLife channels, embeds, role picker, and Join-to-Create')
  ];
  const existing = await rest.get(route);
  for (const command of commands) {
    const current = existing.find(item => item.name === command.name);
    if (current) {
      await rest.patch(Routes.applicationGuildCommand(client.user.id, GUILD_ID, current.id), { body: command.toJSON() });
    } else {
      await rest.post(route, { body: command.toJSON() });
    }
  }
  console.log('Registered or updated /update and /setup without replacing other guild commands.');
}

client.once('ready', async () => {
  try {
    console.log('LoftLife Gateway online as ' + client.user.tag);
    await registerGuildCommands();
    const guild = await guildFor();
    guildReady = true;
    console.log('Connected to ' + guild.name + ' (' + guild.id + ')');
  } catch (error) {
    console.error('Discord guild initialization failed:', error.message);
  }
});
client.on('guildMemberAdd', async member => {
  if (member.guild.id !== GUILD_ID) return;
  const role = member.guild.roles.cache.find(r => r.name === MEMBER_ROLE_NAME);
  if (role) await member.roles.add(role, 'LoftLife automatic member onboarding')
    .catch(e => log(member.guild, 'Auto-role failed for ' + member.user.tag + ': ' + e.message));
});
client.on('voiceStateUpdate', async (before, after) => {
  if (after.guild.id !== GUILD_ID) return;
  const guild = after.guild;
  if (after.channel?.name === CREATE_CHANNEL_NAME && before.channelId !== after.channelId) {
    try {
      const category = guild.channels.cache.find(c =>
        c.type === ChannelType.GuildCategory && c.name === VOICE_CATEGORY_NAME
      );
      if (!category) return log(guild, 'Join-to-Create skipped: category "' + VOICE_CATEGORY_NAME + '" was not found.');
      const memberRole = guild.roles.cache.find(r => r.name === MEMBER_ROLE_NAME);
      const permissionOverwrites = [
        { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.Connect] },
        {
          id: after.member.id,
          allow: [
            PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ManageChannels,
            PermissionsBitField.Flags.MoveMembers, PermissionsBitField.Flags.Connect,
            PermissionsBitField.Flags.Speak
          ]
        }
      ];
      if (memberRole) permissionOverwrites.push({
        id: memberRole.id,
        allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak]
      });
      const roomName = after.member.displayName.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'player';
      const room = await guild.channels.create({
        name: roomName + '-room',
        type: ChannelType.GuildVoice,
        parent: category.id,
        permissionOverwrites,
        reason: 'LoftLife Join-to-Create'
      });
      const chatOverwrites = [
        { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
        { id: after.member.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.SendMessages] }
      ];
      const chat = await guild.channels.create({
        name: roomName + '-chat',
        type: ChannelType.GuildText,
        parent: category.id,
        permissionOverwrites: chatOverwrites,
        topic: 'Private temporary text chat paired with ' + room.name + '. Removed when the voice room becomes empty.',
        reason: 'LoftLife Join-to-Create companion chat'
      });
      roomsByOwner.set(room.id, after.member.id);
      roomChats.set(room.id, chat.id);
      await chat.send({ embeds: [new EmbedBuilder().setColor(0x78C58B).setTitle('Room Chat').setDescription('This chat belongs to the temporary voice room **' + room.name + '**. Keep conversation respectful and on topic.').setFooter({ text: 'LoftLife Join-to-Create' })] });
      await after.setChannel(room, 'LoftLife temporary voice room');
      await log(guild, 'Created temporary voice room "' + room.name + '" for ' + after.member.user.tag + '.');
    } catch (error) {
      await log(guild, 'Join-to-Create error: ' + error.message);
    }
  }
  const old = before.channel;
  if (old && roomsByOwner.has(old.id) && old.members.size === 0) {
    roomsByOwner.delete(old.id);
    const chatId = roomChats.get(old.id);
    roomChats.delete(old.id);
    if (chatId) await guild.channels.delete(chatId, 'LoftLife temporary room is empty').catch(() => {});
    await old.delete('LoftLife temporary room is empty').catch(() => {});
  }
});
client.on('messageCreate', async message => {
  if (message.guildId !== GUILD_ID || message.author.bot || !message.member) return;
  const now = Date.now();
  const recent = (spam.get(message.author.id) || []).filter(t => now - t < 6000);
  recent.push(now);
  spam.set(message.author.id, recent);
  if (recent.length >= 7 && !message.member.permissions.has(PermissionsBitField.Flags.ManageMessages)) {
    await message.delete().catch(() => {});
    await message.member.timeout(60000, 'LoftLife anti-spam: message rate limit').catch(() => {});
    await log(message.guild, 'AutoMod timed out ' + message.author.tag + ' for rapid repeated messaging.');
    spam.delete(message.author.id);
  }
});

const app = express();
app.use(express.json({ limit: '16kb' }));
app.get('/health', (_req, res) => {
  const ready = client.isReady() && guildReady;
  res.status(ready ? 200 : 503).json({
    ok: ready,
    bot: client.user?.tag || null,
    guildId: GUILD_ID
  });
});
app.use('/control', requireControl);

app.post('/control/music/:action', async (req, res) => {
  const action = req.params.action;
  const body = req.body || {};
  const guildId = body.guildId || GUILD_ID;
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
        return res.status(400).json({ error: 'Join a voice channel first, then run /music play.' });
      }

      const response = await fetch(url, { redirect: 'follow' });
      const type = response.headers.get('content-type') || '';
      if (!response.ok || !response.body || (!type.startsWith('audio/') && !type.includes('ogg'))) {
        await response.body?.cancel();
        return res.status(415).json({ error: 'That link is not a direct playable audio stream. Use an HTTPS URL that returns audio.' });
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
        selfDeaf: true
      });
      await entersState(connection, VoiceConnectionStatus.Ready, 15000);
      connection.subscribe(player);
      activeChannels.set(guildId, channel.id);

      if (player.state.status !== AudioPlayerStatus.Idle) {
        await response.body.cancel();
        const queue = queues.get(guildId) || [];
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
    return res.status(500).json({ error: error.message });
  }
});

app.post('/control/voice/rename', async (req, res) => {
  try {
    const guild = await guildFor(req.body?.guildId || GUILD_ID);
    const channel = await guild.channels.fetch(req.body?.channelId);
    if (!channel?.isVoiceBased() || !roomsByOwner.has(channel.id)) {
      return res.status(404).json({ error: 'LoftLife temporary room not found' });
    }
    if (roomsByOwner.get(channel.id) !== req.body?.ownerUserId) {
      return res.status(403).json({ error: 'Only the room owner can rename this room' });
    }
    await channel.setName(String(req.body?.name || '').slice(0, 95));
    return res.json({ ok: true, name: channel.name });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});


function cityKey(value) {
  const id = String(value || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) throw new Error('A valid LoftLife city ID is required.');
  return id;
}
function cityName(value) {
  const name = String(value || '').replace(/[\u0000-\u001f\u007f@#:]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 40) throw new Error('City name must be 2–40 safe characters.');
  return name;
}
function citySuffix(cityId) { return createHash('sha256').update(cityId).digest('hex').slice(0, 10); }
function cityRoleName(kind, suffix) { return 'LL ' + kind + ' ' + suffix; }
async function findCityResources(guild, cityId) {
  const suffix = citySuffix(cityId);
  const category = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name.endsWith('· ' + suffix)) || null;
  const roles = {};
  for (const kind of ['Owner', 'Staff', 'Member']) roles[kind.toLowerCase()] = guild.roles.cache.find(r => r.name === cityRoleName(kind, suffix)) || null;
  return { suffix, category, roles };
}
async function ensureCityRole(guild, kind, suffix, color) {
  const name = cityRoleName(kind, suffix);
  return guild.roles.cache.find(r => r.name === name) ||
    guild.roles.create({ name, color, hoist: kind === 'Owner', mentionable: false, reason: 'LoftLife city integration' });
}
async function ensureCityChannel(guild, category, name, topic, overwrites) {
  const existing = guild.channels.cache.find(c => c.parentId === category.id && c.name === name && c.type === ChannelType.GuildText);
  if (existing) {
    if (existing.topic !== topic) await existing.setTopic(topic);
    await existing.permissionOverwrites.set(overwrites, 'LoftLife city permission reconciliation');
    return existing;
  }
  return guild.channels.create({ name, type: ChannelType.GuildText, parent: category.id, topic, permissionOverwrites: overwrites, reason: 'LoftLife city space provisioning' });
}
async function cityProvision(guild, body) {
  const cityId = cityKey(body.cityId);
  const name = cityName(body.name);
  const ownerDiscordId = String(body.ownerDiscordId || '');
  if (!/^\d{15,22}$/.test(ownerDiscordId)) throw new Error('A linked Discord owner ID is required.');
  const suffix = citySuffix(cityId);
  const [ownerRole, staffRole, memberRole] = await Promise.all([
    ensureCityRole(guild, 'Owner', suffix, 0xD8A64A),
    ensureCityRole(guild, 'Staff', suffix, 0x7296D8),
    ensureCityRole(guild, 'Member', suffix, 0x69A889)
  ]);
  const everyone = guild.roles.everyone.id;
  const marker = 'loftlife-city:' + cityId;
  const categoryName = 'CITY • ' + name.slice(0, 38) + ' · ' + suffix;
  let category = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name.endsWith('· ' + suffix));
  const baseOverwrites = [
    { id: everyone, deny: [PermissionsBitField.Flags.ViewChannel] },
    { id: ownerRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak] },
    { id: staffRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak] },
    { id: memberRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.Speak] }
  ];
  if (!category) {
    category = await guild.channels.create({ name: categoryName, type: ChannelType.GuildCategory, permissionOverwrites: baseOverwrites, reason: 'LoftLife private city space ' + cityId });
  } else {
    if (category.name !== categoryName) await category.setName(categoryName);
    await category.permissionOverwrites.set(baseOverwrites, 'LoftLife city permission reconciliation');
  }
  const staffOnly = [
    { id: everyone, deny: [PermissionsBitField.Flags.ViewChannel] },
    { id: ownerRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.SendMessages] },
    { id: staffRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.SendMessages] },
    { id: memberRole.id, deny: [PermissionsBitField.Flags.ViewChannel] }
  ];
  const announcement = [
    { id: everyone, deny: [PermissionsBitField.Flags.ViewChannel] },
    { id: ownerRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.SendMessages] },
    { id: staffRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.SendMessages] },
    { id: memberRole.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.ReadMessageHistory], deny: [PermissionsBitField.Flags.SendMessages] }
  ];
  const channels = await Promise.all([
    ensureCityChannel(guild, category, 'city-announcements', marker + ':announcements', announcement),
    ensureCityChannel(guild, category, 'city-chat', marker + ':chat', baseOverwrites),
    ensureCityChannel(guild, category, 'events', marker + ':events', baseOverwrites),
    ensureCityChannel(guild, category, 'staff-room', marker + ':staff', staffOnly)
  ]);
  const owner = await guild.members.fetch(ownerDiscordId);
  await owner.roles.add([ownerRole, staffRole, memberRole], 'LoftLife city owner provisioning');
  return { ok: true, cityId, categoryId: category.id, roleIds: { owner: ownerRole.id, staff: staffRole.id, member: memberRole.id }, channelIds: Object.fromEntries(channels.map(c => [c.name, c.id])) };
}
async function cityMembership(guild, body) {
  const cityId = cityKey(body.cityId);
  const discordUserId = String(body.discordUserId || '');
  if (!/^\d{15,22}$/.test(discordUserId)) throw new Error('A linked Discord user ID is required.');
  const kind = body.role === 'owner' ? 'Owner' : body.role === 'staff' ? 'Staff' : 'Member';
  const action = body.action === 'leave' ? 'leave' : body.action === 'join' ? 'join' : '';
  if (!action) throw new Error('Membership action must be join or leave.');
  const { category, roles } = await findCityResources(guild, cityId);
  if (!category) throw new Error('City Discord space does not exist.');
  const role = roles[kind.toLowerCase()];
  if (!role) throw new Error('City role does not exist.');
  const member = await guild.members.fetch(discordUserId);
  if (action === 'join') await member.roles.add(role, 'LoftLife city ' + kind.toLowerCase() + ' membership sync');
  else await member.roles.remove([roles.member, roles.staff, roles.owner].filter(Boolean), 'LoftLife city membership revoked');
  return { ok: true, cityId, discordUserId, action, role: kind.toLowerCase() };
}
async function cityArchive(guild, body) {
  const cityId = cityKey(body.cityId);
  const { category, roles } = await findCityResources(guild, cityId);
  if (!category) return { ok: true, cityId, archived: true, alreadyArchived: true };
  await category.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: false }, { reason: 'LoftLife city archived' });
  for (const role of Object.values(roles)) if (role) await category.permissionOverwrites.delete(role).catch(() => {});
  await category.setName('ARCHIVED • ' + category.name.slice(0, 80));
  return { ok: true, cityId, archived: true };
}
app.post('/control/cities/provision', async (req, res) => {
  try {
    const guild = await guildFor();
    const result = await cityProvision(guild, req.body || {});
    await log(guild, 'Provisioned private Discord space for LoftLife city ' + result.cityId + '.');
    return res.status(201).json(result);
  } catch (error) { return res.status(400).json({ error: error.message }); }
});
app.post('/control/cities/membership', async (req, res) => {
  try { return res.json(await cityMembership(await guildFor(), req.body || {})); }
  catch (error) { return res.status(400).json({ error: error.message }); }
});
app.post('/control/cities/archive', async (req, res) => {
  try {
    const guild = await guildFor();
    const result = await cityArchive(guild, req.body || {});
    await log(guild, 'Archived Discord space for LoftLife city ' + result.cityId + '.');
    return res.json(result);
  } catch (error) { return res.status(400).json({ error: error.message }); }
});

app.listen(PORT, '0.0.0.0', () => console.log('LoftLife control API listening on ' + PORT));
client.login(process.env.DISCORD_BOT_TOKEN);
