// The probability model behind every price. The SAME distributions generate the match results,
// so published odds and real outcomes agree by construction (payout % = 1 / (1 + margin)).
export const Q1 = 0.45;          // share of goals scored in the first half
export const CAP1 = 5, CAP2 = 6; // max goals per half (distributions are renormalised)
export const W = 12;             // full-time grid width (0..11 goals)
export const MIN_ODDS = 1.01, MAX_ODDS = 500;

function trunc(lambda, cap) {
  const p = [Math.exp(-lambda)];
  for (let k = 1; k <= cap; k++) p[k] = (p[k - 1] * lambda) / k;
  const s = p.reduce((a, b) => a + b, 0);
  return p.map((x) => x / s);
}
export function halves(lambda) { return { p1: trunc(lambda * Q1, CAP1), p2: trunc(lambda * (1 - Q1), CAP2) }; }
const conv = (a, b) => { const o = new Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => (o[i + j] += x * y))); return o; };

// ---------- market catalogue (order = display order) ----------
const P2 = (a, b, la = a, lb = b) => [[a, la], [b, lb]];
const OU = (id, line) => ({ id, name: `Over/Under ${line}`, picks: [["O", "Over " + line], ["U", "Under " + line]] });
const R3 = ["1", "X", "2"];
const combo = (id, name, suffixes, labelFn) => ({ id, name, picks: R3.flatMap((r) => suffixes.map((s) => [r + s[0], labelFn(r, s[1])])) });
const csPicks = []; for (let h = 0; h <= 4; h++) for (let a = 0; a <= 4; a++) csPicks.push([`${h}-${a}`, `${h}-${a}`]);
csPicks.push(["other", "Other"]);
export const MARKETS = [
  { id: "1X2", name: "1X2", picks: [["1", "1"], ["X", "X"], ["2", "2"]] },
  { id: "GGNG", name: "GG/NG", picks: P2("GG", "NG") },
  { id: "DC", name: "Double Chance", picks: [["1X", "1X"], ["12", "12"], ["X2", "X2"]] },
  OU("OU15", "1.5"), OU("OU25", "2.5"), OU("OU35", "3.5"),
  combo("1X2GG", "1X2 & GG/NG", [["GG", "GG"], ["NG", "NG"]], (r, s) => `${r} & ${s}`),
  ...[["15", "1.5"], ["25", "2.5"], ["35", "3.5"], ["45", "4.5"], ["55", "5.5"]].map(([k, l]) =>
    combo("1X2OU" + k, `1X2 & Over/Under ${l}`, [["O", "Over"], ["U", "Under"]], (r, s) => `${r} & ${s} ${l}`)),
  { id: "CS", name: "Correct Score (Full Time)", picks: csPicks },
  { id: "HTDC", name: "Double Chance (Half Time)", picks: [["1X", "1X"], ["12", "12"], ["X2", "X2"]] },
  { id: "HTFT", name: "Half Time / Full Time", picks: R3.flatMap((a) => R3.map((b) => [`${a}/${b}`, `${a}/${b}`])) },
  { id: "FTS", name: "First Team to Score", picks: [["H", "Home"], ["N", "No goal"], ["A", "Away"]] },
  { id: "HTR", name: "Half-Time Result", picks: [["1", "1"], ["X", "X"], ["2", "2"]] },
  { id: "GGHT", name: "Goal:Goal Half Time", picks: P2("GG", "NG") },
  { id: "HTCS", name: "Half-Time Score", picks: [...["0-0", "1-0", "0-1", "1-1", "2-0", "0-2", "2-1", "1-2", "2-2"].map((x) => [x, x]), ["other", "Other"]] },
  { id: "HC1", name: "Handicap -1", picks: [["1", "Home (-1)"], ["X", "Draw (-1)"], ["2", "Away (+1)"]] },
  { id: "HC2", name: "Handicap -2", picks: [["1", "Home (-2)"], ["X", "Draw (-2)"], ["2", "Away (+2)"]] },
  { id: "MG", name: "Multi-Goals", picks: ["1-2", "1-3", "2-3", "2-4", "3-5", "4-6"].map((x) => [x, x]) },
  { id: "T1GG", name: "Home Team Goal/No Goal", picks: P2("GG", "NG", "Goal", "No goal") },
  { id: "T1OU15", name: "Home Team Over/Under 1.5", picks: [["O", "Over 1.5"], ["U", "Under 1.5"]] },
  { id: "T2GG", name: "Away Team Goal/No Goal", picks: P2("GG", "NG", "Goal", "No goal") },
  { id: "T2OU15", name: "Away Team Over/Under 1.5", picks: [["O", "Over 1.5"], ["U", "Under 1.5"]] },
  { id: "TFG", name: "Time of First Goal", picks: ["1-15", "16-30", "31-45", "46-60", "61-75", "76-90"].map((x) => [x, x + "'"]).concat([["none", "No goal"]]) },
  { id: "TG", name: "Total Goals", picks: ["0", "1", "2", "3", "4", "5"].map((x) => [x, x]).concat([["6+", "6+"]]) },
  { id: "OE", name: "Total Goals Odd/Even", picks: [["odd", "Odd"], ["even", "Even"]] },
];
export const MARKET_BY_ID = Object.fromEntries(MARKETS.map((m) => [m.id, m]));
export const LIST_MARKETS = ["1X2", "GGNG", "DC", "OU15", "OU25", "OU35"]; // shown in the match list
export const validPick = (m, p) => !!MARKET_BY_ID[m] && MARKET_BY_ID[m].picks.some(([k]) => k === p);
export const pickLabel = (m, p) => (MARKET_BY_ID[m]?.picks.find(([k]) => k === p) || [p, p])[1];

// ---------- probabilities ----------
export function ftGrid(lh, la) {
  const H = halves(lh), A = halves(la), fh = conv(H.p1, H.p2), fa = conv(A.p1, A.p2);
  const g = new Float64Array(W * W);
  for (let i = 0; i < W; i++) for (let j = 0; j < W; j++) g[i * W + j] = fh[i] * fa[j];
  return { g, H, A };
}
const res3 = (h, a) => (h > a ? 0 : h === a ? 1 : 2);
const OVER_K = { 15: 2, 25: 3, 35: 4, 45: 5, 55: 6 };

export function buildFT(g) {
  const r = [0, 0, 0], tg = new Array(2 * W).fill(0), rg = new Array(6).fill(0);
  const ro = {}; for (const k in OVER_K) ro[k] = new Array(6).fill(0);
  const cs = { other: 0 }; csPicks.forEach(([k]) => (cs[k] = 0));
  const hc1 = [0, 0, 0], hc2 = [0, 0, 0];
  let gg = 0, hs = 0, as = 0, h2 = 0, a2 = 0;
  for (let h = 0; h < W; h++) for (let a = 0; a < W; a++) {
    const p = g[h * W + a], rs = res3(h, a), t = h + a, both = h > 0 && a > 0 ? 1 : 0, d = h - a;
    r[rs] += p; tg[t] += p; rg[rs * 2 + both] += p; gg += both * p;
    for (const k in OVER_K) ro[k][rs * 2 + (t >= OVER_K[k] ? 1 : 0)] += p;
    if (h <= 4 && a <= 4) cs[`${h}-${a}`] += p; else cs.other += p;
    hc1[d >= 2 ? 0 : d === 1 ? 1 : 2] += p; hc2[d >= 3 ? 0 : d === 2 ? 1 : 2] += p;
    if (h > 0) hs += p; if (a > 0) as += p; if (h >= 2) h2 += p; if (a >= 2) a2 += p;
  }
  const sum = (a, b) => { let s = 0; for (let i = a; i <= b; i++) s += tg[i]; return s; };
  const m = {
    "1X2": { 1: r[0], X: r[1], 2: r[2] },
    GGNG: { GG: gg, NG: 1 - gg },
    DC: { "1X": r[0] + r[1], 12: r[0] + r[2], X2: r[1] + r[2] },
    OU15: { O: 1 - sum(0, 1), U: sum(0, 1) }, OU25: { O: 1 - sum(0, 2), U: sum(0, 2) }, OU35: { O: 1 - sum(0, 3), U: sum(0, 3) },
    "1X2GG": { "1NG": rg[0], "1GG": rg[1], XNG: rg[2], XGG: rg[3], "2NG": rg[4], "2GG": rg[5] },
    CS: cs, HC1: { 1: hc1[0], X: hc1[1], 2: hc1[2] }, HC2: { 1: hc2[0], X: hc2[1], 2: hc2[2] },
    MG: { "1-2": sum(1, 2), "1-3": sum(1, 3), "2-3": sum(2, 3), "2-4": sum(2, 4), "3-5": sum(3, 5), "4-6": sum(4, 6) },
    T1GG: { GG: hs, NG: 1 - hs }, T1OU15: { O: h2, U: 1 - h2 }, T2GG: { GG: as, NG: 1 - as }, T2OU15: { O: a2, U: 1 - a2 },
    TG: { 0: tg[0], 1: tg[1], 2: tg[2], 3: tg[3], 4: tg[4], 5: tg[5], "6+": sum(6, 2 * W - 1) },
    OE: { odd: tg.reduce((s, x, i) => s + (i % 2 ? x : 0), 0), even: tg.reduce((s, x, i) => s + (i % 2 ? 0 : x), 0) },
  };
  for (const k in OVER_K) {
    const o = ro[k];
    m["1X2OU" + k] = { "1U": o[0], "1O": o[1], XU: o[2], XO: o[3], "2U": o[4], "2O": o[5] };
  }
  return m;
}

const BUCKET = (k, n0) => { // first goal of k uniform goals in a 45' half falls in each 15' bucket
  const q = (x) => Math.pow(x, k);
  return [1 - q(2 / 3), q(2 / 3) - q(1 / 3), q(1 / 3)];
};
export function buildHT(H, A) {
  const ht = new Float64Array(36), htft = new Array(9).fill(0), tb = new Array(7).fill(0);
  let fh = 0, fa = 0, fn = 0;
  for (let a = 0; a <= CAP1; a++) for (let b = 0; b <= CAP1; b++) {
    const w1 = H.p1[a] * A.p1[b], k1 = a + b, hr = res3(a, b), bk = k1 ? BUCKET(k1) : null;
    for (let c = 0; c <= CAP2; c++) for (let d = 0; d <= CAP2; d++) {
      const w = w1 * H.p2[c] * A.p2[d];
      ht[a * 6 + b] += w; htft[hr * 3 + res3(a + c, b + d)] += w;
      if (k1) { fh += (w * a) / k1; fa += (w * b) / k1; tb[0] += w * bk[0]; tb[1] += w * bk[1]; tb[2] += w * bk[2]; }
      else if (c + d) { const k2 = c + d, b2 = BUCKET(k2); fh += (w * c) / k2; fa += (w * d) / k2; tb[3] += w * b2[0]; tb[4] += w * b2[1]; tb[5] += w * b2[2]; }
      else { fn += w; tb[6] += w; }
    }
  }
  let p1 = 0, px = 0, p2 = 0, gg = 0; const cs = { other: 0 };
  ["0-0", "1-0", "0-1", "1-1", "2-0", "0-2", "2-1", "1-2", "2-2"].forEach((k) => (cs[k] = 0));
  for (let a = 0; a <= CAP1; a++) for (let b = 0; b <= CAP1; b++) {
    const p = ht[a * 6 + b]; if (a > b) p1 += p; else if (a === b) px += p; else p2 += p;
    if (a > 0 && b > 0) gg += p;
    const k = `${a}-${b}`; if (k in cs) cs[k] += p; else cs.other += p;
  }
  const hf = {}; R3.forEach((x, i) => R3.forEach((y, j) => (hf[`${x}/${y}`] = htft[i * 3 + j])));
  return {
    HTR: { 1: p1, X: px, 2: p2 }, HTDC: { "1X": p1 + px, 12: p1 + p2, X2: px + p2 },
    GGHT: { GG: gg, NG: 1 - gg }, HTCS: cs, HTFT: hf, FTS: { H: fh, N: fn, A: fa },
    TFG: { "1-15": tb[0], "16-30": tb[1], "31-45": tb[2], "46-60": tb[3], "61-75": tb[4], "76-90": tb[5], none: tb[6] },
  };
}

export function mainMarkets(lh, la) {
  const all = buildFT(ftGrid(lh, la).g), out = {};
  for (const id of LIST_MARKETS) out[id] = all[id];
  return out;
}
export function allMarkets(lh, la) {
  const { g, H, A } = ftGrid(lh, la);
  return { ...buildFT(g), ...buildHT(H, A) };
}

export function toOdds(p, margin) {
  const o = 1 / (Math.max(p, 1e-9) * (1 + margin));
  return Math.round(Math.min(MAX_ODDS, Math.max(MIN_ODDS, o)) * 100) / 100;
}
export function oddsFrom(probs, margin) {
  const out = {};
  for (const m in probs) { out[m] = {}; for (const k in probs[m]) out[m][k] = toOdds(probs[m][k], margin); }
  return out;
}
export const marginFromRtp = (rtp) => 1 / rtp - 1;

// ---------- outcome of a concrete result (same definitions as the probabilities above) ----------
// result = { hg, ag, h1h, h1a, events:[{min, side}] sorted by time }
export function winningPicks(r) {
  const { hg, ag, h1h, h1a } = r, t = hg + ag, rs = res3(hg, ag), hr = res3(h1h, h1a), d = hg - ag;
  const RS = R3[rs], HR = R3[hr], both = hg > 0 && ag > 0 ? "GG" : "NG", dc = (x) => (x === "1" ? ["1X", "12"] : x === "X" ? ["1X", "X2"] : ["12", "X2"]);
  const w = {
    "1X2": [RS], GGNG: [both], DC: dc(RS),
    OU15: [t >= 2 ? "O" : "U"], OU25: [t >= 3 ? "O" : "U"], OU35: [t >= 4 ? "O" : "U"],
    "1X2GG": [RS + both],
    CS: [hg <= 4 && ag <= 4 ? `${hg}-${ag}` : "other"],
    HTR: [HR], HTDC: dc(HR), GGHT: [h1h > 0 && h1a > 0 ? "GG" : "NG"],
    HTCS: [["0-0", "1-0", "0-1", "1-1", "2-0", "0-2", "2-1", "1-2", "2-2"].includes(`${h1h}-${h1a}`) ? `${h1h}-${h1a}` : "other"],
    HTFT: [`${HR}/${RS}`],
    HC1: [d >= 2 ? "1" : d === 1 ? "X" : "2"], HC2: [d >= 3 ? "1" : d === 2 ? "X" : "2"],
    MG: ["1-2", "1-3", "2-3", "2-4", "3-5", "4-6"].filter((k) => { const [a, b] = k.split("-").map(Number); return t >= a && t <= b; }),
    T1GG: [hg > 0 ? "GG" : "NG"], T1OU15: [hg >= 2 ? "O" : "U"], T2GG: [ag > 0 ? "GG" : "NG"], T2OU15: [ag >= 2 ? "O" : "U"],
    TG: [t >= 6 ? "6+" : String(t)], OE: [t % 2 ? "odd" : "even"],
  };
  for (const [k, line] of [["15", 2], ["25", 3], ["35", 4], ["45", 5], ["55", 6]]) w["1X2OU" + k] = [RS + (t >= line ? "O" : "U")];
  const first = r.events[0];
  w.FTS = [first ? (first.side === "h" ? "H" : "A") : "N"];
  w.TFG = [!first ? "none" : first.min <= 15 ? "1-15" : first.min <= 30 ? "16-30" : first.min <= 45 ? "31-45" : first.min <= 60 ? "46-60" : first.min <= 75 ? "61-75" : "76-90"];
  return w;
}
export const pickWon = (market, pick, r) => (winningPicks(r)[market] || []).includes(pick);
