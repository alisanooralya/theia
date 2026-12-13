import { CommandError } from '#helpers/command-error.js';
import {
  FILTER_KEYWORD_MAX_LENGTH,
  FILTER_MEDIA_KIND_BY_TYPE,
} from './config/filter-config.js';

export function normalizeFilterKeyword(raw) {
  const keyword = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

  if (!keyword) {
    throw new CommandError('Kata filter wajib diisi.');
  }
  if (keyword.length > FILTER_KEYWORD_MAX_LENGTH) {
    throw new CommandError(
      `Kata filter maksimal ${FILTER_KEYWORD_MAX_LENGTH} karakter.`
    );
  }
  if (/[\u0000-\u001f\u007f]/.test(keyword)) {
    throw new CommandError('Kata filter tidak boleh berisi karakter kontrol.');
  }

  return keyword;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Cocokkan kata/frasa filter sebagai kata utuh, tidak peka huruf besar kecil.
 * Contoh: filter `spam` cocok dengan "jangan spam!" tapi tidak "spammer".
 * Spasi pada frasa dianggap satu atau lebih whitespace.
 */
export function buildFilterMatcher(keyword) {
  const pattern = escapeRegex(keyword).replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}_])${pattern}(?![\\p{L}\\p{N}_])`, 'iu');
}

export function findMatchingFilter(filters, text) {
  const message = String(text ?? '');
  if (!message.trim()) return null;

  let best = null;

  for (const filter of filters ?? []) {
    const keyword = String(filter?.keyword ?? '').trim();
    if (!keyword) continue;
    if (!buildFilterMatcher(keyword).test(message)) continue;
    if (!best || keyword.length > best.keyword.length) best = filter;
  }

  return best;
}

export function mediaKindFromType(type) {
  return FILTER_MEDIA_KIND_BY_TYPE[type] ?? null;
}

/**
 * Opsi pengiriman media yang disimpan pada filter, mengikuti pola notes.
 */
export function filterMediaOptions(filter) {
  const options = {};
  const kind = filter?.media_kind;
  if (!kind) return options;

  if (filter?.media_mimetype) options.mimetype = filter.media_mimetype;
  if (kind === 'document' && filter?.media_filename) {
    options.fileName = filter.media_filename;
  }
  if (kind === 'audio' && filter?.media_metadata?.ptt) {
    options.ptt = true;
  }
  if (
    (kind === 'audio' || kind === 'video') &&
    filter?.media_metadata?.seconds
  ) {
    options.seconds = filter.media_metadata.seconds;
  }
  if (kind === 'sticker' && filter?.media_metadata?.isAnimated) {
    options.isAnimated = true;
  }
  return options;
}
