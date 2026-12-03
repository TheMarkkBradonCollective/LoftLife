/**
 * Manual command registration.
 *
 * The gateway registers and reconciles its commands on every boot, so this
 * script is only for operators who need to update them without restarting the
 * container. It uses the same catalog, so the two can never drift apart.
 */
import { registerGuildCommands } from './lib/register.mjs';

for (const key of ['DISCORD_BOT_TOKEN', 'DISCORD_CLIENT_ID', 'GUILD_ID']) {
  if (!process.env[key]) throw new Error('Missing required environment variable: ' + key);
}

const result = await registerGuildCommands({
  token: process.env.DISCORD_BOT_TOKEN,
  applicationId: process.env.DISCORD_CLIENT_ID,
  guildId: process.env.GUILD_ID,
  logger: console,
});

console.log(
  `Commands ready: ${result.created.length} created, ${result.updated.length} updated, ${result.removed.length} removed.`
);
