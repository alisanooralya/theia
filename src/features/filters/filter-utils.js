import { CommandError } from '#helpers/command-error.js';
import { FILTER_KEYWORD_MAX_LENGTH } from './config/filter-config.js';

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
 */
export function buildFilterMatcher(keyword) {
  const pattern = escapeRegex(keyword);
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
