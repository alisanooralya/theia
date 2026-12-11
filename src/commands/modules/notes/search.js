import SETTINGS from '#environment/settings.js';
import { formatNotesList } from '#features/notes/notes-format.js';
import { searchNotes } from '#features/notes/notes-service.js';
import { parseNoteArgs } from '#features/notes/notes-utils.js';

export default {
  name: 'search',
  aliases: ['carinote', 'searchnotes'],
  category: 'notes',
  description: 'Cari catatan berdasarkan nama atau isi',
  cooldown: 3_000,
  bypassMute: true,

  async execute(ctx) {
    const flags = parseNoteArgs(ctx.rawArgs);
    const keyword = flags.tokens.join(' ').trim();

    if (!keyword) {
      ctx.fail(
        `Usage: \`${SETTINGS.prefix}search <kata_kunci>\` atau \`${SETTINGS.prefix}search <kata_kunci> --personal\``
      );
    }

    const result = await searchNotes(ctx, keyword, flags);
    await ctx.reply(formatNotesList({ ctx, ...result }));
  },
};
