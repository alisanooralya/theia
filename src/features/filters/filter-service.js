import { buildContext } from '#messages/context.js';
import { CommandError } from '#helpers/command-error.js';
import { logger } from '#helpers/logger.js';
import { normalizeJid } from '#helpers/identifier.js';
import { isGroupAdmin } from '#helpers/admin-check.js';
import { userModel } from '#storage/models/index.js';
import { FILTER_RESPONSE_MAX_LENGTH } from './config/filter-config.js';
import { filterModel } from './models/filter.model.js';
import {
  findMatchingFilter,
  normalizeFilterKeyword,
} from './filter-utils.js';

async function assertGroupChat(ctx) {
  if (!ctx.isGroup) {
    throw new CommandError('Fitur filter hanya tersedia di dalam grup.');
  }
}

async function assertCanManage(ctx) {
  await assertGroupChat(ctx);
  if (ctx.isOwner()) return;

  const admin = await isGroupAdmin(ctx);
  if (admin === null) {
    throw new CommandError('Gagal memeriksa status admin grup.');
  }
  if (!admin) {
    throw new CommandError('Hanya admin grup yang bisa mengatur filter.');
  }
}

function normalizeResponse(raw) {
  const response = String(raw ?? '').trim();
  if (!response) {
    throw new CommandError(
      'Balasan filter kosong. Tulis balasannya atau reply pesan yang mau disimpan.'
    );
  }
  if (response.length > FILTER_RESPONSE_MAX_LENGTH) {
    throw new CommandError(
      `Balasan filter maksimal ${FILTER_RESPONSE_MAX_LENGTH.toLocaleString()} karakter.`
    );
  }
  return response;
}

export async function addFilter(ctx, rawKeyword, rawResponse = '') {
  await assertCanManage(ctx);

  const keyword = normalizeFilterKeyword(rawKeyword);
  const quoted = String(ctx.quoted?.text ?? '').trim();
  const response = normalizeResponse(rawResponse || quoted);

  const filter = await filterModel.add({
    groupJid: normalizeJid(ctx.jid),
    keyword,
    response,
    createdBy: normalizeJid(ctx.sender),
  });

  return filter;
}

export async function removeFilter(ctx, rawKeyword) {
  await assertCanManage(ctx);

  const keyword = normalizeFilterKeyword(rawKeyword);
  const removed = await filterModel.remove(normalizeJid(ctx.jid), keyword);
  if (!removed) {
    throw new CommandError(`Filter \`${keyword}\` tidak ditemukan.`);
  }

  return keyword;
}

export async function listFilters(ctx) {
  await assertCanManage(ctx);
  return filterModel.list(normalizeJid(ctx.jid));
}

/**
 * Dipanggil untuk pesan non-command. Mengembalikan true bila ada filter
 * yang cocok dan balasannya sudah dikirim.
 */
export async function respondToFilters(parsed, sock) {
  if (!parsed?.isGroup || parsed.fromMe || parsed.isBot) return false;

  const text = String(parsed.text ?? '').trim();
  if (!text) return false;

  try {
    if (await userModel.isBanned(parsed.sender)) return false;

    // Filter trigger sengaja tidak mengikuti mute grup: balasan filter
    // adalah materi referensi, sama seperti catatan yang juga menembus mute.
    const filters = await filterModel.list(parsed.jid);
    const match = findMatchingFilter(filters, text);
    if (!match) return false;

    const ctx = buildContext(parsed, sock);
    await ctx.reply(match.response);
    return true;
  } catch (err) {
    logger.warn({ err, jid: parsed.jid }, 'Filter trigger failed');
    return false;
  }
}
