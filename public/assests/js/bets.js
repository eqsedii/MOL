import { S, $, $$, esc, kes, api, now, hhmm, needLogin } from "./core.js";
import { boot, paintChip } from "./layout.js";
import { confetti, countUp, reveal } from "./fx.js";
import { leagueById } from "/engine/leagues.js";
import * as L from "/engine/league.js";
import * as M from "/engine/model.js";

await boot(); if (needLogin()) throw new Error("login");
const el = $("#view"); el.innerHTML = '<div class="sk"></div>'.repeat(3);
let bets = [], live = new Map();

// "Instant resulting": some legs are decided before full time (GG, Over, first goal, half-time markets...)
function early(mk, pk, m, minute, over) {
  const s = L.scoreAt(m, minute), t = s.hg + s.ag, first = m.events[0] && m.events[0].min <= minute ? m.events[0] : null, w = (b) => (b ? "won" : "lost");
  if (over) return w(M.pickWon(mk, pk, m));
  if (mk === "GGNG" && s.hg > 0 && s.ag > 0) return w(pk === "GG");
  const ou = { OU15: 2, OU25: 3, OU35: 4 }[mk]; if (ou && t >= ou) return w(pk === "O");
  if (mk === "T1GG" && s.hg > 0) return w(pk === "GG"); if (mk === "T2GG" && s.ag > 0) return w(pk === "GG");
  if (mk === "T1OU15" && s.hg >= 2) return w(pk === "O"); if (mk === "T2OU15" && s.ag >= 2) return w(pk === "O");
  if (mk === "FTS" && first) return w(pk === (first.side === "h" ? "H" : "A"));
  if (mk === "TFG" && first) return w(M.pickWon(mk, pk, { ...m, events: [first] }));
  if (["HTR", "HTDC", "GGHT", "HTCS"].includes(mk) && minute >= 45) return w(M.pickWon(mk, pk, m));
  return null;
}
const mark = (r) => (r === "won" ? "✓" : r === "lost" ? "✗" : "");

function paint() {
  if (!bets.length) { el.innerHTML = `<div class="empty">No bets yet.<br><br><a class="btn sm" href="/league.html?l=english">Pick some odds</a></div>`; return; }
  el.innerHTML = bets.map((b) => {
    const lg = leagueById(b.league), pend = b.status === "pending", lv = live.get(b.league + ":" + b.round_id);
    const ck = lv ? L.clock(now() - lv.kickoff) : null;
    return `<div class="card reveal" data-b="${b.id}"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b class="num">${esc(lg.name)} · MD ${L.info(b.round_id).matchday}</b>
    <span class="pill ${b.status === "won" ? "win" : b.status === "lost" ? "loss" : ck && !ck.over ? "live" : "pend"}">${pend ? (ck && !ck.over ? "● LIVE " + ck.label : "OPEN") : b.status.toUpperCase()}</span></div>
    <div class="dim small" style="margin-bottom:4px">${hhmm(L.kickoff(lg, b.round_id))} · stake ${kes(b.stake_cents)} · odds ${b.total_odds.toFixed(2)}</div>
    ${b.legs.map((l) => { const [h, a] = L.pairings(b.round_id)[l.match_idx], r = l.result || (pend && lv && ck.minute > 0 ? early(l.market, l.pick, lv.matches[l.match_idx], ck.minute, ck.over) : null);
      return `<div class="leg"><div><b>${esc(M.pickLabel(l.market, l.pick))}</b><small>${esc(M.MARKET_BY_ID[l.market].name)} · ${esc(lg.teams[h].name)} v ${esc(lg.teams[a].name)}</small></div><b class="num ${r === "won" ? "won" : r === "lost" ? "lost" : ""}">${l.odds.toFixed(2)} ${mark(r)}</b></div>`; }).join("")}
    ${b.status === "won" ? `<div class="won num" style="margin-top:10px;font-size:18px">Won <span class="amt" data-v="${b.payout_cents}">${kes(b.payout_cents)}</span></div>` : pend ? `<div class="dim small" style="margin-top:8px">Possible win ${kes(Math.floor(b.stake_cents * Math.round(b.total_odds * 100) / 100))}</div>` : ""}</div>`;
  }).join("");
  reveal(el);
}

async function load() {
  const { bets: list } = await api("/bets"); bets = list;
  const seen = new Set(JSON.parse(localStorage.getItem("mol_seen") || "[]")), fresh = bets.filter((b) => b.status === "won" && !seen.has(b.id));
  paint();
  if (fresh.length) {
    const total = fresh.reduce((s, b) => s + b.payout_cents, 0); confetti(innerWidth / 2, innerHeight / 3, 160);
    const c = document.createElement("div"); c.className = "card"; c.style.cssText = "text-align:center;border-color:#2bd67b;box-shadow:0 0 30px #2bd67b33"; c.innerHTML = `<div class="dim">🎉 You won</div><div class="clock won" id="wamt" style="font-size:34px">KES 0</div>`;
    el.prepend(c); countUp($("#wamt"), total / 100, { fmt: (v) => "KES " + v.toLocaleString("en-KE", { maximumFractionDigits: 2 }) });
    localStorage.setItem("mol_seen", JSON.stringify([...seen, ...fresh.map((b) => b.id)].slice(-200)));
  }
  await loadUser(); 
}
async function loadLive() { // pull results for rounds that are playing so legs can resolve early
  const need = new Set(bets.filter((b) => b.status === "pending").map((b) => b.league + ":" + b.round_id));
  for (const key of need) {
    const [lid, r] = key.split(":"), lg = leagueById(lid), ph = L.phaseOf(lg, Number(r), now());
    if (ph === "live" && !live.has(key)) { try { live.set(key, await api(`/league/${lid}/round/${r}`)); } catch {} }
  }
}
async function loadUser() { try { S.user = await api("/me"); paintChip(); } catch {} }
await load(); await loadLive(); paint();
let lastRefresh = now();
setInterval(async () => {
  const pending = bets.some((b) => b.status === "pending"); if (!pending) return;
  const due = bets.some((b) => b.status === "pending" && now() > L.kickoff(leagueById(b.league), b.round_id) + L.LIVE + 2);
  if (due && now() - lastRefresh > 5) { lastRefresh = now(); await load(); }
  await loadLive(); paint();
}, 1000);
