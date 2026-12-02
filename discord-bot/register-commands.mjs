import { REST, Routes, SlashCommandBuilder } from 'discord.js';

for (const key of ['DISCORD_BOT_TOKEN', 'DISCORD_CLIENT_ID', 'GUILD_ID']) {
  if (!process.env[key]) throw new Error('Missing required environment variable: ' + key);
}

const commands = [
  new SlashCommandBuilder().setName('update').setDescription('Create and reconcile the official LoftLife role hierarchy'),
  new SlashCommandBuilder().setName('setup').setDescription('Set up LoftLife channels, embeds, role picker, and Join-to-Create')
];

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN);
const commandsRoute = Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, process.env.GUILD_ID);
const existing = await rest.get(commandsRoute);
for (const command of commands) {
  const current = existing.find(item => item.name === command.name);
  if (current) {
    await rest.patch(Routes.applicationGuildCommand(process.env.DISCORD_CLIENT_ID, process.env.GUILD_ID, current.id), { body: command.toJSON() });
  } else {
    await rest.post(commandsRoute, { body: command.toJSON() });
  }
}
console.log('Registered /update and /setup without replacing any other LoftLife slash commands.');
