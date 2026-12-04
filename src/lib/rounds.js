import * as L from "../../public/engine/league.js";
import * as M from "../../public/engine/model.js";
import { LEAGUES } from "../../public/engine/leagues.js";
import { hmacHex, sha256Hex } from "../../public/engine/sha256.js";
import { cfg, HttpError } from "./core.js";

export function seedFor(env, lid, idx) {
  if (!env.MASTER_SECRET || String(env.MASTER_SECRET).length < 16) throw new HttpError(500, "config", "MASTER_SECRET is not set");
  return hmacHex(env.MASTER_SECRET, `${lid}:round:${idx}`);
}
const lambdasFor = (lg, idx, m) => { const [h, a] = L.pairings(idx)[m]; return { h, a, ...L.lambdas(lg, L.ratings(lg, L.info(idx).season), h, a) }; };

/** Prices for the match list (main markets). Pure function of (league, round, RTP): never random. */
export function roundOdds(env, lg, idx) {
  const margin = cfg(env).margin;
  return L.pairings(idx).map((_, i) => { const { h, a, lh, la } = lambdasFor(lg, idx, i); return { idx: i, home: h, away: a, odds: M.oddsFrom(M.mainMarkets(lh, la), margin) }; });
}
/** Prices for every market of one match */
export function matchOdds(env, lg, idx, m) {
  const { h, a, lh, la } = lambdasFor(lg, idx, m);
  return { idx: m, home: h, away: a, odds: M.oddsFrom(M.allMarkets(lh, la), cfg(env).margin) };
}

const stripResult = ({ idx, home, away, hg, ag, h1h, h1a, events }) => ({ idx, home, away, hg, ag, h1h, h1a, events });
export function roundView(env, lg, idx, now) {
  const phase = L.phaseOf(lg, idx, now), { season, matchday } = L.info(idx), k = L.kickoff(lg, idx);
  const view = { league: lg.id, round_id: idx, kickoff: k, season, matchday, phase, matches: roundOdds(env, lg, idx) };
  if (phase === "live" || phase === "finished") {
    // bets on this round are closed, so results can be sent at kick-off; the browser plays them out by the clock
    const res = L.simulateRound(lg, seedFor(env, lg.id, idx), idx);
    view.matches = view.matches.map((m, i) => ({ ...m, ...stripResult(res[i]) }));
  }
  return view;
}

export const lastFinished = (lg, now) => { const i = L.idxAt(lg, now); return L.phaseOf(lg, i, now) === "finished" ? i : i - 1; };

/** Fetch (or create, once finished) the stored result row for a round. */
export async function getRound(env, lg, idx, now) {
  if (L.phaseOf(lg, idx, now) !== "finished") return null;
  let row = await env.DB.prepare("SELECT * FROM rounds WHERE league=?1 AND round_id=?2").bind(lg.id, idx).first();
  if (!row) {
    const seed = seedFor(env, lg.id, idx), { season, week } = L.info(idx);
    await env.DB.prepare("INSERT OR IGNORE INTO rounds(league,round_id,season,week,commit_hash,seed,results_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)")
      .bind(lg.id, idx, season, week, sha256Hex(seed), seed, JSON.stringify(L.simulateRound(lg, seed, idx).map(stripResult)), now).run();
    row = await env.DB.prepare("SELECT * FROM rounds WHERE league=?1 AND round_id=?2").bind(lg.id, idx).first();
  }
  return { ...row, matches: JSON.parse(row.results_json) };
}

export async function ensureSeason(env, lg, season, now) {
  const first = season * L.ROUNDS_PER_SEASON, last = Math.min(lastFinished(lg, now), first + L.ROUNDS_PER_SEASON - 1);
  if (last < first) return;
  const have = await env.DB.prepare("SELECT round_id FROM rounds WHERE league=?1 AND round_id BETWEEN ?2 AND ?3").bind(lg.id, first, last).all();
  const set = new Set(have.results.map((r) => r.round_id));
  for (let i = first; i <= last; i++) if (!set.has(i)) await getRound(env, lg, i, now);
}

export async function standings(env, lg, now) {
  const season = L.info(L.idxAt(lg, now)).season;
  await ensureSeason(env, lg, season, now);
  const first = season * L.ROUNDS_PER_SEASON, last = lastFinished(lg, now);
  const rows = await env.DB.prepare("SELECT results_json FROM rounds WHERE league=?1 AND round_id>=?2 AND round_id<=?3 ORDER BY round_id").bind(lg.id, first, Math.max(last, first - 1)).all();
  const table = lg.teams.map((_, i) => L.emptyRow(i));
  for (const r of rows.results) L.applyResults(table, JSON.parse(r.results_json));
  return { league: lg.id, season, played_weeks: rows.results.length, rows: L.sortTable(table) };
}

export async function recentResults(env, lg, now, limit = 5) {
  const last = lastFinished(lg, now), out = [];
  for (let i = last; i > last - limit && i >= 0; i--) {
    const r = await getRound(env, lg, i, now);
    if (r) out.push({ round_id: i, kickoff: L.kickoff(lg, i), season: r.season, matchday: r.week + 1, matches: r.matches });
  }
  return out;
}

export function overview(env, lg, now) {
  const cur = L.idxAt(lg, now), cfgv = cfg(env);
  const live = L.phaseOf(lg, cur, now) === "live" ? roundView(env, lg, cur, now) : null;
  const slots = [];
  for (let i = cur + 1; i <= cur + cfgv.slotsAhead; i++) slots.push({ round_id: i, kickoff: L.kickoff(lg, i), matchday: L.info(i).matchday, phase: L.phaseOf(lg, i, now) });
  return { league: lg.id, now, live, slots };
}
export { LEAGUES };
