import SETTINGS from '#environment/settings.js';
import { removeFilter } from '#features/filters/filter-service.js';

export default {
  name: 'stop',
  aliases: ['delfilter', 'stopfilter', 'removefilter'],
  category: 'filters',
  description: 'Hapus filter grup berdasarkan kata',
  cooldown: 3_000,
  bypassMute: true,

  async execute(ctx) {
    const rawKeyword = ctx.args[0];

    if (!rawKeyword) {
      ctx.fail(`Usage: \`${SETTINGS.prefix}stop <kata>\``);
    }

    const keyword = await removeFilter(ctx, rawKeyword);
    await ctx.reply(`🗑️ Filter \`${keyword}\` dihapus.`);
  },
};
