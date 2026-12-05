import { S, $, $$, esc, api, params, now, hhmm, mmss, toast } from "./core.js";
import { boot } from "./layout.js";
import { jersey } from "./jersey.js";
import { slip, mountSlip, syncButtons } from "./slip.js";
import { LEAGUES, leagueById } from "/engine/leagues.js";
import * as L from "/engine/league.js";
import * as M from "/engine/model.js";

const p = params(), lg = leagueById(p.l) || LEAGUES[0], r = Number(p.r), mi = Number(p.m);
await boot(); mountSlip(S.health);
const el = $("#view"); el.innerHTML = `<div style="padding-top:14px">${'<div class="sk"></div>'.repeat(5)}</div>`;
let d;
try { d = await api(`/league/${lg.id}/match/${r}/${mi}`); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}<br><br><a class="btn sm" href="/league.html?l=${lg.id}">Back to matches</a></div>`; throw e; }
const H = lg.teams[d.home], A = lg.teams[d.away];
document.title = `${H.name} v ${A.name} · MoneyOdds League`;
const isOpen = () => L.phaseOf(lg, r, now()) === "open";

el.innerHTML = `<div style="padding-top:12px"><a href="/league.html?l=${lg.id}" class="dim small">← ${esc(lg.name)}</a></div>
<div class="card mhead"><div class="t">${jersey(H.c1, H.c2, 44)}<span>${esc(H.name)}</span></div><div><div class="dim small">${hhmm(d.kickoff)}</div><div class="cd" id="cd" style="text-align:center"></div></div><div class="t">${jersey(A.c1, A.c2, 44)}<span>${esc(A.name)}</span></div></div>
<div id="closed" class="card small" hidden>Betting is closed for this match. <a href="/league.html?l=${lg.id}" style="color:var(--gold2)">See upcoming kick-offs →</a></div>
${M.MARKETS.map((mk, i) => `<div class="mkt ${i < 3 ? "open" : ""}"><button data-t>${esc(mk.name)}</button><div class="picks ${mk.picks.length === 2 ? "g2" : mk.picks.length >= 10 ? "g5" : ""}">
${mk.picks.map(([pk, pl]) => `<button class="od" data-m="${mi}" data-mk="${mk.id}" data-pk="${pk}" data-odd="${d.odds[mk.id][pk]}"><i>${esc(pl)}</i><b>${d.odds[mk.id][pk].toFixed(2)}</b></button>`).join("")}</div></div>`).join("")}`;

function gate() {
  const open = isOpen(), cd = $("#cd");
  $$(".od").forEach((b) => (b.disabled = !open)); $("#closed").hidden = open;
  const left = d.kickoff - L.CLOSE_BEFORE - now();
  cd.textContent = open ? mmss(left) : "closed"; cd.classList.toggle("hot", open && left <= 10);
}
gate(); syncButtons(); setInterval(gate, 1000);
el.addEventListener("click", (e) => {
  const t = e.target.closest("[data-t]"); if (t) return t.parentElement.classList.toggle("open");
  const od = e.target.closest(".od"); if (!od || od.disabled) return;
  slip.toggle({ league: lg.id, round: r }, { match: mi, market: od.dataset.mk, pick: od.dataset.pk, odds: Number(od.dataset.odd), home: H.name, away: A.name, mname: M.MARKET_BY_ID[od.dataset.mk].name, pname: M.pickLabel(od.dataset.mk, od.dataset.pk) });
});
