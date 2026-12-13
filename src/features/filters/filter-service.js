import { getContentType } from 'baileys';
import { buildContext } from '#messages/context.js';
import { CommandError } from '#helpers/command-error.js';
import { logger } from '#helpers/logger.js';
import { formatBytes } from '#helpers/formatter.js';
import { normalizeJid } from '#helpers/identifier.js';
import { isGroupAdmin } from '#helpers/admin-check.js';
import { userModel } from '#storage/models/index.js';
import {
  FILTER_MEDIA_CAPTION_MAX_LENGTH,
  FILTER_MEDIA_DEFAULT_MIMETYPE,
  FILTER_MEDIA_MAX_BYTES,
  FILTER_RESPONSE_MAX_LENGTH,
} from './config/filter-config.js';
import { filterModel } from './models/filter.model.js';
import {
  filterMediaOptions,
  findMatchingFilter,
  mediaKindFromType,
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

function normalizeResponse(raw, { allowEmpty = false } = {}) {
  const response = String(raw ?? '').trim();
  if (!response && !allowEmpty) {
    throw new CommandError(
      'Balasan filter kosong. Reply pesan teks atau media yang mau dijadikan balasan filter.'
    );
  }
  if (response.length > FILTER_RESPONSE_MAX_LENGTH) {
    throw new CommandError(
      `Balasan filter maksimal ${FILTER_RESPONSE_MAX_LENGTH.toLocaleString()} karakter.`
    );
  }
  return response;
}

function unwrapMessage(message) {
  let current = message;

  for (let i = 0; i < 5; i++) {
    if (!current) return { type: null, content: {} };

    const type = getContentType(current);
    if (!type) return { type: null, content: {} };

    if (type === 'ephemeralMessage') {
      current = current.ephemeralMessage?.message;
      continue;
    }
    if (type === 'viewOnceMessage') {
      current = current.viewOnceMessage?.message;
      continue;
    }
    if (type === 'viewOnceMessageV2') {
      current = current.viewOnceMessageV2?.message;
      continue;
    }
    if (type === 'viewOnceMessageV2Extension') {
      current = current.viewOnceMessageV2Extension?.message;
      continue;
    }
    if (type === 'documentWithCaptionMessage') {
      current = current.documentWithCaptionMessage?.message;
      continue;
    }

    return { type, content: current[type] ?? {} };
  }

  return { type: null, content: {} };
}

function resolveMediaSource(ctx) {
  if (ctx.quoted?.isMedia) return 'quoted';
  if (ctx.msg?.isMedia) return 'current';
  return null;
}

function quotedText(ctx) {
  const direct = String(ctx.quoted?.text ?? '').trim();
  if (direct) return direct;

  const unwrapped = unwrapMessage(ctx.quoted?.message);
  const content = unwrapped.content ?? {};
  if (typeof content === 'string') return content.trim();
  return String(
    content.text ?? content.caption ?? content.conversation ?? ''
  ).trim();
}

async function loadMedia(ctx, source) {
  const isQuoted = source === 'quoted';
  const message = isQuoted ? ctx.quoted?.message : ctx.msg?.message;
  const fallbackType = isQuoted ? ctx.quoted?.type : ctx.msg?.type;
  const unwrapped = unwrapMessage(message);
  const type = unwrapped.type ?? fallbackType;
  const content = unwrapped.content ?? {};
  const kind = mediaKindFromType(type);

  if (!kind) {
    throw new CommandError('Tipe media ini belum didukung untuk filter.');
  }

  const declaredSize = Number(content?.fileLength ?? 0);
  if (declaredSize > FILTER_MEDIA_MAX_BYTES) {
    throw new CommandError(
      `Media terlalu besar (${formatBytes(declaredSize)}), maksimal ${formatBytes(FILTER_MEDIA_MAX_BYTES)}.`
    );
  }

  let buffer;
  try {
    buffer = isQuoted ? await ctx.quoted.download() : await ctx.downloadMedia();
  } catch (err) {
    logger.warn({ err }, 'Failed to download filter media');
    throw new CommandError('Gagal mengunduh media untuk filter.');
  }

  if (!buffer?.length) {
    throw new CommandError('Media tidak tersedia atau gagal diunduh.');
  }

  if (buffer.length > FILTER_MEDIA_MAX_BYTES) {
    throw new CommandError(
      `Media terlalu besar (${formatBytes(buffer.length)}), maksimal ${formatBytes(FILTER_MEDIA_MAX_BYTES)}.`
    );
  }

  return {
    kind,
    data: buffer,
    mimetype: content?.mimetype || FILTER_MEDIA_DEFAULT_MIMETYPE[kind],
    filename: content?.fileName ?? '',
    size: buffer.length,
    metadata: {
      ptt: Boolean(content?.ptt),
      seconds: Number(content?.seconds) || 0,
      isAnimated: Boolean(content?.isAnimated),
    },
  };
}

export async function addFilter(ctx, rawKeyword) {
  await assertCanManage(ctx);

  const keyword = normalizeFilterKeyword(rawKeyword);
  const mediaSource = resolveMediaSource(ctx);
  const media = mediaSource ? await loadMedia(ctx, mediaSource) : null;

  if (!media && !ctx.quoted) {
    throw new CommandError(
      'Reply pesan teks atau media yang mau dijadikan balasan filter.'
    );
  }

  const response = normalizeResponse(quotedText(ctx), {
    allowEmpty: Boolean(media),
  });

  const filter = await filterModel.add({
    groupJid: normalizeJid(ctx.jid),
    keyword,
    response,
    media,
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
    const response = String(match.response ?? '').trim();

    if (!match.media_kind) {
      if (!response) return false;
      await ctx.reply(response);
      return true;
    }

    const data = await filterModel.getMedia(match.id);
    if (!data?.length) {
      logger.warn(
        { jid: parsed.jid, keyword: match.keyword },
        'Filter media missing'
      );
      if (!response) return false;
      await ctx.reply(response);
      return true;
    }

    const sendTextSeparately =
      match.media_kind === 'sticker' ||
      match.media_kind === 'audio' ||
      response.length > FILTER_MEDIA_CAPTION_MAX_LENGTH;

    if (sendTextSeparately && response) await ctx.reply(response);

    await ctx.sendMedia(
      match.media_kind,
      data,
      sendTextSeparately ? '' : response,
      filterMediaOptions(match)
    );
    return true;
  } catch (err) {
    logger.warn({ err, jid: parsed.jid }, 'Filter trigger failed');
    return false;
  }
}
