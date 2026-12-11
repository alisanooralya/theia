import { truncate } from '#helpers/formatter.js';
import { normalizeJid } from '#helpers/identifier.js';
import SETTINGS from '#environment/settings.js';
import { NOTE_SCOPE } from './config/notes-config.js';

const MEDIA_ICONS = {
  image: '🖼️',
  video: '🎬',
  audio: '🎵',
  document: '📄',
  sticker: '🧩',
};

export function noteScopeLabel(ctx, scope, ownerJid) {
  const owner = normalizeJid(ownerJid);
  const sender = normalizeJid(ctx.sender);
  const currentGroup = ctx.isGroup ? normalizeJid(ctx.jid) : null;
  const shortOwner = owner?.split('@')[0] ?? ownerJid;

  if (scope === NOTE_SCOPE.PERSONAL) {
    return owner === sender
      ? 'catatan pribadi'
      : `catatan pribadi ${shortOwner}`;
  }

  return owner === currentGroup
    ? 'catatan grup ini'
    : `catatan grup ${ownerJid}`;
}

function previewContent(content) {
  const text = String(content ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return text ? truncate(text, 70) : '';
}

export function formatNoteLine(note) {
  const icon = note.media_kind ? MEDIA_ICONS[note.media_kind] ?? '📎' : '📝';
  const preview = previewContent(note.content);
  return `• \`${note.name}\` ${icon}${preview ? ` — ${preview}` : ''}`;
}

export function formatNoteNameLine(note) {
  return `• \`${note.name}\``;
}

function noteFooter() {
  return `💡 Buka catatan: \`${SETTINGS.prefix}get <nama>\` atau kirim \`#<nama>\``;
}

export function formatNotesList({
  ctx,
  scope,
  ownerJid,
  notes,
  total,
  keyword,
}) {
  const label = noteScopeLabel(ctx, scope, ownerJid);
  const title = keyword
    ? `Hasil pencarian "${keyword}"`
    : 'Daftar catatan';
  const heading = `📝 *${title}* — ${total}`;

  if (!notes.length) {
    const empty = keyword
      ? `Tidak ada catatan yang cocok di ${label}.`
      : `Belum ada catatan di ${label}.`;
    return `${heading}\n📍 ${label}\n\n${empty}`;
  }

  const lines = notes.map(keyword ? formatNoteLine : formatNoteNameLine);
  const hidden = total - notes.length;
  if (hidden > 0) {
    lines.push(`… dan ${hidden} catatan lainnya.`);
  }

  const footer = keyword ? [] : ['', noteFooter()];

  return [heading, `📍 ${label}`, '', ...lines, ...footer].join('\n');
}
