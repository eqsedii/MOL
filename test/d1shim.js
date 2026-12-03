// Minimal Cloudflare D1 look-alike on node:sqlite so the real Worker code can be tested offline.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

class Stmt {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...a) { const s = new Stmt(this.db, this.sql); s.args = a; return s; }
  _run() { return this.db.prepare(this.sql).run(...this.args); }
  async first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  async run() { const r = this._run(); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; }
}
export function makeDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
  return {
    raw: db,
    prepare: (sql) => new Stmt(db, sql),
    async batch(stmts) { // D1 batches are atomic: all or nothing
      db.exec("BEGIN");
      try { const out = stmts.map((s) => ({ meta: { changes: s._run().changes } })); db.exec("COMMIT"); return out; }
      catch (e) { db.exec("ROLLBACK"); throw e; }
    },
  };
}
