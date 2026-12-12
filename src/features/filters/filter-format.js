import SETTINGS from '#environment/settings.js';
import { truncate } from '#helpers/formatter.js';
import { FILTER_LIST_LIMIT } from './config/filter-config.js';

function previewResponse(response) {
  return String(response ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatFilterList(filters) {
  const total = filters.length;
  const heading = `🧾 *Daftar Filter* — ${total}`;

  if (!total) {
    return `${heading}\n\nBelum ada filter di grup ini.`;
  }

  const shown = filters.slice(0, FILTER_LIST_LIMIT);
  const lines = shown.map(
    (filter) =>
      `• \`${filter.keyword}\` → ${truncate(previewResponse(filter.response), 60)}`
  );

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
