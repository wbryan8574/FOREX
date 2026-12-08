-- FOREX AI MT4 read-only bridge schema for Neon PostgreSQL.
-- Applied to project forex-ai-mt4, database forex_ai_mt4, schema forex_private.
-- User ownership is enforced by foreign keys to Neon Managed Better Auth's neon_auth.user table.

CREATE SCHEMA IF NOT EXISTS forex_private;
REVOKE ALL ON SCHEMA forex_private FROM PUBLIC;

CREATE TABLE IF NOT EXISTS forex_private.mt4_pairing_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_hash text NOT NULL UNIQUE,
  user_id uuid NOT NULL,
  platform text NOT NULL DEFAULT 'MT4' CHECK (platform = 'MT4'),
  terminal_label text NOT NULL CHECK (char_length(terminal_label) BETWEEN 1 AND 80),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at),
  CONSTRAINT mt4_pairing_challenges_user_fk FOREIGN KEY (user_id) REFERENCES neon_auth."user"(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS mt4_pairing_challenges_user_created_idx
  ON forex_private.mt4_pairing_challenges (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS forex_private.mt4_terminals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  platform text NOT NULL DEFAULT 'MT4' CHECK (platform = 'MT4'),
  terminal_label text NOT NULL CHECK (char_length(terminal_label) BETWEEN 1 AND 80),
  broker_company text NOT NULL CHECK (char_length(broker_company) BETWEEN 1 AND 120),
  server_name text NOT NULL CHECK (char_length(server_name) BETWEEN 1 AND 160),
  account_number text NOT NULL CHECK (char_length(account_number) BETWEEN 1 AND 32),
  account_currency text NOT NULL CHECK (account_currency ~ '^[A-Z]{3,8}$'),
  credential_hash text NOT NULL UNIQUE,
  credential_created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform, broker_company, server_name, account_number),
  CONSTRAINT mt4_terminals_user_fk FOREIGN KEY (user_id) REFERENCES neon_auth."user"(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS mt4_terminals_user_created_idx
  ON forex_private.mt4_terminals (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS forex_private.mt4_snapshots (
  id bigserial PRIMARY KEY,
  terminal_id uuid NOT NULL REFERENCES forex_private.mt4_terminals(id) ON DELETE CASCADE,
  received_at timestamptz NOT NULL DEFAULT now(),
  terminal_time timestamptz,
  connection_state boolean NOT NULL,
  trade_allowed boolean NOT NULL,
  expert_enabled boolean NOT NULL,
  balance numeric(20,8) NOT NULL CHECK (balance >= 0),
  equity numeric(20,8) NOT NULL CHECK (equity >= 0),
  margin numeric(20,8) NOT NULL CHECK (margin >= 0),
  free_margin numeric(20,8) NOT NULL CHECK (free_margin >= 0),
  margin_level numeric(20,8),
  positions_json jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(positions_json) = 'array'),
  symbol_metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(symbol_metadata_json) = 'object')
);
CREATE INDEX IF NOT EXISTS mt4_snapshots_terminal_received_idx
  ON forex_private.mt4_snapshots (terminal_id, received_at DESC);

CREATE TABLE IF NOT EXISTS forex_private.mt4_request_nonces (
  id bigserial PRIMARY KEY,
  terminal_id uuid NOT NULL REFERENCES forex_private.mt4_terminals(id) ON DELETE CASCADE,
  request_id text NOT NULL CHECK (char_length(request_id) BETWEEN 16 AND 128),
  request_timestamp timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (terminal_id, request_id)
);
CREATE INDEX IF NOT EXISTS mt4_request_nonces_expiry_idx
  ON forex_private.mt4_request_nonces (expires_at);

CREATE TABLE IF NOT EXISTS forex_private.mt4_audit_events (
  id bigserial PRIMARY KEY,
  actor_user_id uuid,
  terminal_id uuid REFERENCES forex_private.mt4_terminals(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (char_length(event_type) BETWEEN 1 AND 64),
  outcome text NOT NULL CHECK (outcome IN ('accepted','rejected','revoked','paired','error')),
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata_json) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mt4_audit_events_actor_user_fk FOREIGN KEY (actor_user_id) REFERENCES neon_auth."user"(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS mt4_audit_events_terminal_created_idx
  ON forex_private.mt4_audit_events (terminal_id, created_at DESC);

REVOKE ALL ON ALL TABLES IN SCHEMA forex_private FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA forex_private FROM PUBLIC;


-- Phase 3: separately scoped, explicitly approved trade instructions.
-- This queue is server-gated by MT4_EXECUTION_ENABLED and ECONOMIC_CALENDAR_VERIFIED.
CREATE TABLE IF NOT EXISTS forex_private.mt4_trade_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  terminal_id uuid NOT NULL REFERENCES forex_private.mt4_terminals(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  symbol text NOT NULL CHECK (char_length(symbol) BETWEEN 3 AND 32),
  side text NOT NULL CHECK (side IN ('BUY','SELL')),
  order_type text NOT NULL DEFAULT 'MARKET' CHECK (order_type = 'MARKET'),
  lots numeric(12,4) NOT NULL CHECK (lots > 0),
  stop_loss numeric(20,10) NOT NULL CHECK (stop_loss > 0),
  take_profit numeric(20,10) NOT NULL CHECK (take_profit > 0),
  max_entry_price numeric(20,10) NOT NULL CHECK (max_entry_price > 0),
  planned_risk_cash numeric(20,8) NOT NULL CHECK (planned_risk_cash > 0),
  equity_at_approval numeric(20,8) NOT NULL CHECK (equity_at_approval > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','leased','executed','rejected','expired')),
  expires_at timestamptz NOT NULL,
  leased_at timestamptz,
  completed_at timestamptz,
  broker_ticket bigint,
  result_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mt4_trade_commands_terminal_status_created_idx
  ON forex_private.mt4_trade_commands (terminal_id,status,created_at);
CREATE INDEX IF NOT EXISTS mt4_trade_commands_user_created_idx
  ON forex_private.mt4_trade_commands (created_by,created_at DESC);
REVOKE ALL ON forex_private.mt4_trade_commands FROM PUBLIC;
