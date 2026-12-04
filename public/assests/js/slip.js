import { S, $, esc, kes, api, toast, needLogin } from "./core.js";
import { confetti } from "./fx.js";
import { paintChip } from "./layout.js";

const KEY = "mol_slip";
const data = JSON.parse(sessionStorage.getItem(KEY) || "null") || { league: null, round: null, legs: [] };
const save = () => sessionStorage.setItem(KEY, JSON.stringify(data));
let limits = { min_stake_cents: 1000, max_stake_cents: 500000, max_payout_cents: 10000000 }, stake = "";

export const slip = {
  data, count: () => data.legs.length,
  total: () => Math.round(data.legs.reduce((p, l) => p * l.odds, 1) * 100) / 100,
  has: (m, mk, pk) => data.legs.some((l) => l.match === m && l.market === mk && l.pick === pk),
  clear() { data.legs = []; save(); sync(); },
  toggle(ctx, leg) {
    if (data.league !== ctx.league || data.round !== ctx.round) { if (data.legs.length) toast("Slip cleared — one kick-off at a time", ""); data.legs = []; data.league = ctx.league; data.round = ctx.round; }
    const i = data.legs.findIndex((l) => l.match === leg.match);
    if (i >= 0 && data.legs[i].market === leg.market && data.legs[i].pick === leg.pick) data.legs.splice(i, 1);
    else if (i >= 0) data.legs[i] = leg; else data.legs.push(leg);
    save(); sync(true);
  },
  forRound(league, round) { return data.league === league && data.round === round; },
};

export function syncButtons() {
  document.querySelectorAll(".od[data-m]").forEach((b) => b.classList.toggle("on", slip.has(Number(b.dataset.m), b.dataset.mk, b.dataset.pk)));
}
function sync(bump = false) {
  syncButtons();
  const n = $("#sn"); if (n) { n.textContent = data.legs.length; if (bump) { n.classList.remove("bump"); void n.offsetWidth; n.classList.add("bump"); } }
  const o = $("#so"); if (o) o.textContent = data.legs.length ? slip.total().toFixed(2) : "0.00";
  if ($("#slipSheet")?.classList.contains("on")) paintSheet();
}

export function mountSlip(health) {
  if (health?.limits) limits = health.limits;
  const bar = document.createElement("div"); bar.className = "slipbar";
  bar.innerHTML = `<div class="in"><button class="sbtn" id="sopen"><span style="display:flex;align-items:center;gap:8px"><span class="n" id="sn">0</span>Betslip</span><span class="num">Odds <b id="so">0.00</b></span></button><a class="sbtn alt" href="/bets.html">My Bets</a></div>`;
  const sh = document.createElement("div"); sh.className = "sheet"; sh.id = "slipSheet"; sh.innerHTML = `<div class="pn" id="slipPn"></div>`;
  document.body.append(bar, sh);
  $("#sopen").onclick = () => { paintSheet(); sh.classList.add("on"); };
  sh.addEventListener("click", async (e) => {
    if (e.target === sh) return sh.classList.remove("on");
    const x = e.target.closest("[data-rm]"); if (x) { data.legs.splice(Number(x.dataset.rm), 1); save(); sync(); return; }
    const q = e.target.closest("[data-q]"); if (q) { stake = q.dataset.q; $("#stk").value = stake; win(); return; }
    if (e.target.closest("#sclear")) { slip.clear(); return; }
    if (e.target.closest("#splace")) place(e.target.closest("#splace"));
  });
  sh.addEventListener("input", (e) => { if (e.target.id === "stk") { stake = e.target.value; win(); } });
  sync();
}
const win = () => { const w = $("#swin"); if (w) w.textContent = kes(Math.min(Math.floor((Number(stake) || 0) * 100 * slip.total()), limits.max_payout_cents)); };
function paintSheet() {
  const pn = $("#slipPn"); if (!pn) return;
  if (!data.legs.length) { pn.innerHTML = `<div class="empty">Your betslip is empty.<br>Tap any odds to add a selection.</div>`; return; }
  pn.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Betslip · ${data.legs.length}</h3><button class="btn ghost sm" id="sclear">Clear</button></div>
  ${data.legs.map((l, i) => `<div class="leg"><div><b>${esc(l.pname)}</b><small>${esc(l.mname)} · ${esc(l.home)} v ${esc(l.away)}</small></div><div style="display:flex;align-items:center"><b class="num">${l.odds.toFixed(2)}</b><button class="x" data-rm="${i}" aria-label="Remove">×</button></div></div>`).join("")}
  <div style="display:flex;justify-content:space-between;margin:12px 0"><span class="dim">Total odds</span><b class="num">${slip.total().toFixed(2)}</b></div>
  <div class="quick">${[50, 100, 200, 500].map((x) => `<button data-q="${x}">${x}</button>`).join("")}</div>
  <input class="in" id="stk" type="number" inputmode="decimal" placeholder="Stake (KES)" value="${esc(stake)}">
  <div style="display:flex;justify-content:space-between;margin:12px 0"><span class="dim">Possible win</span><b class="num" id="swin">${kes(Math.min(Math.floor((Number(stake) || 0) * 100 * slip.total()), limits.max_payout_cents))}</b></div>
  <button class="btn" id="splace">${S.token ? "Place bet" : "Log in to place bet"}</button>
  <p class="small dim" style="text-align:center;margin:10px 0 0">Min KES ${limits.min_stake_cents / 100} · Max KES ${limits.max_stake_cents / 100} · Max win KES ${limits.max_payout_cents / 100}</p>`;
}
async function place(btn) {
  if (needLogin()) return;
  const s = Number(stake); if (!(s > 0)) return toast("Enter a stake", "err");
  btn.disabled = true; btn.textContent = "Placing…";
  try {
    const r = await api("/bet", { league: data.league, round: data.round, legs: data.legs.map((l) => ({ match: l.match, market: l.market, pick: l.pick })), stake_kes: s });
    const rc = btn.getBoundingClientRect(); confetti(rc.left + rc.width / 2, rc.top, 60);
    S.user.balance_cents = r.balance_cents; paintChip();
    data.legs = []; save(); sync(); $("#slipSheet").classList.remove("on");
    toast(`Bet placed · odds ${r.total_odds.toFixed(2)} · win up to ${kes(r.potential_cents)}`, "ok");
  } catch (e) { toast(e.message, "err"); btn.disabled = false; btn.textContent = "Place bet"; if (e.code === "closed" || e.code === "round") { slip.clear(); } }
}
