import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../public/engine/league.js";
import * as O from "../public/engine/odds.js";
import { TEAMS } from "../public/engine/teams.js";
import { hmacHex } from "../public/engine/sha256.js";

test("fixtures: 38 weeks x 10 matches, each team once per week, every pairing home+away once", () => {
  const fx = L.fixtures();
  assert.equal(fx.length, 38);
  const seen = new Set();
  for (const w of fx) {
    assert.equal(w.length, 10);
    assert.equal(new Set(w.flat()).size, 20);
    for (const [h, a] of w) { assert.notEqual(h, a); seen.add(h + "-" + a); }
  }
  assert.equal(seen.size, 20 * 19);
});

test("simulation is deterministic for a seed and differs across seeds", () => {
  const a = L.simulateRound("seed-1", 5), b = L.simulateRound("seed-1", 5), c = L.simulateRound("seed-2", 5);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test("probabilities of each market sum to 1 and odds carry the margin", () => {
  const { probs, odds } = O.markets(1.6, 1.1, 0.08);
  for (const m of Object.keys(probs)) {
    const s = Object.values(probs[m]).reduce((x, y) => x + y, 0);
    assert.ok(Math.abs(s - 1) < 1e-9);
    const over = Object.values(odds[m]).reduce((x, o) => x + 1 / o, 0);
    assert.ok(over > 1.0 && over < 1.12, `${m} overround ${over}`);
  }
});

test("RTP over many simulated rounds matches theory (single bets, every selection)", () => {
  const margin = 0.08, ROUNDS = 3000;
  const secret = "test-secret";
  const stats = {};
  for (let r = 0; r < ROUNDS; r++) {
    const idx = 1000 + r;
    const seed = hmacHex(secret, "round:" + idx);
    const { season, week } = L.roundInfo(idx);
    const rat = L.seasonRatings(season);
    for (const m of L.simulateRound(seed, idx)) {
      const { lh, la } = L.lambdas(rat, m.home, m.away);
      const { odds } = O.markets(lh, la, margin);
      for (const mk of Object.keys(O.MARKETS)) for (const pk of O.MARKETS[mk]) {
        const s = (stats[mk] ??= { staked: 0, returned: 0 });
        s.staked += 1;
        if (O.legWon(mk, pk, m.hg, m.ag)) s.returned += odds[mk][pk];
      }
    }
  }
  const theory = 1 / 1.08;
  for (const [mk, s] of Object.entries(stats)) {
    const rtp = s.returned / s.staked;
    console.log(`  RTP ${mk}: ${(rtp * 100).toFixed(2)}% (theory ~${(theory * 100).toFixed(2)}%)`);
    assert.ok(Math.abs(rtp - theory) < 0.03, `${mk} RTP ${rtp}`);
  }
});

test("goal events match final score", () => {
  for (const m of L.simulateRound("x", 77)) {
    assert.equal(m.events.filter((e) => e.side === "h").length, m.hg);
    assert.equal(m.events.filter((e) => e.side === "a").length, m.ag);
  }
});
