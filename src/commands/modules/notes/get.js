import SETTINGS from '#environment/settings.js';
import { NOTE_MEDIA_CAPTION_MAX_LENGTH } from '#features/notes/config/notes-config.js';
import { getNote, noteMediaOptions } from '#features/notes/notes-service.js';
import { parseNoteArgs } from '#features/notes/notes-utils.js';

export default {
  name: 'get',
  aliases: ['ambil', 'getnote'],
  category: 'notes',
  description: 'Ambil catatan berdasarkan nama (atau kirim #nama)',
  cooldown: 3_000,
  bypassMute: true,

  async execute(ctx) {
    const flags = parseNoteArgs(ctx.rawArgs);
    const rawName = flags.tokens[0];

    if (!rawName) {
      ctx.fail(
        `Usage: \`${SETTINGS.prefix}get <nama>\`, \`${SETTINGS.prefix}get <nama> --personal\`, atau kirim \`#nama\``
      );
    }

    const result = await getNote(ctx, rawName, flags, {
      silentIfMissing: Boolean(ctx.noteHashtag),
    });
    if (!result) return;

    const { note } = result;
    const content = String(note.content ?? '').trim();

    if (!note.media_kind) {
      return ctx.reply(content || `Catatan \`${note.name}\` kosong.`);
    }

    const contentTooLongForCaption =
      content.length > NOTE_MEDIA_CAPTION_MAX_LENGTH;
    const sendContentSeparately =
      note.media_kind === 'sticker' ||
      note.media_kind === 'audio' ||
      contentTooLongForCaption;

    if (sendContentSeparately && content) await ctx.reply(content);

    await ctx.sendMedia(
      note.media_kind,
      note.data,
      sendContentSeparately ? '' : content,
      noteMediaOptions(note)
    );
  },
};
