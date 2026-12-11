import SETTINGS from '#environment/settings.js';
import { noteScopeLabel } from '#features/notes/notes-format.js';
import { saveNote } from '#features/notes/notes-service.js';
import { parseNoteArgs } from '#features/notes/notes-utils.js';

export default {
  name: 'save',
  aliases: ['simpan'],
  category: 'notes',
  description: 'Simpan catatan teks, media, atau pesan yang di-reply',
  cooldown: 5_000,
  bypassMute: true,

  async execute(ctx) {
    const flags = parseNoteArgs(ctx.rawArgs);
    const [rawName, ...rest] = flags.tokens;

    if (!rawName) {
      ctx.fail(
        [
          `Usage: \`${SETTINGS.prefix}save <nama> <isi>\``,
          `Reply pesan/media: \`${SETTINGS.prefix}save <nama>\``,
          `Catatan pribadi: \`${SETTINGS.prefix}save <nama> <isi> --personal\``,
        ].join('\n')
      );
    }

    const result = await saveNote(ctx, {
      rawName,
      content: rest.join(' ').trim(),
      flags,
    });
    const label = noteScopeLabel(ctx, result.scope, result.ownerJid);
    const media = result.note.media_kind
      ? ` (${result.note.media_kind})`
      : '';

    await ctx.reply(`✅ Catatan \`${result.note.name}\`${media} disimpan di ${label}.`);
  },
};
