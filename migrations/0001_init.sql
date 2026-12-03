CREATE TABLE users (
  id TEXT PRIMARY KEY,
  phone TEXT UNIQUE NOT NULL,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  balance_cents INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 1,
  daily_limit_cents INTEGER NOT NULL DEFAULT 500000,
  self_excluded_until INTEGER,
  fail_count INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  age_confirmed_at INTEGER NOT NULL,
  last_topup_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE rounds (
  round_id INTEGER PRIMARY KEY,
  season INTEGER NOT NULL,
  week INTEGER NOT NULL,
  commit_hash TEXT NOT NULL,
  seed TEXT NOT NULL,
  results_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  settled_at INTEGER
);
CREATE TABLE bets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  round_id INTEGER NOT NULL,
  stake_cents INTEGER NOT NULL,
  total_odds REAL NOT NULL,
  status TEXT NOT NULL,
  payout_cents INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  settled_at INTEGER
);
CREATE INDEX bets_user ON bets (user_id, created_at DESC);
CREATE INDEX bets_pending ON bets (status, round_id);
CREATE TABLE bet_legs (
  bet_id TEXT NOT NULL,
  match_idx INTEGER NOT NULL,
  market TEXT NOT NULL,
  pick TEXT NOT NULL,
  odds REAL NOT NULL,
  result TEXT,
  PRIMARY KEY (bet_id, match_idx)
);
-- Append-only money trail. UNIQUE(ref) makes every stake/payout idempotent.
CREATE TABLE ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  balance_after_cents INTEGER NOT NULL,
  ref TEXT UNIQUE NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX ledger_user ON ledger (user_id, id DESC);
