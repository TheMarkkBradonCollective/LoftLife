/**
 * Command registration.
 *
 * Guild-scoped commands register instantly and can be reconciled in place.
 * Commands this bot no longer defines are removed so the guild never shows
 * stale or duplicate entries; commands belonging to other applications are
 * untouched because guild commands are scoped per application.
 */
import {
  ApplicationCommandOptionType,
  PermissionsBitField,
  REST,
  Routes,
  SlashCommandBuilder,
} from 'discord.js';
import { COMMANDS } from './commands.mjs';

const OPTION_TYPES = {
  string: ApplicationCommandOptionType.String,
  integer: ApplicationCommandOptionType.Integer,
  boolean: ApplicationCommandOptionType.Boolean,
  user: ApplicationCommandOptionType.User,
  channel: ApplicationCommandOptionType.Channel,
  role: ApplicationCommandOptionType.Role,
  subcommand: ApplicationCommandOptionType.Subcommand,
};

const OPTION_ADDERS = {
  string: 'addStringOption',
  integer: 'addIntegerOption',
  boolean: 'addBooleanOption',
  user: 'addUserOption',
  channel: 'addChannelOption',
  role: 'addRoleOption',
};

function configureOption(input, option) {
  input.setName(option.name).setDescription(option.description).setRequired(Boolean(option.required));
  if (option.type === 'string' && option.max !== undefined) input.setMaxLength(option.max);
  if (option.type === 'integer') {
    if (option.min !== undefined) input.setMinValue(option.min);
    if (option.max !== undefined) input.setMaxValue(option.max);
  }
  if (Array.isArray(option.choices) && option.choices.length > 0) {
    input.addChoices(...option.choices.map((choice) => ({ name: choice.name, value: choice.value })));
  }
  return input;
}

function applyOptions(builder, options = []) {
  for (const option of options) {
    if (option.type === 'subcommand') {
      builder.addSubcommand((sub) => {
        sub.setName(option.name).setDescription(option.description);
        applyOptions(sub, option.options ?? []);
        return sub;
      });
      continue;
    }
    const adder = OPTION_ADDERS[option.type];
    if (!adder) continue;
    builder[adder]((input) => configureOption(input, option));
  }
}

export function buildCommandPayloads() {
  return COMMANDS.map((command) => {
    const builder = new SlashCommandBuilder().setName(command.name).setDescription(command.description);
    // Member commands omit the field entirely, which Discord treats as
    // "everyone"; staff commands send the permission that hides them.
    if (command.tier !== 'member' && command.defaultPermission) {
      const flag = PermissionsBitField.Flags[command.defaultPermission];
      if (flag !== undefined) builder.setDefaultMemberPermissions(flag);
    }
    applyOptions(builder, command.options);
    return builder.toJSON();
  });
}

/**
 * Upsert every command and delete stale guild commands.
 * @returns {{created: string[], updated: string[], removed: string[]}}
 */
export async function registerGuildCommands({ token, applicationId, guildId, logger }) {
  const rest = new REST({ version: '10' }).setToken(token);
  const route = Routes.applicationGuildCommands(applicationId, guildId);
  const existing = await rest.get(route);
  const payloads = buildCommandPayloads();
  const wanted = new Set(payloads.map((payload) => payload.name));

  const created = [];
  const updated = [];

  for (const payload of payloads) {
    const current = existing.find((item) => item.name === payload.name);
    if (current) {
      await rest.patch(Routes.applicationGuildCommand(applicationId, guildId, current.id), {
        body: payload,
      });
      updated.push(payload.name);
    } else {
      await rest.post(route, { body: payload });
      created.push(payload.name);
    }
  }

  const removed = [];
  for (const item of existing) {
    if (wanted.has(item.name)) continue;
    await rest.delete(Routes.applicationGuildCommand(applicationId, guildId, item.id));
    removed.push(item.name);
  }

  logger?.info('Slash commands registered', { created, updated, removed });
  return { created, updated, removed };
}
