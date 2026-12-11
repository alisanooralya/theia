import { getContentType } from 'baileys';
import SETTINGS from '#environment/settings.js';
import { CommandError } from '#helpers/command-error.js';
import { logger } from '#helpers/logger.js';
import { formatBytes } from '#helpers/formatter.js';
import { normalizeJid, phoneToJid } from '#helpers/identifier.js';
import { isGroupAdmin, senderCandidates } from '#helpers/admin-check.js';
import { groupModel } from '#storage/models/index.js';
import {
  MEDIA_DEFAULT_MIMETYPE,
  NOTE_CONTENT_MAX_LENGTH,
  NOTE_LIST_LIMIT,
  NOTE_MEDIA_MAX_BYTES,
  NOTE_SCOPE,
  NOTE_SEARCH_LIMIT,
} from './config/notes-config.js';
import { noteModel } from './models/note.model.js';
import {
  mediaKindFromType,
  normalizeNoteName,
  normalizeSearchKeyword,
} from './notes-utils.js';

function normalizeTargetJid(raw) {
  const value = String(raw ?? '').trim();
  if (!value) {
    throw new CommandError('Target JID tidak boleh kosong.');
  }

  if (value.includes('@')) {
    const jid = normalizeJid(value);
    if (
      jid?.endsWith('@g.us') ||
      jid?.endsWith('@s.whatsapp.net') ||
      jid?.endsWith('@lid')
    ) {
      return jid;
    }
    throw new CommandError('Target harus JID grup, JID pengguna, atau nomor.');
  }

  if (/^\+?\d[\d\s-]{5,}$/.test(value)) return phoneToJid(value);
  throw new CommandError('Target harus JID grup, JID pengguna, atau nomor.');
}

function isSameUser(ctx, jid) {
  const target = normalizeJid(jid);
  return senderCandidates(ctx).includes(target);
}

export function resolveNoteScope(ctx, flags = {}) {
  if (flags.target) {
    if (!ctx.isOwner()) {
      throw new CommandError(
        'Hanya owner bot yang bisa memakai flag --target.'
      );
    }
    const ownerJid = normalizeTargetJid(flags.target);
    return {
      scope: ownerJid.endsWith('@g.us')
        ? NOTE_SCOPE.GROUP
        : NOTE_SCOPE.PERSONAL,
      ownerJid,
      targeted: true,
    };
  }

  if (flags.scopeHint === NOTE_SCOPE.PERSONAL) {
    return {
      scope: NOTE_SCOPE.PERSONAL,
      ownerJid: normalizeJid(ctx.sender),
      targeted: false,
    };
  }

  if (flags.scopeHint === NOTE_SCOPE.GROUP) {
    if (!ctx.isGroup) {
      throw new CommandError(
        'Scope grup hanya tersedia di dalam grup. Gunakan --target <jid grup> dari chat pribadi.'
      );
    }
    return {
      scope: NOTE_SCOPE.GROUP,
      ownerJid: normalizeJid(ctx.jid),
      targeted: false,
    };
  }

  if (ctx.isGroup) {
    return {
      scope: NOTE_SCOPE.GROUP,
      ownerJid: normalizeJid(ctx.jid),
      targeted: false,
    };
  }

  return {
    scope: NOTE_SCOPE.PERSONAL,
    ownerJid: normalizeJid(ctx.sender),
    targeted: false,
  };
}

export async function assertCanRead(ctx, scope, ownerJid) {
  if (ctx.isOwner()) return;

  if (scope === NOTE_SCOPE.PERSONAL) {
    if (isSameUser(ctx, ownerJid)) return;
    throw new CommandError('Catatan pribadi ini bukan milikmu.');
  }

  if (!ctx.isGroup || normalizeJid(ctx.jid) !== normalizeJid(ownerJid)) {
    throw new CommandError('Kamu tidak berada di grup pemilik catatan ini.');
  }

  const group = await groupModel.find(ownerJid);
  const allowMembers = Number(group?.notes_read ?? 1) === 1;
  if (allowMembers) return;

  if (await isGroupAdmin(ctx)) return;
  throw new CommandError(
    `Catatan grup ini hanya bisa dibaca admin. Admin bisa mengaktifkan akses dengan ${SETTINGS.prefix}groupset notes on.`
  );
}

export async function assertCanManage(ctx, scope, ownerJid) {
  if (ctx.isOwner()) return;

  if (scope === NOTE_SCOPE.PERSONAL) {
    if (isSameUser(ctx, ownerJid)) return;
    throw new CommandError('Kamu hanya bisa mengelola catatan pribadimu sendiri.');
  }

  if (!ctx.isGroup || normalizeJid(ctx.jid) !== normalizeJid(ownerJid)) {
    throw new CommandError('Kamu tidak berada di grup pemilik catatan ini.');
  }

  if (await isGroupAdmin(ctx)) return;
  throw new CommandError(
    'Hanya admin grup yang bisa mengelola catatan grup. Gunakan --personal untuk catatan pribadi.'
  );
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
    throw new CommandError('Tipe media ini belum didukung untuk catatan.');
  }

  const declaredSize = Number(content?.fileLength ?? 0);
  if (declaredSize > NOTE_MEDIA_MAX_BYTES) {
    throw new CommandError(
      `Media terlalu besar (${formatBytes(declaredSize)}), maksimal ${formatBytes(NOTE_MEDIA_MAX_BYTES)}.`
    );
  }

  let buffer;
  try {
    buffer = isQuoted ? await ctx.quoted.download() : await ctx.downloadMedia();
  } catch (err) {
    logger.warn({ err }, 'Failed to download note media');
    throw new CommandError('Gagal mengunduh media untuk catatan.');
  }

  if (!buffer?.length) {
    throw new CommandError('Media tidak tersedia atau gagal diunduh.');
  }

  if (buffer.length > NOTE_MEDIA_MAX_BYTES) {
    throw new CommandError(
      `Media terlalu besar (${formatBytes(buffer.length)}), maksimal ${formatBytes(NOTE_MEDIA_MAX_BYTES)}.`
    );
  }

  return {
    kind,
    data: buffer,
    mimetype: content?.mimetype || MEDIA_DEFAULT_MIMETYPE[kind],
    filename: content?.fileName ?? '',
    size: buffer.length,
    metadata: {
      ptt: Boolean(content?.ptt),
      seconds: Number(content?.seconds) || 0,
      isAnimated: Boolean(content?.isAnimated),
    },
  };
}

export async function saveNote(ctx, { rawName, content = '', flags = {} }) {
  const name = normalizeNoteName(rawName);
  const target = resolveNoteScope(ctx, flags);
  await assertCanManage(ctx, target.scope, target.ownerJid);

  let noteContent = String(content ?? '').trim();
  if (noteContent.length > NOTE_CONTENT_MAX_LENGTH) {
    throw new CommandError(
      `Isi catatan maksimal ${NOTE_CONTENT_MAX_LENGTH.toLocaleString()} karakter.`
    );
  }

  const mediaSource = resolveMediaSource(ctx);
  let media = null;

  if (!noteContent && mediaSource === 'quoted') {
    noteContent = quotedText(ctx);
  } else if (!noteContent && !mediaSource) {
    noteContent = quotedText(ctx);
  }

  if (noteContent.length > NOTE_CONTENT_MAX_LENGTH) {
    throw new CommandError(
      `Isi catatan maksimal ${NOTE_CONTENT_MAX_LENGTH.toLocaleString()} karakter.`
    );
  }

  if (mediaSource) {
    media = await loadMedia(ctx, mediaSource);
  }

  if (!noteContent && !media) {
    throw new CommandError(
      'Isi catatan kosong. Kirim teks, reply pesan, atau lampirkan media.'
    );
  }

  const note = await noteModel.save({
    scope: target.scope,
    ownerJid: target.ownerJid,
    name,
    content: noteContent,
    media,
    createdBy: normalizeJid(ctx.sender),
  });

  return { note, ...target };
}

export async function getNote(
  ctx,
  rawName,
  flags = {},
  { silentIfMissing = false } = {}
) {
  const name = normalizeNoteName(rawName);
  const target = resolveNoteScope(ctx, flags);
  await assertCanRead(ctx, target.scope, target.ownerJid);

  const note = await noteModel.find(target.scope, target.ownerJid, name);
  if (!note) {
    if (silentIfMissing) return null;
    throw new CommandError(`Catatan \`${name}\` tidak ditemukan.`);
  }

  if (note.media_kind) {
    const data = await noteModel.getMedia(note.id);
    if (!data) {
      throw new CommandError('Media catatan ini tidak ditemukan di database.');
    }
    note.data = data;
  }

  return { note, ...target };
}

export async function listNotes(ctx, flags = {}) {
  const target = resolveNoteScope(ctx, flags);
  await assertCanRead(ctx, target.scope, target.ownerJid);

  const result = await noteModel.list(target.scope, target.ownerJid, {
    limit: NOTE_LIST_LIMIT,
  });

  return { ...result, ...target };
}

export async function searchNotes(ctx, rawKeyword, flags = {}) {
  const keyword = normalizeSearchKeyword(rawKeyword);
  const target = resolveNoteScope(ctx, flags);
  await assertCanRead(ctx, target.scope, target.ownerJid);

  const result = await noteModel.search(target.scope, target.ownerJid, keyword, {
    limit: NOTE_SEARCH_LIMIT,
  });

  return { ...result, keyword, ...target };
}

export async function clearNote(ctx, rawName, flags = {}) {
  const name = normalizeNoteName(rawName);
  const target = resolveNoteScope(ctx, flags);
  await assertCanManage(ctx, target.scope, target.ownerJid);

  const removed = await noteModel.remove(
    target.scope,
    target.ownerJid,
    name
  );
  if (!removed) {
    throw new CommandError(`Catatan \`${name}\` tidak ditemukan.`);
  }

  return { name, ...target };
}

export async function clearAllNotes(ctx, flags = {}) {
  const target = resolveNoteScope(ctx, flags);
  await assertCanManage(ctx, target.scope, target.ownerJid);

  const count = await noteModel.removeAll(target.scope, target.ownerJid);
  return { count, ...target };
}

export async function renameNote(ctx, rawOldName, rawNewName, flags = {}) {
  const oldName = normalizeNoteName(rawOldName);
  const newName = normalizeNoteName(rawNewName);
  const target = resolveNoteScope(ctx, flags);
  await assertCanManage(ctx, target.scope, target.ownerJid);

  try {
    const note = await noteModel.rename(
      target.scope,
      target.ownerJid,
      oldName,
      newName
    );
    if (!note) {
      throw new CommandError(`Catatan \`${oldName}\` tidak ditemukan.`);
    }
    return { note, oldName, newName, ...target };
  } catch (err) {
    if (err?.code === '23505') {
      throw new CommandError(`Nama catatan \`${newName}\` sudah dipakai.`);
    }
    throw err;
  }
}

export function noteMediaOptions(note) {
  const options = {};
  if (note.media_mimetype) options.mimetype = note.media_mimetype;
  if (note.media_kind === 'document' && note.media_filename) {
    options.fileName = note.media_filename;
  }
  if (note.media_kind === 'audio' && note.media_metadata?.ptt) {
    options.ptt = true;
  }
  if (
    (note.media_kind === 'audio' || note.media_kind === 'video') &&
    note.media_metadata?.seconds
  ) {
    options.seconds = note.media_metadata.seconds;
  }
  if (note.media_kind === 'sticker' && note.media_metadata?.isAnimated) {
    options.isAnimated = true;
  }
  return options;
}
