import SETTINGS from '#environment/settings.js';
import { noteScopeLabel } from '#features/notes/notes-format.js';
import { renameNote } from '#features/notes/notes-service.js';
import { parseNoteArgs } from '#features/notes/notes-utils.js';

export default {
  name: 'rename',
  aliases: ['gantinama', 'renamenote'],
  category: 'notes',
  description: 'Ubah nama catatan',
  cooldown: 3_000,
  bypassMute: true,

  async execute(ctx) {
    const flags = parseNoteArgs(ctx.rawArgs);
    const [rawOldName, rawNewName] = flags.tokens;

    if (!rawOldName || !rawNewName) {
      ctx.fail(
        `Usage: \`${SETTINGS.prefix}rename <nama_lama> <nama_baru>\` atau tambahkan \`--personal\``
      );
    }

    const result = await renameNote(ctx, rawOldName, rawNewName, flags);
    const label = noteScopeLabel(ctx, result.scope, result.ownerJid);
    await ctx.reply(
      `✅ Catatan \`${result.oldName}\` diubah menjadi \`${result.newName}\` di ${label}.`
    );
  },
};
