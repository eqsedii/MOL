import { S, $, esc, api, now, mmss } from "./core.js";
import { boot, LABEL } from "./layout.js";
import { reveal, dust, reduced } from "./fx.js";
import { LEAGUES, leagueById } from "/engine/leagues.js";
import * as L from "/engine/league.js";

await boot();
// ---- hero video: plays once, then rests on the logo frame ----
const hero = $("#hero"), v = $("#hv"), end = $("#he");
const ready = () => hero.classList.add("ready");
const showEnd = () => { end.hidden = false; v.style.display = "none"; ready(); };
const saveData = navigator.connection && navigator.connection.saveData;
if (reduced || saveData) showEnd();
else {
  v.addEventListener("ended", ready); setTimeout(ready, 6500);
  v.addEventListener("error", showEnd);
  v.play().catch(showEnd);
}
dust($("#dust"));

// ---- league cards, always live thanks to the shared clock ----
$("#lgrid").innerHTML = LEAGUES.map((l) => `<a class="lc reveal" href="/league.html?l=${l.id}"><div class="top"><span class="badge" style="width:40px;height:40px">${l.short}</span><b>${LABEL[l.id]}</b></div><div class="st" id="st-${l.id}">…</div><span class="btn sm" style="margin-top:2px">Play ⚽</span></a>`).join("");
function paintCards() {
  const t = now();
  for (const l of LEAGUES) {
    const i = L.idxAt(l, t), el = $("#st-" + l.id); if (!el) continue;
    if (L.phaseOf(l, i, t) === "live") { el.className = "st live"; el.innerHTML = `<i class="dot"></i>LIVE ${L.clock(t - L.kickoff(l, i)).label}`; }
    else { el.className = "st"; el.textContent = "Next kick-off in " + mmss(L.kickoff(l, i + 1) - t); }
  }
}
paintCards(); setInterval(paintCards, 1000); reveal();

// ---- latest results ticker (real data only) ----
api("/recent").then(({ results }) => {
  if (!results.length) return;
  const item = (r) => { const lg = leagueById(r.league); return `<span class="tk">${esc(LABEL[r.league])} <b>${esc(lg.teams[r.home].name)} ${r.hg}-${r.ag} ${esc(lg.teams[r.away].name)}</b></span>`; };
  const html = results.map(item).join(""); $("#ticker").hidden = false; $("#ticker").innerHTML = `<div class="tr">${html}${html}</div>`;
}).catch(() => {});
if (S.user) { const c = $("#cta"); if (c) c.hidden = true; }
