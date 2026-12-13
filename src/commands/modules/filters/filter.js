import SETTINGS from '#environment/settings.js';
import { formatFilterList } from '#features/filters/filter-format.js';
import {
  addFilter,
  listFilters,
} from '#features/filters/filter-service.js';

export default {
  name: 'filter',
  aliases: ['addfilter', 'setfilter'],
  category: 'filters',
  description: 'Tambah filter dari pesan atau media yang di-reply',
  cooldown: 3_000,
  bypassMute: true,

  async execute(ctx) {
    const keyword = String(ctx.rawArgs ?? '').trim();
    const hasSource = Boolean(ctx.quoted) || Boolean(ctx.msg?.isMedia);

    if (keyword.toLowerCase() === 'list' && !hasSource) {
      const filters = await listFilters(ctx);
      return ctx.reply(formatFilterList(filters));
    }

    if (!keyword) {
      ctx.fail(
        [
          `Usage: reply pesan/media lalu kirim \`${SETTINGS.prefix}filter <kata>\``,
          `Contoh: reply pesan, lalu ketik \`${SETTINGS.prefix}filter silver palace\``,
          `Lihat daftar: \`${SETTINGS.prefix}filters\``,
        ].join('\n')
      );
    }

    const filter = await addFilter(ctx, keyword);
    await ctx.reply(`✅ Filter \`${filter.keyword}\` disimpan`);
  },
};
