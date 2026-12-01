import { REST, Routes, SlashCommandBuilder } from 'discord.js';

for (const key of ['DISCORD_BOT_TOKEN', 'DISCORD_CLIENT_ID', 'GUILD_ID']) {
  if (!process.env[key]) throw new Error('Missing required environment variable: ' + key);
}

const command = new SlashCommandBuilder()
  .setName('update')
  .setDescription('Create and reconcile the official LoftLife role hierarchy');

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN);
await rest.put(
  Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, process.env.GUILD_ID),
  { body: [command.toJSON()] }
);
console.log('Registered /update in the official LoftLife server.');
