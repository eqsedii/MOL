import { S, $, esc, api, params, hhmm } from "./core.js";
import { boot, leagueTabs, seg } from "./layout.js";
import { jersey } from "./jersey.js";
import { reveal } from "./fx.js";
import { LEAGUES, leagueById } from "/engine/leagues.js";
import * as L from "/engine/league.js";

const lg = leagueById(params().l) || LEAGUES[0]; document.title = `${lg.name} results · MoneyOdds League`;
$("#tabs").innerHTML = leagueTabs(lg.id, "results"); $("#seg").innerHTML = seg("results", lg.id);
await boot();
const el = $("#view"); el.innerHTML = '<div class="sk"></div>'.repeat(4);
async function load() {
  try {
    const { rounds } = await api(`/league/${lg.id}/results?limit=8`);
    el.innerHTML = rounds.length ? rounds.map((r) => `<div class="card reveal"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><b class="num">Matchday ${r.matchday}</b><span class="dim small">${hhmm(r.kickoff)}</span></div>
    ${r.matches.map((m) => { const H = lg.teams[m.home], A = lg.teams[m.away]; return `<div class="leg" style="align-items:center"><span style="display:flex;gap:8px;align-items:center;flex:1;min-width:0">${jersey(H.c1, H.c2, 20)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(H.name)}</span></span><span style="text-align:center"><b class="num" style="font-size:17px">${m.hg} - ${m.ag}</b><small class="dim" style="display:block;font-size:10px">HT ${m.h1h}-${m.h1a}</small></span><span style="display:flex;gap:8px;align-items:center;justify-content:flex-end;flex:1;min-width:0"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(A.name)}</span>${jersey(A.c1, A.c2, 20)}</span></div>`; }).join("")}</div>`).join("") : `<div class="empty">Results will appear after the first full-time whistle.</div>`;
    reveal(el);
  } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}
await load(); setInterval(load, 60000);
