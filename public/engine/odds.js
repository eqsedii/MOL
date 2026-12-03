// Odds are derived from the SAME Poisson model that generates the results,
// so the long-run payout percentage (RTP) is exactly 1 / (1 + margin).
export const MAX_GOALS = 10;
export const MARKETS = {
  "1X2": ["1", "X", "2"],
  OU25: ["O", "U"],
  BTTS: ["Y", "N"],
};

/** Poisson pmf truncated at MAX_GOALS and renormalised (used for BOTH odds and sampling). */
export function pmf(lambda) {
  const p = [Math.exp(-lambda)];
  for (let k = 1; k <= MAX_GOALS; k++) p[k] = (p[k - 1] * lambda) / k;
  const s = p.reduce((a, b) => a + b, 0);
  return p.map((x) => x / s);
}

export function marketProbs(lh, la) {
  const ph = pmf(lh), pa = pmf(la);
  let home = 0, draw = 0, away = 0, over = 0, btts = 0;
  for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) {
    const p = ph[i] * pa[j];
    if (i > j) home += p; else if (i === j) draw += p; else away += p;
    if (i + j >= 3) over += p;
    if (i > 0 && j > 0) btts += p;
  }
  return {
    "1X2": { 1: home, X: draw, 2: away },
    OU25: { O: over, U: 1 - over },
    BTTS: { Y: btts, N: 1 - btts },
  };
}

export const MIN_ODDS = 1.05, MAX_ODDS = 150;
export function toOdds(p, margin) {
  const o = 1 / (p * (1 + margin));
  return Math.round(Math.min(MAX_ODDS, Math.max(MIN_ODDS, o)) * 100) / 100;
}

export function markets(lh, la, margin) {
  const probs = marketProbs(lh, la), odds = {};
  for (const m of Object.keys(probs)) {
    odds[m] = {};
    for (const k of Object.keys(probs[m])) odds[m][k] = toOdds(probs[m][k], margin);
  }
  return { probs, odds };
}

/** true if the pick won given the final score */
export function legWon(market, pick, hg, ag) {
  if (market === "1X2") return pick === (hg > ag ? "1" : hg === ag ? "X" : "2");
  if (market === "OU25") return pick === (hg + ag >= 3 ? "O" : "U");
  if (market === "BTTS") return pick === (hg > 0 && ag > 0 ? "Y" : "N");
  return false;
}
export function validPick(market, pick) { return !!MARKETS[market] && MARKETS[market].includes(pick); }
