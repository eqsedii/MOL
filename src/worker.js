import * as L from "../public/engine/league.js";
import * as M from "../public/engine/model.js";
import { LEAGUES, leagueById } from "../public/engine/leagues.js";
import { HttpError, cfg, nowSec, preflight, readJson, respond } from "./lib/core.js";
import { login, publicUser, register, requireUser } from "./lib/auth.js";
import { ensureSeason, getRound, lastFinished, matchOdds, overview, recentResults, roundView, standings } from "./lib/rounds.js";
import { listBets, placeBet, settleDue } from "./lib/bets.js";

const league = (id) => { const lg = leagueById(id); if (!lg) throw new HttpError(404, "league", "Unknown league"); return lg; };

async function route(request, env, url) {
  const now = nowSec(), c = cfg(env), p = url.pathname, m = request.method;

  if (m === "GET" && p === "/api/health") return { ok: true, now, demo: c.demo, rtp: c.rtp, limits: { min_stake_cents: c.minStake, max_stake_cents: c.maxStake, max_legs: c.maxLegs, max_payout_cents: c.maxPayout } };

  // ---- public league data ----
  let r;
  if (m === "GET" && (r = /^\/api\/league\/([a-z]+)\/overview$/.exec(p))) return overview(env, league(r[1]), now);
  if (m === "GET" && (r = /^\/api\/league\/([a-z]+)\/round\/(\d+)$/.exec(p))) {
    const lg = league(r[1]), idx = Number(r[2]), cur = L.idxAt(lg, now);
    if (idx < 0 || idx > cur + c.slotsAhead) throw new HttpError(404, "no_round", "Unknown round");
    return roundView(env, lg, idx, now);
  }
  if (m === "GET" && (r = /^\/api\/league\/([a-z]+)\/match\/(\d+)\/(\d+)$/.exec(p))) {
    const lg = league(r[1]), idx = Number(r[2]), mi = Number(r[3]), cur = L.idxAt(lg, now);
    if (idx < 0 || idx > cur + c.slotsAhead || mi < 0 || mi >= L.MATCHES) throw new HttpError(404, "no_round", "Unknown match");
    return { league: lg.id, round_id: idx, kickoff: L.kickoff(lg, idx), phase: L.phaseOf(lg, idx, now), ...matchOdds(env, lg, idx, mi) };
  }
  if (m === "GET" && (r = /^\/api\/league\/([a-z]+)\/table$/.exec(p))) return standings(env, league(r[1]), now);
  if (m === "GET" && (r = /^\/api\/league\/([a-z]+)\/results$/.exec(p)))
    return { rounds: await recentResults(env, league(r[1]), now, Math.min(12, Number(url.searchParams.get("limit")) || 6)) };
  if (m === "GET" && p === "/api/recent") { // latest finished scores across leagues for the home-page ticker
    const out = [];
    for (const lg of LEAGUES) {
      const last = lastFinished(lg, now), round = last >= 0 ? await getRound(env, lg, last, now) : null;
      if (round) for (const x of round.matches.slice(0, 4)) out.push({ league: lg.id, home: x.home, away: x.away, hg: x.hg, ag: x.ag });
    }
    return { results: out };
  }

  if (m === "POST" && p === "/api/register") { if (!c.demo) throw new HttpError(403, "closed", "Registration is not open yet"); return register(env, await readJson(request)); }
  if (m === "POST" && p === "/api/login") return login(env, await readJson(request));

  // ---- everything below needs a session ----
  if (p === "/api/me" || p === "/api/bets" || p === "/api/bet" || p.startsWith("/api/demo") || p === "/api/limits" || p === "/api/self-exclude") {
    const user = await requireUser(request, env);
    if (m === "GET" && p === "/api/me") { await settleDue(env, now); return publicUser(await env.DB.prepare("SELECT * FROM users WHERE id=?1").bind(user.id).first()); }
    if (m === "GET" && p === "/api/bets") { await settleDue(env, now); return { bets: await listBets(env, user) }; }
    if (m === "POST" && p === "/api/bet") return placeBet(env, user, await readJson(request));
    if (m === "POST" && p === "/api/demo-topup") {
      if (!c.demo) throw new HttpError(403, "not_demo", "Not available");
      if (user.balance_cents >= c.demoBalance) throw new HttpError(400, "enough", "You already have enough play money");
      if (user.last_topup_at && now - user.last_topup_at < 3600) throw new HttpError(429, "wait", "You can top up play money once an hour");
      const add = c.demoBalance - user.balance_cents;
      await env.DB.batch([
        env.DB.prepare("INSERT INTO ledger(user_id,type,amount_cents,balance_after_cents,ref,created_at) VALUES(?1,'demo_credit',?2,?3,?4,?5)").bind(user.id, add, c.demoBalance, `demo:${user.id}:${now}`, now),
        env.DB.prepare("UPDATE users SET balance_cents=?2,last_topup_at=?3 WHERE id=?1").bind(user.id, c.demoBalance, now),
      ]);
      return { balance_cents: c.demoBalance };
    }
    if (m === "POST" && p === "/api/limits") {
      const kes = Math.round(Number((await readJson(request)).daily_limit_kes));
      if (!(kes >= 100 && kes <= 50000)) throw new HttpError(400, "limit", "Daily limit must be KES 100 to 50,000");
      await env.DB.prepare("UPDATE users SET daily_limit_cents=?2 WHERE id=?1").bind(user.id, kes * 100).run();
      return { daily_limit_cents: kes * 100 };
    }
    if (m === "POST" && p === "/api/self-exclude") {
      const days = Number((await readJson(request)).days);
      if (![1, 7, 30, 180, 365].includes(days)) throw new HttpError(400, "days", "Choose 1, 7, 30, 180 or 365 days");
      const until = Math.max(user.self_excluded_until || 0, now + days * 86400);
      await env.DB.prepare("UPDATE users SET self_excluded_until=?2 WHERE id=?1").bind(user.id, until).run();
      return { self_excluded_until: until };
    }
  }
  throw new HttpError(404, "not_found", "Not found");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
    if (request.method === "OPTIONS") return preflight(request, env);
    try { return respond(request, env, await route(request, env, url)); }
    catch (e) {
      if (e instanceof HttpError) return respond(request, env, { error: e.code, message: e.message }, e.status);
      console.error("unhandled", (e && e.stack) || e);
      return respond(request, env, { error: "server", message: "Something went wrong" }, 500);
    }
  },
  // Every minute: settle finished rounds, keep every league's season table complete, tidy old sessions.
  async scheduled(event, env) {
    const now = nowSec();
    await settleDue(env, now);
    for (const lg of LEAGUES) await ensureSeason(env, lg, L.info(L.idxAt(lg, now)).season, now);
    if (new Date(now * 1000).getUTCMinutes() === 0) await env.DB.prepare("DELETE FROM sessions WHERE expires_at<?1").bind(now).run();
  },
};
