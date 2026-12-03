import { Rng } from "./rng.js";
import { sha256Hex } from "./sha256.js";
import { TEAMS } from "./teams.js";
import { pmf } from "./odds.js";

export const ROUND_SECONDS = 180;   // one round every 3 minutes
export const BET_SECONDS = 120;     // betting open for the first 2 minutes
export const PLAY_SECONDS = ROUND_SECONDS - BET_SECONDS; // 60s of "live" football
export const ROUNDS_PER_SEASON = 38;
export const MATCHES_PER_ROUND = 10;
export const EPOCH = Date.UTC(2026, 11, 2) / 1000; // round 0 starts 2 Dec 2026 00:00 UTC

export function roundAt(nowSec) { return Math.floor((nowSec - EPOCH) / ROUND_SECONDS); }
export function roundTimes(idx) {
  const start = EPOCH + idx * ROUND_SECONDS;
  return { start, closes: start + BET_SECONDS, ends: start + ROUND_SECONDS };
}
export function roundInfo(idx) { return { season: Math.floor(idx / ROUNDS_PER_SEASON), week: idx % ROUNDS_PER_SEASON }; }
export function phaseAt(idx, now) {
  const t = roundTimes(idx);
  return now < t.start ? "upcoming" : now < t.closes ? "betting" : now < t.ends ? "playing" : "finished";
}

/** Season ratings: base strengths nudged by a PUBLIC seed so every season differs a little. */
const ratingCache = new Map();
export function seasonRatings(season) {
  if (ratingCache.has(season)) return ratingCache.get(season);
  const rng = new Rng(sha256Hex("MOL-season-" + season), "ratings");
  const clamp = (x) => Math.min(1.5, Math.max(0.65, x));
  const r = TEAMS.map((t) => ({
    atk: clamp(t.atk * Math.exp(0.08 * rng.gauss())),
    def: clamp(t.def * Math.exp(0.08 * rng.gauss())),
  }));
  ratingCache.set(season, r);
  return r;
}
export const HOME_BASE = 1.45, AWAY_BASE = 1.15;
export function lambdas(ratings, h, a) {
  return { lh: HOME_BASE * ratings[h].atk * ratings[a].def, la: AWAY_BASE * ratings[a].atk * ratings[h].def };
}

/** Double round-robin (circle method): 38 weeks x 10 matches, every team plays every other home and away. */
let fxCache = null;
export function fixtures() {
  if (fxCache) return fxCache;
  const n = TEAMS.length, weeks = [];
  let arr = [...Array(n).keys()];
  for (let r = 0; r < n - 1; r++) {
    const w = [];
    for (let i = 0; i < n / 2; i++) {
      const x = arr[i], y = arr[n - 1 - i];
      w.push((r + i) % 2 === 0 ? [x, y] : [y, x]);
    }
    weeks.push(w);
    arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  fxCache = [...weeks, ...weeks.map((w) => w.map(([h, a]) => [a, h]))];
  return fxCache;
}

function sample(rng, p) {
  const u = rng.next(); let c = 0;
  for (let k = 0; k < p.length; k++) { c += p[k]; if (u < c) return k; }
  return p.length - 1;
}

export function simulateMatch(seed, matchIdx, lh, la) {
  const rng = new Rng(seed, "m" + matchIdx);
  const hg = sample(rng, pmf(lh)), ag = sample(rng, pmf(la));
  const events = [];
  for (let i = 0; i < hg; i++) events.push({ min: 1 + Math.floor(rng.next() * 90), side: "h" });
  for (let i = 0; i < ag; i++) events.push({ min: 1 + Math.floor(rng.next() * 90), side: "a" });
  events.sort((x, y) => x.min - y.min || (x.side < y.side ? -1 : 1));
  return { hg, ag, events };
}

export function simulateRound(seed, idx) {
  const { season, week } = roundInfo(idx);
  const ratings = seasonRatings(season);
  return fixtures()[week].map(([h, a], i) => {
    const { lh, la } = lambdas(ratings, h, a);
    return { idx: i, home: h, away: a, ...simulateMatch(seed, i, lh, la) };
  });
}

export function emptyRow(team) { return { team, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; }
export function applyResults(table, matches) {
  for (const m of matches) {
    const H = table[m.home], A = table[m.away];
    H.p++; A.p++; H.gf += m.hg; H.ga += m.ag; A.gf += m.ag; A.ga += m.hg;
    if (m.hg > m.ag) { H.w++; A.l++; H.pts += 3; } else if (m.hg < m.ag) { A.w++; H.l++; A.pts += 3; } else { H.d++; A.d++; H.pts++; A.pts++; }
  }
}
export function sortTable(rows) {
  return rows.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.team - y.team);
}
