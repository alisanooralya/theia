import SETTINGS from '#environment/settings.js';
import { formatNotesList } from '#features/notes/notes-format.js';
import { listNotes } from '#features/notes/notes-service.js';
import { parseNoteArgs } from '#features/notes/notes-utils.js';

export default {
  name: 'notes',
  aliases: ['catatan', 'listnotes'],
  category: 'notes',
  description: 'Lihat daftar catatan',
  cooldown: 3_000,
  bypassMute: true,

  async execute(ctx) {
    const flags = parseNoteArgs(ctx.rawArgs);

    if (flags.tokens.length) {
      ctx.fail(
        `Usage: \`${SETTINGS.prefix}notes\`, \`${SETTINGS.prefix}notes --personal\`, atau \`${SETTINGS.prefix}notes --target <jid>\``
      );
    }

    const result = await listNotes(ctx, flags);
    await ctx.reply(formatNotesList({ ctx, ...result }));
  },
};
