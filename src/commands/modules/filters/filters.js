import SETTINGS from '#environment/settings.js';
import { formatFilterList } from '#features/filters/filter-format.js';
import { listFilters } from '#features/filters/filter-service.js';

export default {
  name: 'filters',
  aliases: ['filterlist', 'listfilter'],
  category: 'filters',
  description: 'Lihat daftar filter grup',
  cooldown: 3_000,
  bypassMute: true,

  async execute(ctx) {
    if (ctx.args.length) {
      ctx.fail(
        `Usage: \`${SETTINGS.prefix}filters\` — untuk melihat daftar filter.`
      );
    }

    const filters = await listFilters(ctx);
    await ctx.reply(formatFilterList(filters));
  },
};
