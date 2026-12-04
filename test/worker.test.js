import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";
import { makeDb } from "./d1shim.js";
import * as L from "../public/engine/league.js";
import * as M from "../public/engine/model.js";
import { LEAGUES, leagueById } from "../public/engine/leagues.js";
import { hmacHex } from "../public/engine/sha256.js";

const SECRET = "unit-test-master-secret-123456";
const lg = leagueById("english");
const mkEnv = (extra = {}) => ({ DB: makeDb(), MASTER_SECRET: SECRET, DEMO_MODE: "true", ALLOWED_ORIGINS: "https://x.test", ...extra });
const realNow = Date.now; let fake = 0;
const setNow = (s) => { fake = s; Date.now = () => fake * 1000; };
test.after(() => { Date.now = realNow; });

async function api(env, method, path, body, token) {
  const headers = { "Content-Type": "application/json" }; if (token) headers.Authorization = "Bearer " + token;
  const res = await worker.fetch(new Request("https://mol.test" + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const R = 50;                                        // betting target: slot 50 (season 1, matchday 13)
const earlyNow = () => setNow(L.kickoff(lg, R - 5) + 10);   // slot 50 is 5 slots ahead and open
async function signup(env, phone = "0712345678") {
  const r = await api(env, "POST", "/api/register", { phone, pin: "4821", confirm18: true }); assert.equal(r.status, 200); return r.body.token;
}

test("auth: validation, duplicate phone, wrong PIN, lockout", async () => {
  const env = mkEnv(); earlyNow();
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

test("health publishes the payout rate; RTP setting is guarded", async () => {
  assert.equal((await api(mkEnv(), "GET", "/api/health")).body.rtp, 0.85);
  assert.equal((await api(mkEnv({ RTP: "0.55" }), "GET", "/api/health")).body.rtp, 0.70);
  assert.equal((await api(mkEnv({ RTP: "0.9" }), "GET", "/api/health")).body.rtp, 0.9);
});

test("overview: 12 upcoming slots, live round only after kick-off, odds everywhere", async () => {
  const env = mkEnv(); setNow(L.kickoff(lg, 20) - 10);
  let o = (await api(env, "GET", "/api/league/english/overview")).body;
  assert.equal(o.live, null); assert.equal(o.slots.length, 12);
  assert.equal(o.slots[0].round_id, 20); assert.equal(o.slots[0].phase, "open");
  const r = (await api(env, "GET", "/api/league/english/round/20")).body;
  assert.equal(r.matches.length, 10);
  assert.ok(r.matches.every((m) => m.hg === undefined && m.odds["1X2"]["1"] >= 1.01 && m.odds.OU25.O >= 1.01));
  setNow(L.kickoff(lg, 20) + 30);
  o = (await api(env, "GET", "/api/league/english/overview")).body;
  assert.equal(o.live.round_id, 20); assert.ok(o.live.matches.every((m) => typeof m.hg === "number" && Array.isArray(m.events)));
  assert.equal((await api(env, "GET", "/api/league/nope/overview")).status, 404);
});

test("list prices equal full-market prices (one source of truth)", async () => {
  const env = mkEnv(); earlyNow();
  const list = (await api(env, "GET", `/api/league/english/round/${R}`)).body.matches[3];
  const full = (await api(env, "GET", `/api/league/english/match/${R}/3`)).body;
  for (const id of M.LIST_MARKETS) assert.deepEqual(list.odds[id], full.odds[id]);
  assert.ok(Object.keys(full.odds).length === M.MARKETS.length);
});

test("bet lifecycle across many markets: place -> settle -> payout matches independent simulation; ledger balances", async () => {
  const env = mkEnv(); earlyNow();
  const token = await signup(env);
  const legs = [
    { match: 0, market: "1X2", pick: "1" }, { match: 1, market: "GGNG", pick: "GG" }, { match: 2, market: "OU25", pick: "O" },
    { match: 3, market: "FTS", pick: "H" }, { match: 4, market: "HTFT", pick: "1/1" }, { match: 5, market: "DC", pick: "1X" },
    { match: 6, market: "TFG", pick: "1-15" }, { match: 7, market: "1X2OU25", pick: "1O" },
  ];
  // run twice: one bet with all legs (almost surely loses) and several singles so some win
  const singles = M.MARKETS.slice(0, 9).map((mk, i) => ({ match: i % 10, market: mk.id, pick: mk.picks[0][0] }));
  const placed = [];
  placed.push((await api(env, "POST", "/api/bet", { league: "english", round: R, legs, stake_kes: 50 }, token)).body);
  for (const s of singles) placed.push((await api(env, "POST", "/api/bet", { league: "english", round: R, legs: [s], stake_kes: 20 }, token)).body);
  assert.ok(placed.every((p) => p.bet_id), JSON.stringify(placed));
  const staked = 5000 + singles.length * 2000;
  assert.equal(placed.at(-1).balance_cents, 100000 - staked);
  assert.equal((await api(env, "GET", "/api/bets", null, token)).body.bets.every((b) => b.status === "pending"), true);

  setNow(L.kickoff(lg, R) + L.LIVE + 5);
  const bets = (await api(env, "GET", "/api/bets", null, token)).body.bets;
  const sim = L.simulateRound(lg, hmacHex(SECRET, `english:round:${R}`), R);
  let expectReturn = 0;
  for (const b of bets) {
    const won = b.legs.every((l) => M.pickWon(l.market, l.pick, sim[l.match_idx]));
    assert.equal(b.status, won ? "won" : "lost");
    const pay = won ? Math.floor((b.stake_cents * Math.round(b.total_odds * 100)) / 100) : 0;
    assert.equal(b.payout_cents, pay); expectReturn += pay;
  }
  const me = (await api(env, "GET", "/api/me", null, token)).body;
  assert.equal(me.balance_cents, 100000 - staked + expectReturn);
  await api(env, "GET", "/api/bets", null, token);   // settling again changes nothing
  assert.equal((await api(env, "GET", "/api/me", null, token)).body.balance_cents, 100000 - staked + expectReturn);
  assert.equal(env.DB.raw.prepare("SELECT SUM(amount_cents) s FROM ledger").get().s, me.balance_cents);
});

test("betting rules enforced server-side", async () => {
  const env = mkEnv(); earlyNow();
  const token = await signup(env), ok = [{ match: 0, market: "1X2", pick: "1" }];
  const bet = (b) => api(env, "POST", "/api/bet", { league: "english", round: R, legs: ok, stake_kes: 50, ...b }, token);
  assert.equal((await api(env, "POST", "/api/bet", { league: "english", round: R, legs: ok, stake_kes: 50 })).status, 401);
  assert.equal((await bet({ league: "zzz" })).status, 400);
  assert.equal((await bet({ stake_kes: 1 })).status, 400);
  assert.equal((await bet({ stake_kes: 999999 })).status, 400);
  assert.equal((await bet({ legs: [] })).status, 400);
  assert.equal((await bet({ legs: [ok[0], ok[0]] })).status, 400);
  assert.equal((await bet({ legs: [{ match: 0, market: "1X2", pick: "Z" }] })).status, 400);
  assert.equal((await bet({ legs: [{ match: 0, market: "NOPE", pick: "1" }] })).status, 400);
  assert.equal((await bet({ legs: [{ match: 99, market: "1X2", pick: "1" }] })).status, 400);
  assert.equal((await bet({ round: R + 20 })).status, 400);       // too far ahead
  assert.equal((await bet({ round: R - 6 })).status, 400);        // already kicked off
  assert.equal((await bet({ stake_kes: 5000 })).status, 402);     // balance is KES 1,000
  setNow(L.kickoff(lg, R) - 2);                                   // inside the 3s close window
  assert.equal((await bet({})).status, 409);
});

test("cannot overspend: concurrent bets never push balance below zero", async () => {
  const env = mkEnv(); earlyNow(); const token = await signup(env);
  const res = await Promise.all(Array.from({ length: 12 }, (_, i) =>
    api(env, "POST", "/api/bet", { league: "english", round: R, legs: [{ match: i % 10, market: "GGNG", pick: "GG" }], stake_kes: 300 }, token)));
  assert.equal(res.filter((r) => r.status === 200).length, 3);
  assert.equal(env.DB.raw.prepare("SELECT balance_cents b FROM users").get().b, 100000 - 3 * 30000);
});

test("daily limit and self-exclusion", async () => {
  const env = mkEnv(); earlyNow(); const token = await signup(env);
  assert.equal((await api(env, "POST", "/api/limits", { daily_limit_kes: 150 }, token)).status, 200);
  const b = (stake) => api(env, "POST", "/api/bet", { league: "spanish", round: L.idxAt(leagueById("spanish"), fake) + 3, legs: [{ match: 1, market: "1X2", pick: "X" }], stake_kes: stake }, token);
  assert.equal((await b(100)).status, 200);
  assert.equal((await b(100)).status, 403);
  assert.equal((await api(env, "POST", "/api/self-exclude", { days: 1 }, token)).status, 200);
  assert.equal((await b(10)).status, 403);
});

test("every league has its own live table and results", async () => {
  const env = mkEnv();
  for (const l of LEAGUES) {
    setNow(L.kickoff(l, 40) + L.LIVE + 5);                       // season 1, matchday 3 just finished
    const t = (await api(env, "GET", `/api/league/${l.id}/table`)).body;
    assert.equal(t.season, 1); assert.equal(t.played_weeks, 3); assert.ok(t.rows.every((r) => r.p === 3));
    const r = (await api(env, "GET", `/api/league/${l.id}/results?limit=3`)).body;
    assert.equal(r.rounds.length, 3); assert.equal(r.rounds[0].round_id, 40); assert.equal(r.rounds[0].matches.length, 10);
  }
  const rec = (await api(env, "GET", "/api/recent")).body.results; assert.ok(rec.length > 0);
});
