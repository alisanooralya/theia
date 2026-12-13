import SETTINGS from '#environment/settings.js';
import { truncate } from '#helpers/formatter.js';
import { FILTER_LIST_LIMIT } from './config/filter-config.js';

const MEDIA_ICONS = {
  image: '🖼️',
  video: '🎬',
  audio: '🎵',
  document: '📄',
  sticker: '🧩',
};

function previewResponse(response) {
  return String(response ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatFilterLine(filter) {
  const icon = filter.media_kind ? MEDIA_ICONS[filter.media_kind] ?? '📎' : '';
  const preview = previewResponse(filter.response);
  const suffix = preview ? ` → ${truncate(preview, 60)}` : '';
  return `• \`${filter.keyword}\`${icon ? ` ${icon}` : ''}${suffix}`;
}

export function formatFilterList(filters) {
  const total = filters.length;
  const heading = `🧾 *Daftar Filter* — ${total}`;

  if (!total) {
    return `${heading}\n\nBelum ada filter di grup ini.`;
  }

  const shown = filters.slice(0, FILTER_LIST_LIMIT);
  const lines = shown.map(formatFilterLine);

  const hidden = total - shown.length;
  if (hidden > 0) {
    lines.push(`… dan ${hidden} filter lainnya.`);
  }

  return [
    heading,
    '',
    ...lines,
    '',
    `💡 Hapus filter: \`${SETTINGS.prefix}stop <kata>\``,
  ].join('\n');
}
