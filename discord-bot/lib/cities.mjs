/**
 * Private per-city Discord spaces.
 *
 * Unchanged behaviour from the original gateway: one private category, three
 * city-scoped roles (Owner/Staff/Member) and four channels, all keyed by a
 * stable hash suffix so a renamed city keeps its Discord resources.
 */
import { createHash } from 'node:crypto';
import { ChannelType, PermissionsBitField } from 'discord.js';

const P = PermissionsBitField.Flags;

export function cityKey(value) {
  const id = String(value || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) throw new Error('A valid LoftLife city ID is required.');
  return id;
}

export function cityName(value) {
  const name = String(value || '')
    .replace(/[\u0000-\u001f\u007f@#:]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < 2 || name.length > 40) throw new Error('City name must be 2–40 safe characters.');
  return name;
}

export function citySuffix(cityId) {
  return createHash('sha256').update(cityId).digest('hex').slice(0, 10);
}

export function cityRoleName(kind, suffix) {
  return `LL ${kind} ${suffix}`;
}

export async function findCityResources(guild, cityId) {
  const suffix = citySuffix(cityId);
  const category =
    guild.channels.cache.find(
      (channel) => channel.type === ChannelType.GuildCategory && channel.name.endsWith(`· ${suffix}`)
    ) ?? null;
  const roles = {};
  for (const kind of ['Owner', 'Staff', 'Member']) {
    roles[kind.toLowerCase()] =
      guild.roles.cache.find((role) => role.name === cityRoleName(kind, suffix)) ?? null;
  }
  return { suffix, category, roles };
}

async function ensureCityRole(guild, kind, suffix, color) {
  const name = cityRoleName(kind, suffix);
  return (
    guild.roles.cache.find((role) => role.name === name) ||
    guild.roles.create({
      name,
      color,
      hoist: kind === 'Owner',
      mentionable: false,
      reason: 'LoftLife city integration',
    })
  );
}

async function ensureCityChannel(guild, category, name, topic, overwrites) {
  const existing = guild.channels.cache.find(
    (channel) =>
      channel.parentId === category.id && channel.name === name && channel.type === ChannelType.GuildText
  );
  if (existing) {
    if (existing.topic !== topic) await existing.setTopic(topic);
    await existing.permissionOverwrites.set(overwrites, 'LoftLife city permission reconciliation');
    return existing;
  }
  return guild.channels.create({
    name,
    type: ChannelType.GuildText,
    parent: category.id,
    topic,
    permissionOverwrites: overwrites,
    reason: 'LoftLife city space provisioning',
  });
}

export async function cityProvision(guild, body) {
  const cityId = cityKey(body.cityId);
  const name = cityName(body.name);
  const ownerDiscordId = String(body.ownerDiscordId || '');
  if (!/^\d{15,22}$/.test(ownerDiscordId)) throw new Error('A linked Discord owner ID is required.');
  const suffix = citySuffix(cityId);
  const [ownerRole, staffRole, memberRole] = await Promise.all([
    ensureCityRole(guild, 'Owner', suffix, 0xd8a64a),
    ensureCityRole(guild, 'Staff', suffix, 0x7296d8),
    ensureCityRole(guild, 'Member', suffix, 0x69a889),
  ]);
  const everyone = guild.roles.everyone.id;
  const marker = `loftlife-city:${cityId}`;
  const categoryName = `CITY • ${name.slice(0, 38)} · ${suffix}`;
  let category = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name.endsWith(`· ${suffix}`)
  );
  const baseOverwrites = [
    { id: everyone, deny: [P.ViewChannel] },
    {
      id: ownerRole.id,
      allow: [P.ViewChannel, P.ReadMessageHistory, P.SendMessages, P.Connect, P.Speak],
    },
    {
      id: staffRole.id,
      allow: [P.ViewChannel, P.ReadMessageHistory, P.SendMessages, P.Connect, P.Speak],
    },
    {
      id: memberRole.id,
      allow: [P.ViewChannel, P.ReadMessageHistory, P.SendMessages, P.Connect, P.Speak],
    },
  ];
  if (!category) {
    category = await guild.channels.create({
      name: categoryName,
      type: ChannelType.GuildCategory,
      permissionOverwrites: baseOverwrites,
      reason: `LoftLife private city space ${cityId}`,
    });
  } else {
    if (category.name !== categoryName) await category.setName(categoryName);
    await category.permissionOverwrites.set(baseOverwrites, 'LoftLife city permission reconciliation');
  }
  const staffOnly = [
    { id: everyone, deny: [P.ViewChannel] },
    { id: ownerRole.id, allow: [P.ViewChannel, P.ReadMessageHistory, P.SendMessages] },
    { id: staffRole.id, allow: [P.ViewChannel, P.ReadMessageHistory, P.SendMessages] },
    { id: memberRole.id, deny: [P.ViewChannel] },
  ];
  const announcement = [
    { id: everyone, deny: [P.ViewChannel] },
    { id: ownerRole.id, allow: [P.ViewChannel, P.ReadMessageHistory, P.SendMessages] },
    { id: staffRole.id, allow: [P.ViewChannel, P.ReadMessageHistory, P.SendMessages] },
    {
      id: memberRole.id,
      allow: [P.ViewChannel, P.ReadMessageHistory],
      deny: [P.SendMessages],
    },
  ];
  const channels = await Promise.all([
    ensureCityChannel(guild, category, 'city-announcements', `${marker}:announcements`, announcement),
    ensureCityChannel(guild, category, 'city-chat', `${marker}:chat`, baseOverwrites),
    ensureCityChannel(guild, category, 'events', `${marker}:events`, baseOverwrites),
    ensureCityChannel(guild, category, 'staff-room', `${marker}:staff`, staffOnly),
  ]);
  const owner = await guild.members.fetch(ownerDiscordId);
  await owner.roles.add([ownerRole, staffRole, memberRole], 'LoftLife city owner provisioning');
  return {
    ok: true,
    cityId,
    categoryId: category.id,
    roleIds: { owner: ownerRole.id, staff: staffRole.id, member: memberRole.id },
    channelIds: Object.fromEntries(channels.map((channel) => [channel.name, channel.id])),
  };
}

export async function cityMembership(guild, body) {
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
  if (action === 'join') {
    await member.roles.add(role, `LoftLife city ${kind.toLowerCase()} membership sync`);
  } else {
    await member.roles.remove(
      [roles.member, roles.staff, roles.owner].filter(Boolean),
      'LoftLife city membership revoked'
    );
  }
  return { ok: true, cityId, discordUserId, action, role: kind.toLowerCase() };
}

export async function cityArchive(guild, body) {
  const cityId = cityKey(body.cityId);
  const { category, roles } = await findCityResources(guild, cityId);
  if (!category) return { ok: true, cityId, archived: true, alreadyArchived: true };
  await category.permissionOverwrites.edit(
    guild.roles.everyone,
    { ViewChannel: false },
    { reason: 'LoftLife city archived' }
  );
  for (const role of Object.values(roles)) {
    if (role) await category.permissionOverwrites.delete(role).catch(() => {});
  }
  if (!category.name.startsWith('ARCHIVED')) {
    await category.setName(`ARCHIVED • ${category.name.slice(0, 80)}`);
  }
  return { ok: true, cityId, archived: true };
}
