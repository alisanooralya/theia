import SETTINGS from '#environment/settings.js';
import { truncate } from '#helpers/formatter.js';
import { formatFilterList } from '#features/filters/filter-format.js';
import {
  addFilter,
  listFilters,
} from '#features/filters/filter-service.js';

export default {
  name: 'filter',
  aliases: ['addfilter', 'setfilter'],
  category: 'filters',
  description: 'Tambah filter kata dan balasannya',
  cooldown: 3_000,
  bypassMute: true,

  async execute(ctx) {
    const rawKeyword = ctx.args[0];
    const response = ctx.args.slice(1).join(' ').trim();

    if (rawKeyword?.toLowerCase() === 'list' && !response) {
      const filters = await listFilters(ctx);
      return ctx.reply(formatFilterList(filters));
    }

    if (!rawKeyword) {
      ctx.fail(
        [
          `Usage: \`${SETTINGS.prefix}filter <kata> <balasan>\``,
          `Atau reply pesan: \`${SETTINGS.prefix}filter <kata>\``,
          `Lihat daftar: \`${SETTINGS.prefix}filters\``,
        ].join('\n')
      );
    }

    const filter = await addFilter(ctx, rawKeyword, response);
    await ctx.reply(
      `✅ Filter \`${filter.keyword}\` disimpan → ${truncate(
        String(filter.response).replace(/\s+/g, ' ').trim(),
        80
      )}`
    );
  },
};
