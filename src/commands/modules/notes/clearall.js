import SETTINGS from '#environment/settings.js';
import { noteScopeLabel } from '#features/notes/notes-format.js';
import { clearAllNotes } from '#features/notes/notes-service.js';
import { parseNoteArgs } from '#features/notes/notes-utils.js';

export default {
  name: 'clearall',
  aliases: ['hapussemua', 'clearnotes'],
  category: 'notes',
  description: 'Hapus seluruh catatan dalam scope yang dipilih',
  cooldown: 10_000,
  bypassMute: true,

  async execute(ctx) {
    const flags = parseNoteArgs(ctx.rawArgs);

    if (flags.tokens.length) {
      ctx.fail(
        `Usage: \`${SETTINGS.prefix}clearall\`, \`${SETTINGS.prefix}clearall --personal\`, atau \`${SETTINGS.prefix}clearall --target <jid>\``
      );
    }

    const result = await clearAllNotes(ctx, flags);
    const label = noteScopeLabel(ctx, result.scope, result.ownerJid);

    if (!result.count) {
      return ctx.reply(`Tidak ada catatan yang dihapus dari ${label}.`);
    }

    await ctx.reply(`🗑️ ${result.count} catatan dihapus dari ${label}.`);
  },
};
