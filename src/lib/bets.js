import * as L from "../../public/engine/league.js";
import * as O from "../../public/engine/odds.js";
import { HttpError, cfg, nowSec } from "./core.js";
import { roundMarkets, getRound } from "./rounds.js";

const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => x.toString(16).padStart(2, "0")).join("");

export async function placeBet(env, user, body) {
  const c = cfg(env), now = nowSec();
  const stake = Math.round(Number(body.stake_kes) * 100);
  if (!Number.isInteger(stake) || stake < c.minStake || stake > c.maxStake)
    throw new HttpError(400, "stake", `Stake must be between KES ${c.minStake / 100} and KES ${c.maxStake / 100}`);
  const round = Number(body.round), cur = L.roundAt(now);
  if (!Number.isInteger(round) || round < cur || round > cur + 1) throw new HttpError(400, "round", "That round is not open for betting");
  if (now >= L.roundTimes(round).closes) throw new HttpError(409, "closed", "Betting for this round has closed");
  const legs = body.legs;
  if (!Array.isArray(legs) || legs.length < 1 || legs.length > c.maxLegs) throw new HttpError(400, "legs", `Pick 1 to ${c.maxLegs} selections`);
  if (new Set(legs.map((l) => l.match)).size !== legs.length) throw new HttpError(400, "legs", "Only one selection per match");

  const mk = roundMarkets(env, round);
  let total = 1;
  const priced = legs.map((l) => {
    const m = Number.isInteger(l.match) ? mk[l.match] : null;
    if (!m || !O.validPick(l.market, l.pick)) throw new HttpError(400, "legs", "Invalid selection");
    const odds = m.odds[l.market][l.pick];
    total *= odds;
    return { match: l.match, market: l.market, pick: l.pick, odds };
  });
  total = Math.round(total * 100) / 100;

  if (user.self_excluded_until && user.self_excluded_until > now) throw new HttpError(403, "excluded", "Your account is on a self-exclusion break");
  const day = await env.DB.prepare("SELECT COALESCE(SUM(stake_cents),0) AS s FROM bets WHERE user_id=?1 AND created_at>?2").bind(user.id, now - 86400).first();
  if (day.s + stake > user.daily_limit_cents) throw new HttpError(403, "limit", "This would pass your daily stake limit");

  const id = rand(8);
  const stmts = [
    env.DB.prepare("INSERT INTO bets(id,user_id,round_id,stake_cents,total_odds,status,created_at) SELECT ?1,?2,?3,?4,?5,'pending',?6 FROM users WHERE id=?2 AND balance_cents>=?4")
      .bind(id, user.id, round, stake, total, now),
    env.DB.prepare("UPDATE users SET balance_cents=balance_cents-?2 WHERE id=?1 AND EXISTS(SELECT 1 FROM bets WHERE id=?3)").bind(user.id, stake, id),
    ...priced.map((l) =>
      env.DB.prepare("INSERT INTO bet_legs(bet_id,match_idx,market,pick,odds) SELECT ?1,?2,?3,?4,?5 WHERE EXISTS(SELECT 1 FROM bets WHERE id=?1)")
        .bind(id, l.match, l.market, l.pick, l.odds)),
    env.DB.prepare("INSERT INTO ledger(user_id,type,amount_cents,balance_after_cents,ref,created_at) SELECT ?1,'stake',?2,balance_cents,?3,?4 FROM users WHERE id=?1 AND EXISTS(SELECT 1 FROM bets WHERE id=?5)")
      .bind(user.id, -stake, "stake:" + id, now, id),
  ];
  await env.DB.batch(stmts);
  const made = await env.DB.prepare("SELECT 1 AS ok FROM bets WHERE id=?1").bind(id).first();
  if (!made) throw new HttpError(402, "funds", "Not enough balance");
  const u = await env.DB.prepare("SELECT balance_cents FROM users WHERE id=?1").bind(user.id).first();
  return { bet_id: id, total_odds: total, stake_cents: stake, potential_cents: Math.min(Math.floor((stake * Math.round(total * 100)) / 100), c.maxPayout), balance_cents: u.balance_cents };
}

export async function listBets(env, user, limit = 30) {
  const bets = await env.DB.prepare("SELECT * FROM bets WHERE user_id=?1 ORDER BY created_at DESC, id LIMIT ?2").bind(user.id, limit).all();
  if (!bets.results.length) return [];
  const ids = bets.results.map((b) => b.id);
  const legs = await env.DB.prepare(`SELECT * FROM bet_legs WHERE bet_id IN (${ids.map((_, i) => "?" + (i + 1)).join(",")}) ORDER BY match_idx`).bind(...ids).all();
  const by = {};
  for (const l of legs.results) (by[l.bet_id] ||= []).push(l);
  return bets.results.map((b) => ({ ...b, legs: by[b.id] || [] }));
}

/** Settle every pending bet whose round has finished. Safe to run concurrently / repeatedly. */
export async function settleDue(env, now = nowSec()) {
  const c = cfg(env), cur = L.roundAt(now);
  const due = await env.DB.prepare("SELECT DISTINCT round_id FROM bets WHERE status='pending' AND round_id<?1 ORDER BY round_id LIMIT 20").bind(cur).all();
  let settled = 0;
  for (const { round_id } of due.results) {
    const round = await getRound(env, round_id, now);
    if (!round) continue;
    const pend = await env.DB.prepare("SELECT * FROM bets WHERE status='pending' AND round_id=?1").bind(round_id).all();
    for (const bet of pend.results) {
      const legs = (await env.DB.prepare("SELECT * FROM bet_legs WHERE bet_id=?1").bind(bet.id).all()).results;
      let allWon = true;
      const legStmts = legs.map((l) => {
        const m = round.matches[l.match_idx];
        const won = O.legWon(l.market, l.pick, m.hg, m.ag);
        if (!won) allWon = false;
        return env.DB.prepare("UPDATE bet_legs SET result=?3 WHERE bet_id=?1 AND match_idx=?2").bind(bet.id, l.match_idx, won ? "won" : "lost");
      });
      const payout = allWon ? Math.min(Math.floor((bet.stake_cents * Math.round(bet.total_odds * 100)) / 100), c.maxPayout) : 0;
      const stmts = [];
      if (allWon) stmts.push(
        env.DB.prepare("INSERT INTO ledger(user_id,type,amount_cents,balance_after_cents,ref,created_at) SELECT ?1,'payout',?2,balance_cents+?2,?3,?4 FROM users WHERE id=?1")
          .bind(bet.user_id, payout, "payout:" + bet.id, now),
        env.DB.prepare("UPDATE users SET balance_cents=balance_cents+?2 WHERE id=?1").bind(bet.user_id, payout),
      );
      stmts.push(
        env.DB.prepare("UPDATE bets SET status=?2, payout_cents=?3, settled_at=?4 WHERE id=?1 AND status='pending'").bind(bet.id, allWon ? "won" : "lost", payout, now),
        ...legStmts,
      );
      try { await env.DB.batch(stmts); settled++; } catch (e) { if (!String(e.message).includes("UNIQUE")) throw e; }
    }
    await env.DB.prepare("UPDATE rounds SET settled_at=?2 WHERE round_id=?1 AND settled_at IS NULL").bind(round_id, now).run();
  }
  return settled;
}
