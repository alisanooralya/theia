import { sql } from '#storage/connection.js';
import { filterCache } from '#helpers/cache.js';

function mapFilter(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
  };
}

class FilterModel {
  async list(groupJid, client = sql) {
    const cached = filterCache.get(groupJid);
    if (cached) return cached;

    const rows = await client`
      SELECT id, keyword, response, created_by, created_at, updated_at
      FROM group_filters
      WHERE group_jid = ${groupJid}
      ORDER BY keyword ASC
    `;
    const filters = rows.map(mapFilter);
    filterCache.set(groupJid, filters);
    return filters;
  }

  async add(
    { groupJid, keyword, response, createdBy = '' },
    client = sql
  ) {
    const rows = await client`
      INSERT INTO group_filters (group_jid, keyword, response, created_by)
      VALUES (${groupJid}, ${keyword}, ${response}, ${createdBy})
      ON CONFLICT (group_jid, keyword) DO UPDATE SET
        response = EXCLUDED.response,
        updated_at = (EXTRACT(epoch FROM NOW()))::BIGINT
      RETURNING *
    `;

    filterCache.del(groupJid);
    return mapFilter(rows[0]);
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
