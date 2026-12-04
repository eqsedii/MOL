import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../public/engine/league.js";
import * as M from "../public/engine/model.js";
import { LEAGUES } from "../public/engine/leagues.js";
import { hmacHex } from "../public/engine/sha256.js";

const lg = LEAGUES[0];

test("six leagues, 20 uniquely named teams each", () => {
  assert.equal(LEAGUES.length, 6);
  for (const l of LEAGUES) { assert.equal(l.teams.length, 20, l.id); assert.equal(new Set(l.teams.map((t) => t.name)).size, 20, l.id); }
});

test("fixtures: 38 weeks x 10 matches, each team once a week, every pairing home+away once", () => {
  const fx = L.fixtures(), seen = new Set();
  assert.equal(fx.length, 38);
  for (const w of fx) { assert.equal(w.length, 10); assert.equal(new Set(w.flat()).size, 20); for (const [h, a] of w) seen.add(h + "-" + a); }
  assert.equal(seen.size, 380);
});

test("kick-offs are staggered across leagues and every 2 minutes", () => {
  const offs = LEAGUES.map((l) => l.offset); assert.equal(new Set(offs).size, 6);
  assert.equal(L.kickoff(lg, 11) - L.kickoff(lg, 10), 120);
});

test("clock: minutes advance, half-time pause, full-time", () => {
  assert.equal(L.clock(0).minute, 1); assert.equal(L.clock(44.9).minute, 45);
  assert.equal(L.clock(50).ht, true); assert.equal(L.clock(55).minute, 46);
  assert.equal(L.clock(99.9).minute, 90); assert.equal(L.clock(100).over, true);
});

test("simulation is deterministic per seed and internally consistent", () => {
  const a = L.simulateRound(lg, "s1", 7), b = L.simulateRound(lg, "s1", 7), c = L.simulateRound(lg, "s2", 7);
  assert.deepEqual(a, b); assert.notDeepEqual(a, c);
  for (const m of a) {
    assert.equal(m.events.length, m.hg + m.ag);
    assert.equal(m.events.filter((e) => e.min <= 45 && e.side === "h").length, m.h1h);
    assert.equal(m.events.filter((e) => e.min <= 45 && e.side === "a").length, m.h1a);
    assert.ok(m.events.every((e, i, arr) => e.min >= 1 && e.min <= 90 && (!i || arr[i - 1].min <= e.min)));
  }
});

test("every market: pick list matches probabilities, partitions sum to 1", () => {
  const all = M.allMarkets(1.7, 1.0);
  for (const mk of M.MARKETS) {
    assert.deepEqual(mk.picks.map((p) => p[0]).sort(), Object.keys(all[mk.id]).sort(), mk.id);
    if (!["DC", "HTDC", "MG", "T1OU15", "T2OU15"].includes(mk.id) && !mk.id.startsWith("OU") ) {
      const s = Object.values(all[mk.id]).reduce((x, y) => x + y, 0);
      assert.ok(Math.abs(s - 1) < 1e-9, `${mk.id} sums to ${s}`);
    }
  }
});

test("observed frequencies match the probabilities for EVERY pick of EVERY market", () => {
  // 3 very different fixtures x 7000 simulated matches each
  const spots = [[1.0, 0.9], [2.4, 0.7], [1.5, 1.5]];
  let worst = 0, checked = 0;
  for (const [lh, la] of spots) {
    const probs = M.allMarkets(lh, la), N = 7000, count = {};
    for (let i = 0; i < N; i++) {
      const r = L.simulateMatch(hmacHex("freq-" + lh, "x" + i), 0, lh, la);
      const w = M.winningPicks(r);
      for (const mk in w) for (const p of w[mk]) (count[mk + "|" + p] ??= 0, count[mk + "|" + p]++);
    }
    for (const mk of M.MARKETS) for (const [pick] of mk.picks) {
      const p = probs[mk.id][pick], obs = (count[mk.id + "|" + pick] || 0) / N, sd = Math.sqrt(Math.max(p * (1 - p), 1e-6) / N);
      const z = Math.abs(obs - p) / sd; worst = Math.max(worst, z); checked++;
      assert.ok(z < 5.5 || Math.abs(obs - p) < 0.002, `${mk.id} ${pick}: p=${p.toFixed(4)} obs=${obs.toFixed(4)} z=${z.toFixed(1)}`);
    }
  }
  console.log(`  checked ${checked} market picks, worst deviation ${worst.toFixed(1)} sigma`);
});

test("payout rate over a whole mixed book matches 1/(1+margin)", () => {
  const margin = M.marginFromRtp(0.85);
  let staked = 0, returned = 0;
  for (let r = 0; r < 600; r++) {
    const idx = 500 + r, seed = hmacHex("book", "" + r), rat = L.ratings(lg, L.info(idx).season);
    const res = L.simulateRound(lg, seed, idx);
    L.pairings(idx).forEach(([h, a], i) => {
      const { lh, la } = L.lambdas(lg, rat, h, a), pr = M.mainMarkets(lh, la), w = M.winningPicks(res[i]);
      for (const mk of M.LIST_MARKETS) for (const [pick] of M.MARKET_BY_ID[mk].picks) {
        const o = M.toOdds(pr[mk][pick], margin); staked++;
        if (w[mk].includes(pick)) returned += o;
      }
    });
  }
  const rtp = returned / staked; console.log(`  blended single-bet payout: ${(rtp * 100).toFixed(1)}% (target 85%, floor-priced favourites push it slightly up)`);
  assert.ok(rtp > 0.84 && rtp < 0.90, "rtp " + rtp);
});
