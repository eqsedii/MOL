-- v0.2: six leagues, 2-minute slots, 29 markets. Demo-only data is reset (accounts are kept).
DROP TABLE IF EXISTS bet_legs;
DROP TABLE IF EXISTS bets;
DROP TABLE IF EXISTS rounds;
DROP TABLE IF EXISTS ledger;

CREATE TABLE rounds (
  league TEXT NOT NULL,
  round_id INTEGER NOT NULL,
  season INTEGER NOT NULL,
  week INTEGER NOT NULL,
  commit_hash TEXT NOT NULL,
  seed TEXT NOT NULL,
  results_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  settled_at INTEGER,
  PRIMARY KEY (league, round_id)
);
CREATE TABLE bets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  league TEXT NOT NULL,
  round_id INTEGER NOT NULL,
  stake_cents INTEGER NOT NULL,
  total_odds REAL NOT NULL,
  status TEXT NOT NULL,
  payout_cents INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  settled_at INTEGER
);
CREATE INDEX bets_user ON bets (user_id, created_at DESC);
CREATE INDEX bets_pending ON bets (status, league, round_id);
CREATE TABLE bet_legs (
  bet_id TEXT NOT NULL,
  match_idx INTEGER NOT NULL,
  market TEXT NOT NULL,
  pick TEXT NOT NULL,
  odds REAL NOT NULL,
  result TEXT,
  PRIMARY KEY (bet_id, match_idx)
);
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

UPDATE users SET balance_cents = 100000, fail_count = 0, locked_until = NULL;
INSERT INTO ledger (user_id, type, amount_cents, balance_after_cents, ref, created_at)
  SELECT id, 'demo_credit', 100000, 100000, 'demo-reset:' || id, CAST(strftime('%s','now') AS INTEGER) FROM users;
