#!/usr/bin/env node
/**
 * Read-only audit of the live LoftLife Discord guild.
 *
 *   DISCORD_BOT_TOKEN=... GUILD_ID=... node audit.mjs [--out .discord-audit.json]
 *
 * Connect, read roles, colours, positions, categories, channels and every
 * permission overwrite, then print an audit and a verification report. Nothing
 * is created, renamed, moved or deleted: this is the "look before you change"
 * step, and it is safe to run against production.
 *
 * Exit code 0 means every verification check passed; 1 means at least one
 * failed (the report names it); 2 means the audit could not run.
 */
import { writeFile } from 'node:fs/promises';
import { Client, GatewayIntentBits } from 'discord.js';
import { auditMarkdown, snapshotGuild, verifyGuild } from './lib/audit.mjs';

const token = String(process.env.DISCORD_BOT_TOKEN ?? '').trim();
const guildId = String(process.env.GUILD_ID ?? '').trim();
if (!token || !guildId) {
  console.error('DISCORD_BOT_TOKEN and GUILD_ID are required for an audit.');
  process.exit(2);
}

const outIndex = process.argv.indexOf('--out');
const out = outIndex > -1 ? process.argv[outIndex + 1] : '.discord-audit.json';

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

try {
  await client.login(token);
  const guild = await client.guilds.fetch(guildId);
  await Promise.all([guild.roles.fetch(), guild.channels.fetch()]);
  const botMember = guild.members.me ?? (await guild.members.fetchMe());

  const snapshot = snapshotGuild(guild, botMember);
  await writeFile(out, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');

  const markdown = auditMarkdown(snapshot);
  process.stdout.write(markdown);
  process.stdout.write(`\nRaw snapshot written to ${out}\n`);

  const verification = verifyGuild(snapshot);
  await client.destroy();
  process.exit(verification.failed > 0 ? 1 : 0);
} catch (error) {
  console.error(`Audit failed: ${error?.message ?? error}`);
  await client.destroy().catch(() => {});
  process.exit(2);
}
