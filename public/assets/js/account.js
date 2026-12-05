import { S, $, esc, kes, api, now, needLogin, toast, logout, loadUser } from "./core.js";
import { boot, paintChip } from "./layout.js";
import { countUp } from "./fx.js";

await boot(); if (needLogin()) throw new Error("login");
const el = $("#view");
async function draw() {
  await loadUser(); const u = S.user; if (!u) return (location.href = "/login.html");
  const excl = u.self_excluded_until && u.self_excluded_until > now();
  el.innerHTML = `<div class="card" style="text-align:center"><div class="dim small">Balance ${u.demo ? "(play money)" : ""}</div><div class="clock" id="b" style="font-size:36px;color:var(--gold2)">KES 0</div><div class="dim small">${esc(u.phone_masked)}</div>
    ${u.demo ? `<br><button class="btn ghost sm" id="top">Top up play money</button>` : ""}</div>
  <div class="card"><b>Daily stake limit</b><p class="small dim">The most you can stake in any 24 hours.</p><input class="in" id="lim" type="number" inputmode="numeric" value="${u.daily_limit_cents / 100}"><br><br><button class="btn ghost sm" id="setlim">Save limit</button></div>
  <div class="card"><b>Take a break</b><p class="small dim">Block betting for a set time. This cannot be undone early.</p>
    <div class="quick">${[1, 7, 30, 180].map((x) => `<button data-ex="${x}">${x} day${x > 1 ? "s" : ""}</button>`).join("")}</div>
    ${excl ? `<p class="lost small">Betting is blocked until ${new Date(u.self_excluded_until * 1000).toLocaleString()}</p>` : ""}</div>
  <a class="btn ghost" href="/bets.html" style="margin-bottom:10px">🎫 My bets</a><button class="btn ghost" id="out">Log out</button>`;
  countUp($("#b"), u.balance_cents / 100, { fmt: (v) => "KES " + v.toLocaleString("en-KE", { maximumFractionDigits: 2 }) }); paintChip();
}
el.addEventListener("click", async (e) => {
  try {
    if (e.target.id === "top") { await api("/demo-topup", {}); toast("Play money added", "ok"); draw(); }
    if (e.target.id === "setlim") { await api("/limits", { daily_limit_kes: $("#lim").value }); toast("Limit saved", "ok"); draw(); }
    if (e.target.id === "out") logout();
    const ex = e.target.closest("[data-ex]"); if (ex && confirm(`Block betting for ${ex.dataset.ex} day(s)? This cannot be undone.`)) { await api("/self-exclude", { days: Number(ex.dataset.ex) }); toast("Break started", "ok"); draw(); }
  } catch (err) { toast(err.message, "err"); }
});
await draw();
