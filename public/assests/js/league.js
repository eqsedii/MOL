import { S, $, $$, esc, api, params, now, hhmm, mmss, toast } from "./core.js";
import { boot, leagueTabs, seg, LABEL } from "./layout.js";
import { jersey } from "./jersey.js";
import { slip, mountSlip, syncButtons } from "./slip.js";
import { reveal } from "./fx.js";
import { LEAGUES, leagueById } from "/engine/leagues.js";
import * as L from "/engine/league.js";
import * as M from "/engine/model.js";

const lg = leagueById(params().l) || LEAGUES[0];
document.title = `${lg.name} · MoneyOdds League`;
const st = { ov: null, sel: null, mk: "1X2", views: new Map(), lastLive: null, prev: {}, lastOv: 0 };
const T = (i) => lg.teams[i];
const MKNAME = { "1X2": "1X2", GGNG: "GG/NG", DC: "Double Chance", OU15: "O/U 1.5", OU25: "O/U 2.5", OU35: "O/U 3.5" };
const SHORT = { "1X2": ["1", "X", "2"], GGNG: ["GG", "NG"], DC: ["1X", "12", "X2"], OU15: ["O", "U"], OU25: ["O", "U"], OU35: ["O", "U"] };
const SHOW = { "1X2": ["1", "X", "2"], GGNG: ["GG", "NG"], DC: ["1X", "12", "X2"] };

$("#tabs").innerHTML = leagueTabs(lg.id, "league"); $("#seg").innerHTML = seg("league", lg.id);
await boot({ page: "league" });
mountSlip(S.health);

async function refresh() {
  try { st.ov = await api(`/league/${lg.id}/overview`); st.lastOv = now(); } catch (e) { return toast(e.message, "err"); }
  if (st.ov.live) st.lastLive = st.ov.live;
  const open = st.ov.slots.filter((s) => s.phase === "open");
  const liveOk = !!st.ov.live || (!!st.lastLive && now() < L.kickoff(lg, st.lastLive.round_id) + L.LIVE + 8);
  const firstOpen = open[0]?.round_id ?? null;
  if (st.sel === null) st.sel = liveOk ? "live" : firstOpen;
  else if (st.sel === "live" ? !liveOk : !open.some((s) => s.round_id === st.sel)) {
    if (typeof st.sel === "number" && slip.forRound(lg.id, st.sel) && slip.count()) { slip.clear(); toast("That kick-off started, so your selections were cleared"); }
    st.sel = typeof st.sel === "number" && liveOk ? "live" : firstOpen;
  }
  paintSlots(); await paintContent();
}

function paintSlots() {
  const ov = st.ov; if (!ov) return;
  const live = ov.live || (st.lastLive && now() < L.kickoff(lg, st.lastLive.round_id) + L.LIVE + 8 ? st.lastLive : null);
  const lc = live ? L.clock(now() - live.kickoff).label : "";
  $("#slots").innerHTML = (live ? `<button class="slot live ${st.sel === "live" ? "on" : ""}" data-s="live"><span><i class="dot"></i><span id="lc">${lc}</span></span><small>LIVE</small></button>` : "") +
    ov.slots.map((s) => `<button class="slot ${s.round_id === st.sel ? "on" : ""} ${L.phaseOf(lg, s.round_id, now()) !== "open" ? "closed" : ""}" data-s="${s.round_id}"><span>${hhmm(s.kickoff)}</span><small>MD ${s.matchday}</small></button>`).join("");
}

async function viewFor(id) {
  if (st.views.has(id) && now() - st.views.get(id)._t < 60) return st.views.get(id);
  const v = await api(`/league/${lg.id}/round/${id}`); v._t = now(); st.views.set(id, v);
  if (st.views.size > 16) st.views.delete(st.views.keys().next().value);
  return v;
}

async function paintContent() {
  const el = $("#view");
  if (st.sel === null) { el.innerHTML = `<div class="empty">Loading kick-offs…</div>`; return; }
  if (st.sel === "live") return paintLiveShell();
  const sel = st.sel; el.innerHTML = `<div class="list">${'<div class="sk"></div>'.repeat(6)}</div>`;
  let v; try { v = await viewFor(sel); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (st.sel !== sel) return;
  const cols = SHOW[st.mk] || ["O", "U"], n = cols.length, lab = SHORT[st.mk];
  const isOU = !!st.mk.startsWith("OU");
  el.innerHTML = `<div class="mbar"><b>MATCHDAY ${v.matchday}</b><span><span class="dim small">closes in </span><span class="cd" id="cd">${mmss(v.kickoff - L.CLOSE_BEFORE - now())}</span></span></div>
  <div class="mkchips">${M.LIST_MARKETS.map((m) => `<button class="mk ${m === st.mk ? "on" : ""}" data-mk="${m}">${MKNAME[m]}</button>`).join("")}</div>
  <div class="list"><div class="colhead" style="grid-template-columns:repeat(${n},1fr);margin-left:auto;width:${n * 64 + (n - 1) * 6 + 44 + 8}px;max-width:100%">${(isOU ? ["Over", "Under"] : lab).map((x) => `<span>${x}</span>`).join("")}</div>
  ${v.matches.map((m) => {
    const o = m.odds[st.mk], H = T(m.home), A = T(m.away), open = L.phaseOf(lg, v.round_id, now()) === "open";
    return `<div class="mrow reveal"><a class="teams" href="/match.html?l=${lg.id}&r=${v.round_id}&m=${m.idx}"><div class="tm">${jersey(H.c1, H.c2)}<span>${esc(H.name)}</span></div><div class="tm">${jersey(A.c1, A.c2)}<span>${esc(A.name)}</span></div></a><div class="odds c${n}">${M.MARKET_BY_ID[st.mk].picks.map(([pk, pl]) => `<button class="od ${st.prev[sel] ? "tick" : ""}" ${open ? "" : "disabled"} data-m="${m.idx}" data-mk="${st.mk}" data-pk="${pk}" data-odd="${o[pk]}" data-r="${v.round_id}"><i>${isOU ? pl.replace(/ .*/, "") : pl}</i><b>${o[pk].toFixed(2)}</b></button>`).join("")}</div>
    <a class="more" href="/match.html?l=${lg.id}&r=${v.round_id}&m=${m.idx}" aria-label="More markets">+${M.MARKETS.length - M.LIST_MARKETS.length}</a></div>`;
  }).join("")}</div>`;
  st.prev[sel] = true; syncButtons(); reveal(el);
}

function paintLiveShell() {
  const v = st.ov?.live || st.lastLive; const el = $("#view");
  if (!v) { el.innerHTML = `<div class="empty">No match is live right now. Pick a kick-off time above.</div>`; return; }
  st.prev = { ...st.prev, live: {} };
  el.innerHTML = `<div class="live"><div class="livebar"><b><i class="dot"></i>LIVE · MATCHDAY ${v.matchday}</b><b class="num" id="lclock">0'</b></div>
  ${v.matches.map((m, i) => { const H = T(m.home), A = T(m.away); return `<div class="lrow" id="lr${i}"><div class="t h"><span>${esc(H.name)}</span>${jersey(H.c1, H.c2)}</div><div class="sc"><div class="sb" id="h${i}">0</div><b>:</b><div class="sb" id="a${i}">0</div></div><div class="t">${jersey(A.c1, A.c2)}<span>${esc(A.name)}</span></div>
    <div class="mins"><span id="mh${i}"></span><i></i><span id="ma${i}"></span></div><div class="meta" id="mt${i}">&nbsp;</div><div class="gl">GOAL!</div></div>`; }).join("")}
  <button class="btn" id="gonext" style="margin:6px 0 4px">Bet on the next kick-off →</button></div>`;
  paintLive();
}
function paintLive() {
  const v = st.ov?.live || st.lastLive; if (!v || st.sel !== "live" || !$("#lclock")) return;
  const ck = L.clock(now() - v.kickoff); $("#lclock").textContent = ck.label;
  v.matches.forEach((m, i) => {
    const s = L.scoreAt(m, ck.minute), prev = st.prev.live?.[i] || { hg: 0, ag: 0 };
    const h = $("#h" + i), a = $("#a" + i); if (!h) return;
    h.textContent = s.hg; a.textContent = s.ag;
    if (s.hg > prev.hg || s.ag > prev.ag) {
      const el = s.hg > prev.hg ? h : a; el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
      const r = $("#lr" + i); r.classList.remove("goal"); void r.offsetWidth; r.classList.add("goal");
    }
    (st.prev.live ||= {})[i] = { hg: s.hg, ag: s.ag };
    $("#mh" + i).textContent = s.shown.filter((e) => e.side === "h").map((e) => e.min + "'").join(" ");
    $("#ma" + i).textContent = s.shown.filter((e) => e.side === "a").map((e) => e.min + "'").join(" ");
    const ht = L.scoreAt(m, 45); $("#mt" + i).textContent = ck.minute >= 45 ? `HT : ${ht.hg}-${ht.ag}${ck.over ? "  ·  FT" : ""}` : " ";
  });
}

function tick() {
  if (!st.ov) return; const t = now();
  const cd = $("#cd");
  if (typeof st.sel === "number") {
    const left = L.kickoff(lg, st.sel) - L.CLOSE_BEFORE - t;
    if (cd) { cd.textContent = mmss(left); cd.classList.toggle("hot", left <= 10); }
    if (left <= -1) { if (slip.forRound(lg.id, st.sel) && slip.count()) { slip.clear(); toast("Kick-off! Selections cleared"); } st.sel = "live"; st.ov.live = null; refresh(); return; }
  }
  const lc = $("#lc"); const lv = st.ov.live || st.lastLive;
  if (lc && lv) lc.textContent = L.clock(t - lv.kickoff).label;
  if (st.sel === "live") { paintLive(); if (lv && t > lv.kickoff + L.LIVE + 8) { st.sel = null; st.lastLive = null; st.ov.live = null; refresh(); return; } }
  $$("#slots .slot[data-s]").forEach((b) => { const id = b.dataset.s; if (id !== "live") b.classList.toggle("closed", L.phaseOf(lg, Number(id), t) !== "open"); });
  if (t - st.lastOv > 45 || (st.ov.slots[0] && t > st.ov.slots[0].kickoff)) refresh();
}

document.addEventListener("click", (e) => {
  if (e.target.closest("#gonext")) { const o = st.ov?.slots.find((x) => x.phase === "open"); if (o) { st.sel = o.round_id; paintSlots(); paintContent(); window.scrollTo({ top: 0, behavior: "smooth" }); } return; }
  const s = e.target.closest("[data-s]"); if (s) { st.sel = s.dataset.s === "live" ? "live" : Number(s.dataset.s); paintSlots(); return paintContent(); }
  const mk = e.target.closest("[data-mk].mk"); if (mk) { st.mk = mk.dataset.mk; st.prev = {}; return paintContent(); }
  const od = e.target.closest(".od[data-m]"); if (od && !od.disabled && !od.closest(".mkt")) {
    const v = st.views.get(Number(od.dataset.r)), m = v.matches[Number(od.dataset.m)], H = T(m.home), A = T(m.away);
    slip.toggle({ league: lg.id, round: v.round_id }, { match: m.idx, market: od.dataset.mk, pick: od.dataset.pk, odds: Number(od.dataset.odd), home: H.name, away: A.name, mname: M.MARKET_BY_ID[od.dataset.mk].name, pname: M.pickLabel(od.dataset.mk, od.dataset.pk) });
  }
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
await refresh(); setInterval(tick, 1000);
