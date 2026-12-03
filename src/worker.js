import * as L from "../public/engine/league.js";
import { TEAMS } from "../public/engine/teams.js";
import { HttpError, cfg, nowSec, preflight, readJson, respond } from "./lib/core.js";
import { login, publicUser, register, requireUser } from "./lib/auth.js";
import { getRound, recentResults, roundView, standings, ensureSeason } from "./lib/rounds.js";
import { listBets, placeBet, settleDue } from "./lib/bets.js";

async function route(request, env, url) {
  const now = nowSec(), c = cfg(env), p = url.pathname, m = request.method;

  if (m === "GET" && p === "/api/health") return { ok: true, now, demo: c.demo };

  if (m === "GET" && p === "/api/state") {
    const cur = L.roundAt(now);
    return {
      now, demo: c.demo, teams: TEAMS.map((t) => ({ name: t.name, code: t.code })),
      timing: { round: L.ROUND_SECONDS, bet: L.BET_SECONDS, play: L.PLAY_SECONDS },
      limits: { min_stake_cents: c.minStake, max_stake_cents: c.maxStake, max_legs: c.maxLegs, max_payout_cents: c.maxPayout },
      current: roundView(env, cur, now), next: roundView(env, cur + 1, now),
    };
  }
  if (m === "GET" && p === "/api/table") return standings(env, now);
  if (m === "GET" && p === "/api/results") return { rounds: await recentResults(env, now, Math.min(10, Number(url.searchParams.get("limit")) || 5)) };

  const rm = /^\/api\/round\/(\d+)$/.exec(p);
  if (m === "GET" && rm) {
    const idx = Number(rm[1]), phase = L.phaseAt(idx, now);
    if (idx < 0 || idx > L.roundAt(now) + 1) throw new HttpError(404, "no_round", "Unknown round");
    if (phase !== "finished") { const v = roundView(env, idx, now); return { round_id: idx, phase, commit: v.commit, revealed: false }; }
    const r = await getRound(env, idx, now);
    return { round_id: idx, phase, revealed: true, season: r.season, week: r.week + 1, commit: r.commit_hash, seed: r.seed,
      matches: r.matches.map(({ idx, home, away, hg, ag }) => ({ idx, home, away, hg, ag })) };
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
    try {
      return respond(request, env, await route(request, env, url));
    } catch (e) {
      if (e instanceof HttpError) return respond(request, env, { error: e.code, message: e.message }, e.status);
      console.error("unhandled", e && e.stack || e);
      return respond(request, env, { error: "server", message: "Something went wrong" }, 500);
    }
  },
  // Runs every minute: settle finished rounds, keep the season table complete, tidy old sessions.
  async scheduled(event, env) {
    const now = nowSec();
    await settleDue(env, now);
    await ensureSeason(env, L.roundInfo(L.roundAt(now)).season, now);
    if (new Date(now * 1000).getUTCMinutes() === 0) await env.DB.prepare("DELETE FROM sessions WHERE expires_at<?1").bind(now).run();
  },
};
