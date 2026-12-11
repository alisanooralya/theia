import { sql } from '#storage/connection.js';

function parseMetadata(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

function mapNote(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    media_size: Number(row.media_size ?? 0),
    media_metadata: parseMetadata(row.media_metadata),
  };
}

function likePattern(keyword) {
  const escaped = String(keyword).replace(/[!%_]/g, '!$&');
  return `%${escaped}%`;
}

class NoteModel {
  async save(
    { scope, ownerJid, name, content = '', media = null, createdBy = '' },
    client = sql
  ) {
    return client.begin(async (tx) => {
      const rows = await tx`
        INSERT INTO notes (
          scope, owner_jid, name, content, media_kind, media_mimetype,
          media_filename, media_metadata, media_size, created_by
        )
        VALUES (
          ${scope}, ${ownerJid}, ${name}, ${content}, ${media?.kind ?? null},
          ${media?.mimetype ?? ''}, ${media?.filename ?? ''},
          ${JSON.stringify(media?.metadata ?? {})}, ${media?.size ?? 0},
          ${createdBy}
        )
        ON CONFLICT (scope, owner_jid, name) DO UPDATE SET
          content = EXCLUDED.content,
          media_kind = EXCLUDED.media_kind,
          media_mimetype = EXCLUDED.media_mimetype,
          media_filename = EXCLUDED.media_filename,
          media_metadata = EXCLUDED.media_metadata,
          media_size = EXCLUDED.media_size,
          updated_at = (EXTRACT(EPOCH FROM NOW()))::BIGINT
        RETURNING *
      `;

      const note = mapNote(rows[0]);

      if (media?.data?.length) {
        await tx`
          INSERT INTO note_media (note_id, data)
          VALUES (${note.id}, ${media.data})
          ON CONFLICT (note_id) DO UPDATE SET data = EXCLUDED.data
        `;
      } else {
        await tx`DELETE FROM note_media WHERE note_id = ${note.id}`;
      }

      return note;
    });
  }

  async find(scope, ownerJid, name, client = sql) {
    const rows = await client`
      SELECT * FROM notes
      WHERE scope = ${scope} AND owner_jid = ${ownerJid} AND name = ${name}
    `;
    return mapNote(rows[0] ?? null);
  }

  async list(scope, ownerJid, { limit = 50, offset = 0 } = {}, client = sql) {
    const rows = await client`
      SELECT
        id, name, left(content, 200) AS content, media_kind, media_size,
        updated_at, COUNT(*) OVER()::int AS total_count
      FROM notes
      WHERE scope = ${scope} AND owner_jid = ${ownerJid}
      ORDER BY updated_at DESC, name ASC
      LIMIT ${limit} OFFSET ${offset}
    `;
    return {
      notes: rows.map(mapNote),
      total: Number(rows[0]?.total_count ?? 0),
    };
  }

  async search(
    scope,
    ownerJid,
    keyword,
    { limit = 25, offset = 0 } = {},
    client = sql
  ) {
    const pattern = likePattern(keyword);
    const rows = await client`
      SELECT
        id, name, left(content, 200) AS content, media_kind, media_size,
        updated_at, COUNT(*) OVER()::int AS total_count
      FROM notes
      WHERE scope = ${scope}
        AND owner_jid = ${ownerJid}
        AND (
          to_tsvector(
            'simple',
            coalesce(name, '') || ' ' || coalesce(content, '')
          ) @@ plainto_tsquery('simple', ${keyword})
          OR name ILIKE ${pattern} ESCAPE '!'
          OR content ILIKE ${pattern} ESCAPE '!'
        )
      ORDER BY updated_at DESC, name ASC
      LIMIT ${limit} OFFSET ${offset}
    `;
    return {
      notes: rows.map(mapNote),
      total: Number(rows[0]?.total_count ?? 0),
    };
  }

  async getMedia(noteId, client = sql) {
    const rows = await client`
      SELECT data FROM note_media WHERE note_id = ${noteId}
    `;
    if (!rows[0]?.data) return null;
    return Buffer.from(rows[0].data);
  }

  async remove(scope, ownerJid, name, client = sql) {
    const rows = await client`
      DELETE FROM notes
      WHERE scope = ${scope} AND owner_jid = ${ownerJid} AND name = ${name}
      RETURNING id
    `;
    return rows.length > 0;
  }

  async removeAll(scope, ownerJid, client = sql) {
    const result = await client`
      DELETE FROM notes
      WHERE scope = ${scope} AND owner_jid = ${ownerJid}
    `;
    return result.count ?? result.length;
  }

  async rename(scope, ownerJid, oldName, newName, client = sql) {
    const rows = await client`
      UPDATE notes
      SET name = ${newName},
          updated_at = (EXTRACT(EPOCH FROM NOW()))::BIGINT
      WHERE scope = ${scope} AND owner_jid = ${ownerJid} AND name = ${oldName}
      RETURNING *
    `;
    return mapNote(rows[0] ?? null);
  }
}

export const noteModel = new NoteModel();
