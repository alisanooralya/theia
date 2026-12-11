import { CommandError } from '#helpers/command-error.js';
import {
  MEDIA_KIND_BY_TYPE,
  NOTE_NAME_MAX_LENGTH,
  NOTE_NAME_PATTERN,
} from './config/notes-config.js';

export function normalizeNoteName(raw) {
  const name = String(raw ?? '')
    .trim()
    .toLowerCase();

  if (!name) {
    throw new CommandError('Nama catatan wajib diisi.');
  }
  if (name.length > NOTE_NAME_MAX_LENGTH) {
    throw new CommandError(
      `Nama catatan maksimal ${NOTE_NAME_MAX_LENGTH} karakter.`
    );
  }
  if (!NOTE_NAME_PATTERN.test(name)) {
    throw new CommandError(
      'Nama catatan hanya boleh berisi huruf, angka, garis bawah, dan tanda hubung (tanpa spasi).'
    );
  }

  return name;
}

export function mediaKindFromType(type) {
  return MEDIA_KIND_BY_TYPE[type] ?? null;
}

/**
 * Pisahkan flag scope dari argumen command.
 * Flag yang didukung: -p/--personal, -g/--group, -t/--target <jid>.
 */
export function parseNoteArgs(rawArgs = '') {
  const parts = String(rawArgs).trim().split(/\s+/).filter(Boolean);
  const tokens = [];
  let scopeHint = null;
  let target = null;

  for (let i = 0; i < parts.length; i++) {
    const token = parts[i];
    const lower = token.toLowerCase();

    if (lower === '--personal' || lower === '-p') {
      if (scopeHint && scopeHint !== 'personal') {
        throw new CommandError('Pilih salah satu: --personal atau --group.');
      }
      scopeHint = 'personal';
      continue;
    }

    if (lower === '--group' || lower === '-g') {
      if (scopeHint && scopeHint !== 'group') {
        throw new CommandError('Pilih salah satu: --personal atau --group.');
      }
      scopeHint = 'group';
      continue;
    }

    if (lower === '--target' || lower === '-t') {
      const value = parts[++i];
      if (!value) {
        throw new CommandError('Flag --target membutuhkan JID atau nomor.');
      }
      target = value;
      continue;
    }

    if (lower.startsWith('--target=')) {
      const value = token.slice('--target='.length).trim();
      if (!value) {
        throw new CommandError('Flag --target membutuhkan JID atau nomor.');
      }
      target = value;
      continue;
    }

    tokens.push(token);
  }

  if (target && scopeHint) {
    throw new CommandError(
      'Jangan gabungkan --target dengan --personal/--group; scope mengikuti JID target.'
    );
  }

  return { tokens, scopeHint, target };
}

/**
 * Deteksi pesan yang seluruh isinya berupa hashtag catatan, mis. `#rules`.
 * Mengembalikan nama catatan ternormalisasi atau null.
 */
export function parseNoteHashtag(rawText) {
  const text = String(rawText ?? '').trim();

  if (!text.startsWith('#')) return null;

  const name = text.slice(1).trim().toLowerCase();
  if (!name) return null;
  if (name.length > NOTE_NAME_MAX_LENGTH) return null;
  if (!NOTE_NAME_PATTERN.test(name)) return null;

  return name;
}

export function normalizeSearchKeyword(raw) {
  const keyword = String(raw ?? '').trim();
  if (!keyword) {
    throw new CommandError('Masukkan kata kunci pencarian.');
  }
  return keyword;
}
