import { sql } from '#storage/connection.js';
import { filterCache } from '#helpers/cache.js';

function parseMetadata(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

function mapFilter(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    media_size: Number(row.media_size ?? 0),
    media_metadata: parseMetadata(row.media_metadata),
  };
}

class FilterModel {
  async list(groupJid, client = sql) {
    const cached = filterCache.get(groupJid);
    if (cached) return cached;

    const rows = await client`
      SELECT
        id, keyword, response, media_kind, media_mimetype, media_filename,
        media_metadata, media_size, created_by, created_at, updated_at
      FROM group_filters
      WHERE group_jid = ${groupJid}
      ORDER BY keyword ASC
    `;
    const filters = rows.map(mapFilter);
    filterCache.set(groupJid, filters);
    return filters;
  }

  async add(
    { groupJid, keyword, response = '', media = null, createdBy = '' },
    client = sql
  ) {
    return client.begin(async (tx) => {
      const rows = await tx`
        INSERT INTO group_filters (
          group_jid, keyword, response, media_kind, media_mimetype,
          media_filename, media_metadata, media_size, created_by
        )
        VALUES (
          ${groupJid}, ${keyword}, ${response}, ${media?.kind ?? null},
          ${media?.mimetype ?? ''}, ${media?.filename ?? ''},
          ${JSON.stringify(media?.metadata ?? {})}, ${media?.size ?? 0},
          ${createdBy}
        )
        ON CONFLICT (group_jid, keyword) DO UPDATE SET
          response = EXCLUDED.response,
          media_kind = EXCLUDED.media_kind,
          media_mimetype = EXCLUDED.media_mimetype,
          media_filename = EXCLUDED.media_filename,
          media_metadata = EXCLUDED.media_metadata,
          media_size = EXCLUDED.media_size,
          updated_at = (EXTRACT(epoch FROM NOW()))::BIGINT
        RETURNING *
      `;

      const filter = mapFilter(rows[0]);

      if (media?.data?.length) {
        await tx`
          INSERT INTO group_filter_media (filter_id, data)
          VALUES (${filter.id}, ${media.data})
          ON CONFLICT (filter_id) DO UPDATE SET data = EXCLUDED.data
        `;
      } else {
        await tx`DELETE FROM group_filter_media WHERE filter_id = ${filter.id}`;
      }

      filterCache.del(groupJid);
      return filter;
    });
  }

  async getMedia(filterId, client = sql) {
    const rows = await client`
      SELECT data FROM group_filter_media WHERE filter_id = ${filterId}
    `;
    if (!rows[0]?.data) return null;
    return Buffer.from(rows[0].data);
  }

  async remove(groupJid, keyword, client = sql) {
    const rows = await client`
      DELETE FROM group_filters
      WHERE group_jid = ${groupJid} AND keyword = ${keyword}
      RETURNING id
    `;

    filterCache.del(groupJid);
    return rows.length > 0;
  }
}

export const filterModel = new FilterModel();
