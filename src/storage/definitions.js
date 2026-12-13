import { sql } from './connection.js';
import { logger } from '#helpers/logger.js';

const STATIC_SCHEMA = [
  `
  CREATE TABLE IF NOT EXISTS users (
    jid         TEXT    PRIMARY KEY,
    pn          TEXT    UNIQUE,
    push_name   TEXT    NOT NULL DEFAULT '',
    banned      INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS groups (
    jid         TEXT    PRIMARY KEY,
    name        TEXT    NOT NULL DEFAULT '',
    welcome     INTEGER NOT NULL DEFAULT 0,
    mute        INTEGER NOT NULL DEFAULT 0,
    antitoxic   INTEGER NOT NULL DEFAULT 0,
    greeting    INTEGER NOT NULL DEFAULT 1,
    openclose   INTEGER NOT NULL DEFAULT 0,
    notes_read  INTEGER NOT NULL DEFAULT 1,
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS cooldowns (
    key         TEXT    PRIMARY KEY,
    expires_at  INTEGER NOT NULL
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS bot_state (
    key         TEXT    PRIMARY KEY,
    value       TEXT    NOT NULL DEFAULT '',
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS warns (
    id          BIGSERIAL PRIMARY KEY,
    jid         TEXT    NOT NULL,
    group_jid   TEXT    NOT NULL,
    reason      TEXT    NOT NULL DEFAULT '',
    damage      INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS rpg_players (
    user_id     TEXT    PRIMARY KEY REFERENCES users(jid) ON DELETE CASCADE,
    level       INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
    exp         INTEGER NOT NULL DEFAULT 0 CHECK (exp >= 0),
    max_hp      INTEGER NOT NULL DEFAULT 100 CHECK (max_hp > 0),
    current_hp  INTEGER NOT NULL DEFAULT 100 CHECK (current_hp >= 0),
    atk         INTEGER NOT NULL DEFAULT 10 CHECK (atk >= 0),
    def         INTEGER NOT NULL DEFAULT 5 CHECK (def >= 0),
    crit_rate   DOUBLE PRECISION NOT NULL DEFAULT 0.25 CHECK (crit_rate >= 0),
    crit_dmg    DOUBLE PRECISION NOT NULL DEFAULT 1.3 CHECK (crit_dmg >= 0),
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `CREATE INDEX IF NOT EXISTS idx_cooldowns_expires    ON cooldowns(expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_warns_jid            ON warns(jid, group_jid)`,

  `
  CREATE TABLE IF NOT EXISTS rpg_main_cards (
    user_id     TEXT    NOT NULL REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    card_id     TEXT    NOT NULL,
    level       INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100),
    equipped    INTEGER NOT NULL DEFAULT 0 CHECK (equipped IN (0, 1)),
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    UNIQUE(user_id, card_id)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS rpg_sign_cards (
    user_id     TEXT    NOT NULL REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    card_id     TEXT    NOT NULL,
    level       INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 50),
    equipped    INTEGER NOT NULL DEFAULT 0 CHECK (equipped IN (0, 1)),
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    UNIQUE(user_id, card_id)
  )
  `,

  `CREATE UNIQUE INDEX IF NOT EXISTS uq_rpg_main_cards_equipped ON rpg_main_cards(user_id) WHERE equipped = 1`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_rpg_sign_cards_equipped ON rpg_sign_cards(user_id) WHERE equipped = 1`,

  `ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_streak INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_daily INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS prison_until INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_bounty INTEGER NOT NULL DEFAULT 0`,

  `
  CREATE TABLE IF NOT EXISTS rpg_wallets (
    user_id     TEXT    PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    coin        INTEGER NOT NULL DEFAULT 0 CHECK (coin >= 0),
    bank        INTEGER NOT NULL DEFAULT 0 CHECK (bank >= 0),
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,
  `ALTER TABLE rpg_wallets ADD COLUMN IF NOT EXISTS bank INTEGER NOT NULL DEFAULT 0`,

  `
  CREATE TABLE IF NOT EXISTS rpg_inventory (
    user_id     TEXT    NOT NULL REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    item_id     TEXT    NOT NULL CHECK (item_id <> ''),
    quantity    INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    UNIQUE(user_id, item_id)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS rpg_gacha_requests (
    request_key TEXT    PRIMARY KEY,
    user_id     TEXT    NOT NULL REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    results     TEXT    NOT NULL DEFAULT '[]',
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS rpg_gacha_pity (
    user_id     TEXT    PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    pity_count  INTEGER NOT NULL DEFAULT 0 CHECK (pity_count >= 0),
    force_new   INTEGER NOT NULL DEFAULT 0 CHECK (force_new IN (0, 1)),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS rpg_domain_runs (
    request_key TEXT    PRIMARY KEY,
    user_id     TEXT    NOT NULL REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    difficulty  TEXT    NOT NULL,
    status      TEXT    NOT NULL DEFAULT 'RUNNING',
    rewards     TEXT    NOT NULL DEFAULT '{}',
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS market_commodities (
    id            TEXT    PRIMARY KEY,
    price         BIGINT  NOT NULL DEFAULT 0,
    prev_price    BIGINT  NOT NULL DEFAULT 0,
    phase         TEXT    NOT NULL DEFAULT 'normal',
    phase_ticks   INTEGER NOT NULL DEFAULT 0,
    momentum      REAL    NOT NULL DEFAULT 0,
    event_id      TEXT    NOT NULL DEFAULT '',
    event_ticks   INTEGER NOT NULL DEFAULT 0,
    updated_at    BIGINT  NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS market_state (
    id            SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    tick          BIGINT  NOT NULL DEFAULT 0,
    bucket        BIGINT  NOT NULL DEFAULT 0,
    last_tick_at  BIGINT  NOT NULL DEFAULT 0
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS market_history (
    id            BIGSERIAL PRIMARY KEY,
    commodity_id  TEXT    NOT NULL REFERENCES market_commodities(id) ON DELETE CASCADE,
    price         BIGINT  NOT NULL,
    tick          BIGINT  NOT NULL DEFAULT 0,
    created_at    BIGINT  NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS market_portfolio (
    jid           TEXT    NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
    commodity_id  TEXT    NOT NULL REFERENCES market_commodities(id) ON DELETE CASCADE,
    quantity      BIGINT  NOT NULL DEFAULT 0,
    total_cost    BIGINT  NOT NULL DEFAULT 0,
    realized_pl   BIGINT  NOT NULL DEFAULT 0,
    updated_at    BIGINT  NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    PRIMARY KEY (jid, commodity_id),
    CONSTRAINT market_portfolio_qty_positive CHECK (quantity >= 0),
    CONSTRAINT market_portfolio_cost_positive CHECK (total_cost >= 0)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS market_trades (
    id            BIGSERIAL PRIMARY KEY,
    jid           TEXT    NOT NULL,
    commodity_id  TEXT    NOT NULL,
    side          TEXT    NOT NULL,
    quantity      BIGINT  NOT NULL,
    unit_price    BIGINT  NOT NULL,
    total         BIGINT  NOT NULL,
    profit        BIGINT  NOT NULL DEFAULT 0,
    created_at    BIGINT  NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `CREATE INDEX IF NOT EXISTS idx_market_history_commodity ON market_history(commodity_id, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_market_portfolio_jid ON market_portfolio(jid)`,
  `CREATE INDEX IF NOT EXISTS idx_market_trades_jid ON market_trades(jid, id DESC)`,

  `
  CREATE TABLE IF NOT EXISTS market_news (
    id            BIGSERIAL PRIMARY KEY,
    news_key      TEXT    NOT NULL UNIQUE,
    type          TEXT    NOT NULL,
    template_id   TEXT    NOT NULL DEFAULT '',
    title         TEXT    NOT NULL DEFAULT '',
    message       TEXT    NOT NULL,
    affected_commodities TEXT NOT NULL DEFAULT '',
    hidden_outcome TEXT   NOT NULL,
    hidden_impact TEXT    NOT NULL DEFAULT '{}',
    status        TEXT    NOT NULL DEFAULT 'ACTIVE',
    announce_status TEXT  NOT NULL DEFAULT 'PENDING',
    start_tick    BIGINT  NOT NULL DEFAULT 0,
    expire_tick   BIGINT  NOT NULL DEFAULT 0,
    announced_at  BIGINT  NOT NULL DEFAULT 0,
    created_at    BIGINT  NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    expires_at    BIGINT  NOT NULL DEFAULT 0
  )
  `,

  `CREATE INDEX IF NOT EXISTS idx_market_news_status ON market_news(status, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_market_news_announce ON market_news(announce_status, id)`,
  `CREATE INDEX IF NOT EXISTS idx_market_news_type_tick ON market_news(type, start_tick DESC)`,

  `ALTER TABLE groups ADD COLUMN IF NOT EXISTS news INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE groups ADD COLUMN IF NOT EXISTS notes_read INTEGER NOT NULL DEFAULT 1`,

  `
  CREATE TABLE IF NOT EXISTS farm_plots (
    user_id     TEXT    PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    crop_id     TEXT    NOT NULL DEFAULT '',
    quantity    INTEGER NOT NULL DEFAULT 0,
    planted_at  BIGINT  NOT NULL DEFAULT 0,
    mature_at   BIGINT  NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS orbital_progress (
    user_id           TEXT    PRIMARY KEY REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    floor             INTEGER NOT NULL DEFAULT 1,
    signal            INTEGER NOT NULL DEFAULT 100,
    signal_updated_at BIGINT  NOT NULL DEFAULT 0,
    created_at        INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at        INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS work_sessions (
    jid         TEXT    PRIMARY KEY REFERENCES users(jid) ON DELETE CASCADE,
    job         TEXT    NOT NULL,
    status      TEXT    NOT NULL DEFAULT 'active',
    reward_coin INTEGER NOT NULL DEFAULT 0,
    reward_exp  INTEGER NOT NULL DEFAULT 0,
    started_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    ends_at     INTEGER NOT NULL DEFAULT 0,
    claimed_at  INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS expeditions (
    jid         TEXT    PRIMARY KEY REFERENCES users(jid) ON DELETE CASCADE,
    type        TEXT    NOT NULL,
    duration    TEXT    NOT NULL,
    status      TEXT    NOT NULL DEFAULT 'active',
    reward_coin INTEGER NOT NULL DEFAULT 0,
    reward_exp  INTEGER NOT NULL DEFAULT 0,
    started_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    ends_at     INTEGER NOT NULL DEFAULT 0,
    claimed_at  INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS rpg_pvp_sessions (
    id            TEXT    PRIMARY KEY,
    challenger    TEXT    NOT NULL REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    target        TEXT    NOT NULL REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    status        TEXT    NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','accepted','running','finished','cancelled','expired')),
    confirm_msg_id TEXT   UNIQUE,
    result        TEXT    NOT NULL DEFAULT '{}',
    expires_at    INTEGER NOT NULL DEFAULT 0,
    started_at    INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at    INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `CREATE UNIQUE INDEX IF NOT EXISTS uq_pvp_pending_challenger ON rpg_pvp_sessions(challenger) WHERE status IN ('pending','accepted','running')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_pvp_pending_target ON rpg_pvp_sessions(target) WHERE status IN ('pending','accepted','running')`,

  `ALTER TABLE rpg_pvp_sessions ALTER COLUMN confirm_msg_id DROP DEFAULT`,
  `ALTER TABLE rpg_pvp_sessions ALTER COLUMN confirm_msg_id DROP NOT NULL`,
  `ALTER TABLE rpg_players ADD COLUMN IF NOT EXISTS pvp_wins INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE rpg_players ADD COLUMN IF NOT EXISTS pvp_losses INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE rpg_players ADD COLUMN IF NOT EXISTS pvp_win_streak INTEGER NOT NULL DEFAULT 0`,

  `
  CREATE TABLE IF NOT EXISTS redeem_codes (
    code        TEXT    PRIMARY KEY,
    amount      INTEGER NOT NULL CHECK (amount > 0),
    expires_at  BIGINT  NOT NULL,
    created_at  INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS redeem_code_users (
    id        BIGSERIAL PRIMARY KEY,
    code      TEXT    NOT NULL REFERENCES redeem_codes(code) ON DELETE CASCADE,
    jid       TEXT    NOT NULL,
    used_at   INTEGER NOT NULL,
    UNIQUE(code, jid)
  )
  `,

  `CREATE INDEX IF NOT EXISTS idx_redeem_code_users_code ON redeem_code_users(code)`,
  `CREATE INDEX IF NOT EXISTS idx_redeem_code_users_jid ON redeem_code_users(jid)`,

  `
  CREATE TABLE IF NOT EXISTS crime_bounties (
    id              BIGSERIAL PRIMARY KEY,
    owner_id        TEXT    NOT NULL REFERENCES users(jid) ON DELETE CASCADE,
    crime_id        TEXT    NOT NULL DEFAULT '',
    crime_name      TEXT    NOT NULL DEFAULT '',
    coin_reward     INTEGER NOT NULL CHECK (coin_reward > 0),
    bounty_percent  DOUBLE PRECISION NOT NULL CHECK (bounty_percent >= 0),
    bounty_coin     INTEGER NOT NULL CHECK (bounty_coin > 0),
    snapshot        TEXT    NOT NULL DEFAULT '{}',
    status          TEXT    NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active','claimed','expired')),
    claimed_by      TEXT,
    claimed_at      BIGINT  NOT NULL DEFAULT 0,
    created_at      BIGINT  NOT NULL DEFAULT 0,
    expires_at      BIGINT  NOT NULL DEFAULT 0,
    updated_at      INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS rpg_imperium_runs (
    id            TEXT    PRIMARY KEY,
    user_id       TEXT    NOT NULL REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    week_index    BIGINT  NOT NULL,
    difficulty    INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
    chamber       INTEGER NOT NULL DEFAULT 1 CHECK (chamber BETWEEN 1 AND 3),
    status        TEXT    NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active','won','lost','abandoned')),
    payload       TEXT    NOT NULL DEFAULT '{}',
    expires_at    INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at    INTEGER NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `CREATE INDEX IF NOT EXISTS idx_imperium_runs_user ON rpg_imperium_runs(user_id, status, created_at DESC)`,

  `
  CREATE TABLE IF NOT EXISTS rpg_imperium_progress (
    user_id       TEXT    NOT NULL REFERENCES rpg_players(user_id) ON DELETE CASCADE,
    week_index    BIGINT  NOT NULL,
    difficulty    INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
    clears        INTEGER NOT NULL DEFAULT 1 CHECK (clears >= 1),
    rewards       TEXT    NOT NULL DEFAULT '{}',
    cleared_at    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, week_index, difficulty)
  )
  `,

  `CREATE INDEX IF NOT EXISTS idx_imperium_progress_week ON rpg_imperium_progress(week_index, user_id)`,

  `CREATE UNIQUE INDEX IF NOT EXISTS uq_crime_bounties_active_owner ON crime_bounties(owner_id) WHERE status = 'active'`,
  `CREATE INDEX IF NOT EXISTS idx_crime_bounties_status_expires ON crime_bounties(status, expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_crime_bounties_active_coin ON crime_bounties(bounty_coin DESC) WHERE status = 'active'`,

  `
  CREATE TABLE IF NOT EXISTS notes (
    id             BIGSERIAL PRIMARY KEY,
    scope          TEXT    NOT NULL CHECK (scope IN ('group', 'personal')),
    owner_jid      TEXT    NOT NULL CHECK (owner_jid <> ''),
    name           TEXT    NOT NULL CHECK (name <> ''),
    content        TEXT    NOT NULL DEFAULT '',
    media_kind     TEXT    CHECK (media_kind IN ('image', 'video', 'audio', 'document', 'sticker')),
    media_mimetype TEXT    NOT NULL DEFAULT '',
    media_filename TEXT    NOT NULL DEFAULT '',
    media_metadata TEXT    NOT NULL DEFAULT '{}',
    media_size     BIGINT  NOT NULL DEFAULT 0 CHECK (media_size >= 0),
    created_by     TEXT    NOT NULL DEFAULT '',
    created_at     BIGINT  NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at     BIGINT  NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    CONSTRAINT notes_scope_owner_name_key UNIQUE (scope, owner_jid, name)
  )
  `,

  `
  CREATE TABLE IF NOT EXISTS note_media (
    note_id     BIGINT PRIMARY KEY REFERENCES notes(id) ON DELETE CASCADE,
    data        BYTEA  NOT NULL,
    created_at  BIGINT NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,

  `CREATE INDEX IF NOT EXISTS idx_notes_scope_owner_updated ON notes(scope, owner_jid, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_notes_search_fts ON notes USING GIN (to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(content, '')))`,

  `
  CREATE TABLE IF NOT EXISTS group_filters (
    id              BIGSERIAL PRIMARY KEY,
    group_jid       TEXT    NOT NULL CHECK (group_jid <> ''),
    keyword         TEXT    NOT NULL CHECK (keyword <> '' AND char_length(keyword) <= 100),
    response        TEXT    NOT NULL DEFAULT '',
    media_kind      TEXT    CHECK (media_kind IN ('image', 'video', 'audio', 'document', 'sticker')),
    media_mimetype  TEXT    NOT NULL DEFAULT '',
    media_filename  TEXT    NOT NULL DEFAULT '',
    media_metadata  TEXT    NOT NULL DEFAULT '{}',
    media_size      BIGINT  NOT NULL DEFAULT 0 CHECK (media_size >= 0),
    created_by      TEXT    NOT NULL DEFAULT '',
    created_at      BIGINT  NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    updated_at      BIGINT  NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT),
    CONSTRAINT group_filters_group_keyword_key UNIQUE (group_jid, keyword),
    CONSTRAINT group_filters_response_check CHECK (response <> '' OR media_kind IS NOT NULL)
  )
  `,

  `CREATE INDEX IF NOT EXISTS idx_group_filters_group ON group_filters(group_jid)`,

  `ALTER TABLE group_filters ADD COLUMN IF NOT EXISTS media_kind TEXT`,
  `ALTER TABLE group_filters ADD COLUMN IF NOT EXISTS media_mimetype TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE group_filters ADD COLUMN IF NOT EXISTS media_filename TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE group_filters ADD COLUMN IF NOT EXISTS media_metadata TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE group_filters ADD COLUMN IF NOT EXISTS media_size BIGINT NOT NULL DEFAULT 0`,
  `ALTER TABLE group_filters DROP CONSTRAINT IF EXISTS group_filters_media_kind_check`,
  `ALTER TABLE group_filters ADD CONSTRAINT group_filters_media_kind_check CHECK (media_kind IN ('image', 'video', 'audio', 'document', 'sticker'))`,
  `ALTER TABLE group_filters DROP CONSTRAINT IF EXISTS group_filters_response_check`,
  `ALTER TABLE group_filters ADD CONSTRAINT group_filters_response_check CHECK (response <> '' OR media_kind IS NOT NULL)`,

  `
  CREATE TABLE IF NOT EXISTS group_filter_media (
    filter_id   BIGINT PRIMARY KEY REFERENCES group_filters(id) ON DELETE CASCADE,
    data        BYTEA  NOT NULL,
    created_at  BIGINT NOT NULL DEFAULT (EXTRACT(epoch FROM NOW())::BIGINT)
  )
  `,
];

export async function createSchema() {
  for (const stmt of STATIC_SCHEMA) {
    await sql.unsafe(stmt);
  }
  logger.info('Schema ready');
}

export { STATIC_SCHEMA };
