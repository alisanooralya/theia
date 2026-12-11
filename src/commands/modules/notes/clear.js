import SETTINGS from '#environment/settings.js';
import { noteScopeLabel } from '#features/notes/notes-format.js';
import { clearNote } from '#features/notes/notes-service.js';
import { parseNoteArgs } from '#features/notes/notes-utils.js';

export default {
  name: 'clear',
  aliases: ['hapusnote', 'delnote'],
  category: 'notes',
  description: 'Hapus satu catatan berdasarkan nama',
  cooldown: 3_000,
  bypassMute: true,

  async execute(ctx) {
    const flags = parseNoteArgs(ctx.rawArgs);
    const rawName = flags.tokens[0];

    if (!rawName) {
      ctx.fail(
        `Usage: \`${SETTINGS.prefix}clear <nama>\` atau \`${SETTINGS.prefix}clear <nama> --personal\``
      );
    }

    const result = await clearNote(ctx, rawName, flags);
    const label = noteScopeLabel(ctx, result.scope, result.ownerJid);
    await ctx.reply(`🗑️ Catatan \`${result.name}\` dihapus dari ${label}.`);
  },
};
