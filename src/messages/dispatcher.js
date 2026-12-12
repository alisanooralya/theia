import { commandRegistry } from '#commands/registry.js';
import { buildContext } from '#messages/context.js';
import { runPipeline } from '#guards/pipeline.js';
import { applyCooldown, clearCooldown } from '#guards/throttles/cooldown.js';
import { groupModel } from '#storage/models/index.js';
import { logger } from '#helpers/logger.js';
import { CommandError } from '#helpers/command-error.js';
import { parseNoteHashtag } from '#features/notes/notes-utils.js';
import { respondToFilters } from '#features/filters/filter-service.js';
import SETTINGS from '#environment/settings.js';

const prefixPattern = () => new RegExp(`^[${escapeRegex(SETTINGS.prefix)}]`);

/**
 * Pesan yang isinya hanya `#nama` diperlakukan seperti `.get nama`,
 * sehingga ikut melewati guard, cooldown, dan format balasan yang sama.
 */
function noteHashtagRequest(parsed) {
  if (SETTINGS.prefix === '#') return null;

  const name = parseNoteHashtag(parsed.text);
  if (!name) return null;

  return {
    ...parsed,
    text: `${SETTINGS.prefix}get ${name}`,
    args: ['get', name],
    rawArgs: name,
    noteHashtag: name,
  };
}

export async function dispatch(parsed, sock) {
  const { fromMe } = parsed;

  if (!parsed.text) return;
  if (fromMe && !SETTINGS.respondToSelf) return;
  if (SETTINGS.ignoreBots && parsed.isBot && !parsed.fromMe) return;

  const hashtag = noteHashtagRequest(parsed);
  const input = hashtag ?? parsed;
  const { text } = input;

  if (!prefixPattern().test(text)) {
    if (!hashtag) await respondToFilters(parsed, sock);
    return;
  }

  const withoutPrefix = text.slice(SETTINGS.prefix.length).trim();
  if (!withoutPrefix) return;

  const [commandName] = withoutPrefix.split(/\s+/);
  if (!commandName) return;

  const command = commandRegistry.get(commandName.toLowerCase());
  if (!command) return;

  if (input.isGroup && !command.bypassMute) {
    const group = await groupModel.find(input.jid);
    if (group?.mute) return;
  }

  const ctx = buildContext(input, sock);

  ctx.applyCooldown = () => applyCooldown(ctx, command);
  ctx.clearCooldown = () => clearCooldown(ctx, command);

  try {
    if (!(await runPipeline(ctx, command))) return;

    await ctx.typing();
    await command.execute(ctx);
    if (!command.manualCooldown) await applyCooldown(ctx, command);
  } catch (err) {
    if (err instanceof CommandError) {
      await ctx.reply(err.message).catch(() => {});
      return;
    }
    logger.error(
      { err, command: command.name, sender: ctx.sender },
      'Command error'
    );
    await ctx.reply(`Error: ${err.message}`).catch(() => {});
  }
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
