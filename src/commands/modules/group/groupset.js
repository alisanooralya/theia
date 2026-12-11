import { groupModel } from '#storage/models/index.js';
import SETTINGS from '#environment/settings.js';

const FIELD_BY_SUB = {
  notes: 'notes_read',
};

export default {
  name: 'groupset',
  aliases: ['gset', 'grpset'],
  category: 'group',
  description: 'Atur pengaturan grup',
  cooldown: 5_000,
  groupOnly: true,
  adminOnly: true,
  allowPrivateAdmin: true,
  bypassMute: true,

  async execute(ctx) {
    const sub = ctx.args[0]?.toLowerCase();
    const value = ctx.args[1]?.toLowerCase();
    const targetJid = ctx.args.find((a) => a.includes('@g.us'));
    const jid = ctx.isGroup ? ctx.jid : targetJid;

    if (!ctx.isGroup && !jid) {
      return ctx.reply(
        `Kamu di chat pribadi. Sertakan ID grup:\n\`${SETTINGS.prefix}groupset <sub> <on/off> <id grup>@g.us\``
      );
    }

    await groupModel.ensure(jid);

    if (
      !sub ||
      ![
        'mute',
        'antitoxic',
        'greeting',
        'openclose',
        'welcome',
        'news',
        'notes',
      ].includes(sub) ||
      !['on', 'off'].includes(value)
    ) {
      const g = await groupModel.find(jid);
      return ctx.reply(
        `*Pengaturan Grup*\n\n🔇 Mute: ${g?.mute ? '✅' : '❌'}\n🚫 Antitoxic: ${g?.antitoxic ? '✅' : '❌'}\n🌅 Greeting: ${g?.greeting ? '✅' : '❌'}\n🔄 Open/Close: ${g?.openclose ? '✅' : '❌'}\n👋 Welcome: ${g?.welcome ? '✅' : '❌'}\n📰 News: ${g?.news ? '✅' : '❌'}\n📝 Notes read (member): ${g?.notes_read ? '✅' : '❌'}\n\nUsage: \`${SETTINGS.prefix}groupset <setting> <on/off>\`${ctx.isGroup ? '' : ' <id grup>@g.us'}`
      );
    }

    const updates = {};
    updates[FIELD_BY_SUB[sub] ?? sub] = value === 'on' ? 1 : 0;
    await groupModel.update(jid, updates);

    if (sub === 'notes') {
      return ctx.reply(
        `✅ Anggota grup ${value === 'on' ? 'bisa' : 'tidak bisa'} membaca catatan grup${!ctx.isGroup ? ` \`${jid}\`` : ''}.`
      );
    }

    await ctx.reply(
      `✅ *${sub}* ${value === 'on' ? 'diaktifkan' : 'dinonaktifkan'}${!ctx.isGroup ? ` untuk \`${jid}\`` : ''}.`
    );
  },
};
