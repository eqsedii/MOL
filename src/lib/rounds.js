import * as L from "../../public/engine/league.js";
import * as O from "../../public/engine/odds.js";
import { TEAMS } from "../../public/engine/teams.js";
import { hmacHex, sha256Hex } from "../../public/engine/sha256.js";
import { cfg, HttpError } from "./core.js";

export function seedFor(env, idx) {
  if (!env.MASTER_SECRET || String(env.MASTER_SECRET).length < 16) throw new HttpError(500, "config", "MASTER_SECRET is not set");
  return hmacHex(env.MASTER_SECRET, "round:" + idx);
}
export const commitFor = (env, idx) => sha256Hex(seedFor(env, idx));

/** Odds for each match of a round. Pure function of (round index, margin): never random. */
export function roundMarkets(env, idx) {
  const { season, week } = L.roundInfo(idx);
  const rat = L.seasonRatings(season), margin = cfg(env).margin;
  return L.fixtures()[week].map(([h, a], i) => {
    const { lh, la } = L.lambdas(rat, h, a);
    return { idx: i, home: h, away: a, odds: O.markets(lh, la, margin).odds };
  });
}

export function roundView(env, idx, now) {
  const t = L.roundTimes(idx), phase = L.phaseAt(idx, now), { season, week } = L.roundInfo(idx);
  const matches = roundMarkets(env, idx);
  const view = { round_id: idx, season, week: week + 1, phase, ...t, commit: commitFor(env, idx), matches };
  if (phase === "playing") {
    // Only reveal events up to the current in-game minute (bets are closed by now).
    const minute = Math.min(90, Math.floor(((now - t.closes) / L.PLAY_SECONDS) * 90));
    const sim = L.simulateRound(seedFor(env, idx), idx);
    view.minute = minute;
    view.matches = matches.map((m, i) => {
      const shown = sim[i].events.filter((e) => e.min <= minute);
      return { ...m, hg: shown.filter((e) => e.side === "h").length, ag: shown.filter((e) => e.side === "a").length, events: shown };
    });
  }
  return view;
}

/** Fetch (or create, once finished) the stored result row for a round. */
export async function getRound(env, idx, now) {
  if (L.phaseAt(idx, now) !== "finished") return null;
  let row = await env.DB.prepare("SELECT * FROM rounds WHERE round_id=?1").bind(idx).first();
  if (!row) {
    const seed = seedFor(env, idx), { season, week } = L.roundInfo(idx);
    await env.DB.prepare("INSERT OR IGNORE INTO rounds(round_id,season,week,commit_hash,seed,results_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)")
      .bind(idx, season, week, sha256Hex(seed), seed, JSON.stringify(L.simulateRound(seed, idx)), now).run();
    row = await env.DB.prepare("SELECT * FROM rounds WHERE round_id=?1").bind(idx).first();
  }
  return { ...row, matches: JSON.parse(row.results_json) };
}

/** Make sure every finished round of the season exists in the DB (cheap; ≤38 rows). */
export async function ensureSeason(env, season, now) {
  const first = season * L.ROUNDS_PER_SEASON, last = Math.min(L.roundAt(now) - 1, first + L.ROUNDS_PER_SEASON - 1);
  if (last < first) return;
  const have = await env.DB.prepare("SELECT round_id FROM rounds WHERE round_id BETWEEN ?1 AND ?2").bind(first, last).all();
  const set = new Set(have.results.map((r) => r.round_id));
  for (let i = first; i <= last; i++) if (!set.has(i)) await getRound(env, i, now);
}

export async function standings(env, now) {
  const cur = L.roundAt(now), { season } = L.roundInfo(cur);
  await ensureSeason(env, season, now);
  const first = season * L.ROUNDS_PER_SEASON;
  const rows = await env.DB.prepare("SELECT results_json FROM rounds WHERE round_id>=?1 AND round_id<?2 ORDER BY round_id")
    .bind(first, cur).all();
  const table = TEAMS.map((_, i) => L.emptyRow(i));
  for (const r of rows.results) L.applyResults(table, JSON.parse(r.results_json));
  return { season, played_weeks: rows.results.length, rows: L.sortTable(table) };
}

export async function recentResults(env, now, limit = 5) {
  const cur = L.roundAt(now), out = [];
  for (let i = cur - 1; i > cur - 1 - limit && i >= 0; i--) {
    const r = await getRound(env, i, now);
    if (r) out.push({ round_id: i, season: r.season, week: r.week + 1, matches: r.matches.map(({ idx, home, away, hg, ag }) => ({ idx, home, away, hg, ag })) });
  }
  return out;
}
