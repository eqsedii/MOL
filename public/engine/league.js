import { Rng } from "./rng.js";
import { sha256Hex } from "./sha256.js";
import { halves } from "./model.js";

export const SLOT = 120;          // a new kick-off every 2 minutes in each league
export const LIVE = 100;          // 90 game-minutes in 100 real seconds (incl. a 10s half-time)
export const CLOSE_BEFORE = 3;    // betting closes 3s before kick-off
export const HT_START = 45, HT_END = 55;
export const ROUNDS_PER_SEASON = 38, MATCHES = 10;
export const EPOCH = Date.UTC(2026, 11, 2) / 1000;

export const kickoff = (lg, idx) => EPOCH + lg.offset + idx * SLOT;
export const idxAt = (lg, now) => Math.floor((now - EPOCH - lg.offset) / SLOT);   // slot that kicked off most recently
export const info = (idx) => ({ season: Math.floor(idx / ROUNDS_PER_SEASON), week: idx % ROUNDS_PER_SEASON, matchday: (idx % ROUNDS_PER_SEASON) + 1 });
export function phaseOf(lg, idx, now) {
  const k = kickoff(lg, idx);
  return now < k - CLOSE_BEFORE ? "open" : now < k ? "closed" : now < k + LIVE ? "live" : "finished";
}
/** In-game clock for `elapsed` real seconds after kick-off */
export function clock(elapsed) {
  if (elapsed < 0) return { minute: 0, label: "0'", ht: false, over: false };
  if (elapsed < HT_START) { const m = Math.floor(elapsed) + 1; return { minute: m, label: m + "'", ht: false, over: false }; }
  if (elapsed < HT_END) return { minute: 45, label: "HT", ht: true, over: false };
  if (elapsed < LIVE) { const m = Math.min(90, 46 + Math.floor(elapsed - HT_END)); return { minute: m, label: m + "'", ht: false, over: false }; }
  return { minute: 90, label: "FT", ht: false, over: true };
}

/** Season ratings: team strength nudged by a PUBLIC seed so every season plays a little differently. */
const cache = new Map();
export function ratings(lg, season) {
  const key = lg.id + season;
  if (cache.has(key)) return cache.get(key);
  const rng = new Rng(sha256Hex(`MOL-${lg.id}-season-${season}`), "r");
  const clamp = (x) => Math.min(1.6, Math.max(0.6, x));
  const r = lg.teams.map((t) => ({
    atk: clamp(Math.exp(0.26 * t.str + 0.10 * t.style + 0.07 * rng.gauss())),
    def: clamp(Math.exp(-0.24 * t.str + 0.10 * t.style + 0.07 * rng.gauss())),
  }));
  cache.set(key, r);
  return r;
}
export function lambdas(lg, rat, h, a) {
  return { lh: lg.base[0] * rat[h].atk * rat[a].def, la: lg.base[1] * rat[a].atk * rat[h].def };
}

let fx = null; // double round-robin by the circle method: 38 weeks x 10 matches
export function fixtures() {
  if (fx) return fx;
  const n = 20, weeks = []; let arr = [...Array(n).keys()];
  for (let r = 0; r < n - 1; r++) {
    const w = [];
    for (let i = 0; i < n / 2; i++) { const x = arr[i], y = arr[n - 1 - i]; w.push((r + i) % 2 === 0 ? [x, y] : [y, x]); }
    weeks.push(w); arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  return (fx = [...weeks, ...weeks.map((w) => w.map(([h, a]) => [a, h]))]);
}
export const pairings = (idx) => fixtures()[info(idx).week];

function sample(rng, p) { const u = rng.next(); let c = 0; for (let k = 0; k < p.length; k++) { c += p[k]; if (u < c) return k; } return p.length - 1; }

export function simulateMatch(seed, i, lh, la) {
  const rng = new Rng(seed, "m" + i), H = halves(lh), A = halves(la);
  const h1h = sample(rng, H.p1), h1a = sample(rng, A.p1);
  const h2h = sample(rng, H.p2), h2a = sample(rng, A.p2);
  const ev = [];
  const add = (n, side, base) => { for (let k = 0; k < n; k++) ev.push({ t: base + rng.next() * 45, side }); };
  add(h1h, "h", 0); add(h1a, "a", 0); add(h2h, "h", 45); add(h2a, "a", 45);
  ev.sort((x, y) => x.t - y.t);
  return { hg: h1h + h2h, ag: h1a + h2a, h1h, h1a, events: ev.map((e) => ({ min: Math.floor(e.t) + 1, side: e.side })) };
}
export function simulateRound(lg, seed, idx) {
  const rat = ratings(lg, info(idx).season);
  return pairings(idx).map(([h, a], i) => {
    const { lh, la } = lambdas(lg, rat, h, a);
    return { idx: i, home: h, away: a, ...simulateMatch(seed, i, lh, la) };
  });
}

export const emptyRow = (team) => ({ team, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
export function applyResults(table, matches) {
  for (const m of matches) {
    const H = table[m.home], A = table[m.away];
    H.p++; A.p++; H.gf += m.hg; H.ga += m.ag; A.gf += m.ag; A.ga += m.hg;
    if (m.hg > m.ag) { H.w++; A.l++; H.pts += 3; } else if (m.hg < m.ag) { A.w++; H.l++; A.pts += 3; } else { H.d++; A.d++; H.pts++; A.pts++; }
  }
}
export const sortTable = (rows) => rows.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.team - y.team);
/** score visible at a given in-game minute (used for the live view; HT freezes at 45) */
export function scoreAt(m, minute) {
  const shown = m.events.filter((e) => e.min <= minute);
  return { hg: shown.filter((e) => e.side === "h").length, ag: shown.filter((e) => e.side === "a").length, shown };
}
