import { S, $, esc, api, params } from "./core.js";
import { boot, leagueTabs, seg } from "./layout.js";
import { jersey } from "./jersey.js";
import { LEAGUES, leagueById } from "/engine/leagues.js";

const lg = leagueById(params().l) || LEAGUES[0]; document.title = `${lg.name} table · MoneyOdds League`;
$("#tabs").innerHTML = leagueTabs(lg.id, "standings"); $("#seg").innerHTML = seg("standings", lg.id);
await boot();
const el = $("#view"); el.innerHTML = '<div class="sk"></div>'.repeat(3);
async function load() {
  try {
    const t = await api(`/league/${lg.id}/table`);
    el.innerHTML = `<div class="card"><div style="display:flex;justify-content:space-between;margin-bottom:8px"><b class="num">Season ${t.season + 1}</b><span class="pill">${t.played_weeks} / 38 matchdays</span></div>
    <table><tr><th>#</th><th class="t">Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th></tr>
    ${t.rows.map((r, i) => { const T = lg.teams[r.team], gd = r.gf - r.ga; return `<tr class="${i < 4 ? "z1" : i < 6 ? "z2" : i >= 17 ? "z3" : ""}"><td>${i + 1}</td><td class="t">${jersey(T.c1, T.c2, 18)}<span>${esc(T.name)}</span></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${gd > 0 ? "+" : ""}${gd}</td><td class="pts">${r.pts}</td></tr>`; }).join("")}</table></div>
    <p class="small dim" style="text-align:center">Green: top 4 · Blue: 5th–6th · Red: bottom 3. The table updates after every full-time.</p>`;
  } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}
await load(); setInterval(load, 60000);
