import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";
import { makeDb } from "./d1shim.js";
import * as L from "../public/engine/league.js";
import * as O from "../public/engine/odds.js";
import { hmacHex, sha256Hex } from "../public/engine/sha256.js";

const SECRET = "unit-test-master-secret-123456";
const mkEnv = () => ({ DB: makeDb(), MASTER_SECRET: SECRET, DEMO_MODE: "true", ALLOWED_ORIGINS: "https://x.test" });
let fake = 0;
const realNow = Date.now;
const setNow = (sec) => { fake = sec; Date.now = () => fake * 1000; };
test.after(() => { Date.now = realNow; });

async function api(env, method, path, body, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const res = await worker.fetch(new Request("https://mol.test" + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const ROUND = 50;                                   // season 1, week 12
const inBetting = () => setNow(L.roundTimes(ROUND).start + 10);
const afterRound = () => setNow(L.roundTimes(ROUND).ends + 5);

async function signup(env, phone = "0712345678") {
  const r = await api(env, "POST", "/api/register", { phone, pin: "4821", confirm18: true });
  assert.equal(r.status, 200); return r.body.token;
}

test("auth: validation, duplicate phone, wrong PIN, lockout", async () => {
  const env = mkEnv(); inBetting();
  assert.equal((await api(env, "POST", "/api/register", { phone: "123", pin: "4821", confirm18: true })).status, 400);
  assert.equal((await api(env, "POST", "/api/register", { phone: "0712345678", pin: "12", confirm18: true })).status, 400);
  assert.equal((await api(env, "POST", "/api/register", { phone: "0712345678", pin: "4821", confirm18: false })).status, 400);
  await signup(env);
  assert.equal((await api(env, "POST", "/api/register", { phone: "+254712345678", pin: "4821", confirm18: true })).status, 409);
  for (let i = 0; i < 5; i++) assert.equal((await api(env, "POST", "/api/login", { phone: "0712345678", pin: "0000" })).status, 401);
  assert.equal((await api(env, "POST", "/api/login", { phone: "0712345678", pin: "4821" })).status, 429);
  setNow(fake + 601);
  assert.equal((await api(env, "POST", "/api/login", { phone: "0712345678", pin: "4821" })).status, 200);
});

test("state: odds visible, results hidden while betting; commit published", async () => {
  const env = mkEnv(); inBetting();
  const { body } = await api(env, "GET", "/api/state");
  assert.equal(body.current.phase, "betting");
  assert.equal(body.current.matches.length, 10);
  assert.ok(body.current.matches.every((m) => m.hg === undefined && m.odds["1X2"]["1"] >= 1.05));
  assert.equal(body.current.commit, sha256Hex(hmacHex(SECRET, "round:" + ROUND)));
  const r = await api(env, "GET", "/api/round/" + ROUND);
  assert.equal(r.body.revealed, false); assert.equal(r.body.seed, undefined);
});

test("bet lifecycle: place -> settle -> payout matches independent simulation; ledger balances", async () => {
  const env = mkEnv(); inBetting();
  const token = await signup(env);
  const st = (await api(env, "GET", "/api/state")).body.current;
  const legs = [{ match: 0, market: "1X2", pick: "1" }, { match: 3, market: "OU25", pick: "O" }, { match: 7, market: "BTTS", pick: "Y" }];
  const placed = await api(env, "POST", "/api/bet", { round: ROUND, legs, stake_kes: 100 }, token);
  assert.equal(placed.status, 200, JSON.stringify(placed.body));
  const expOdds = Math.round(st.matches[0].odds["1X2"]["1"] * st.matches[3].odds.OU25.O * st.matches[7].odds.BTTS.Y * 100) / 100;
  assert.equal(placed.body.total_odds, expOdds);
  assert.equal(placed.body.balance_cents, 100000 - 10000);

  // not settled yet
  assert.equal((await api(env, "GET", "/api/bets", null, token)).body.bets[0].status, "pending");

  afterRound();
  const sim = L.simulateRound(hmacHex(SECRET, "round:" + ROUND), ROUND);
  const won = legs.every((l) => O.legWon(l.market, l.pick, sim[l.match].hg, sim[l.match].ag));
  const bets = (await api(env, "GET", "/api/bets", null, token)).body.bets;
  assert.equal(bets[0].status, won ? "won" : "lost");
  const me = (await api(env, "GET", "/api/me", null, token)).body;
  const payout = won ? Math.floor((10000 * Math.round(expOdds * 100)) / 100) : 0;
  assert.equal(bets[0].payout_cents, payout);
  assert.equal(me.balance_cents, 90000 + payout);
  // idempotent: settling again changes nothing
  await api(env, "GET", "/api/bets", null, token);
  assert.equal((await api(env, "GET", "/api/me", null, token)).body.balance_cents, 90000 + payout);
  // ledger sums to balance
  const sum = env.DB.raw.prepare("SELECT SUM(amount_cents) s FROM ledger").get().s;
  assert.equal(sum, 90000 + payout);
  // seed now revealed and verifiable
  const rv = (await api(env, "GET", "/api/round/" + ROUND)).body;
  assert.equal(rv.revealed, true); assert.equal(sha256Hex(rv.seed), rv.commit);
  assert.deepEqual(rv.matches.map((m) => [m.hg, m.ag]), sim.map((m) => [m.hg, m.ag]));
});

test("betting rules enforced server-side", async () => {
  const env = mkEnv(); inBetting();
  const token = await signup(env);
  const ok = [{ match: 0, market: "1X2", pick: "1" }];
  const bet = (b) => api(env, "POST", "/api/bet", { round: ROUND, legs: ok, stake_kes: 50, ...b }, token);
  assert.equal((await api(env, "POST", "/api/bet", { round: ROUND, legs: ok, stake_kes: 50 })).status, 401);
  assert.equal((await bet({ stake_kes: 1 })).status, 400);
  assert.equal((await bet({ stake_kes: 999999 })).status, 400);
  assert.equal((await bet({ legs: [] })).status, 400);
  assert.equal((await bet({ legs: [ok[0], ok[0]] })).status, 400);
  assert.equal((await bet({ legs: [{ match: 0, market: "1X2", pick: "Z" }] })).status, 400);
  assert.equal((await bet({ legs: [{ match: 99, market: "1X2", pick: "1" }] })).status, 400);
  assert.equal((await bet({ round: ROUND + 5 })).status, 400);
  assert.equal((await bet({ stake_kes: 5000, legs: ok })).status, 402);     // balance is only KES 1,000
  setNow(L.roundTimes(ROUND).closes + 1);
  assert.equal((await bet({})).status, 409);                                   // betting closed
});

test("cannot overspend: concurrent bets never push balance below zero", async () => {
  const env = mkEnv(); inBetting();
  const token = await signup(env);
  const res = await Promise.all(Array.from({ length: 12 }, (_, i) =>
    api(env, "POST", "/api/bet", { round: ROUND, legs: [{ match: i % 10, market: "BTTS", pick: "Y" }], stake_kes: 300 }, token)));
  const okCount = res.filter((r) => r.status === 200).length;
  assert.equal(okCount, 3);                                                    // KES 1000 / 300
  assert.ok(res.filter((r) => r.status !== 200).every((r) => [402, 403].includes(r.status)));
  const bal = env.DB.raw.prepare("SELECT balance_cents b FROM users").get().b;
  assert.equal(bal, 100000 - 3 * 30000);
});

test("daily limit and self-exclusion", async () => {
  const env = mkEnv(); inBetting();
  const token = await signup(env);
  assert.equal((await api(env, "POST", "/api/limits", { daily_limit_kes: 150 }, token)).status, 200);
  const b = (stake) => api(env, "POST", "/api/bet", { round: ROUND, legs: [{ match: 1, market: "1X2", pick: "X" }], stake_kes: stake }, token);
  assert.equal((await b(100)).status, 200);
  assert.equal((await b(100)).status, 403);
  assert.equal((await api(env, "POST", "/api/self-exclude", { days: 1 }, token)).status, 200);
  assert.equal((await b(10)).status, 403);
});

test("season table builds from stored rounds", async () => {
  const env = mkEnv(); setNow(L.roundTimes(40).start + 5);                     // season 1, week 2 in progress
  const t = (await api(env, "GET", "/api/table")).body;
  assert.equal(t.season, 1); assert.equal(t.played_weeks, 2);
  assert.ok(t.rows.every((r) => r.p === 2));
  const r = (await api(env, "GET", "/api/results?limit=3")).body;
  assert.equal(r.rounds.length, 3);
});
