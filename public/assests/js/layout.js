import { S, $, esc, kes, syncClock, loadUser, logout } from "./core.js";
import { LEAGUES } from "/engine/leagues.js";
import { countUp, reveal } from "./fx.js";

// Put your licence line here once it is issued, e.g. "Licensed by the Gambling Regulatory Authority of Kenya, licence no. ..."
export const LICENCE_TEXT = "";
export const LABEL = { english: "English", spanish: "Spanish", kenyan: "Kenyan", italian: "Italian", worldcup: "World Cup", champions: "Champions" };
const I = (d) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;

export function leagueTabs(active, page = "league") {
  return `<nav class="ltabs" aria-label="Leagues">${LEAGUES.map((l) => `<a class="lt ${l.id === active ? "on" : ""}" href="${page}.html?l=${l.id}"><span class="badge">${l.short}</span>${LABEL[l.id]}</a>`).join("")}</nav>`;
}
export function seg(active, lid) {
  const t = [["league", "Matches"], ["results", "Results"], ["standings", "Standings"]];
  return `<nav class="seg">${t.map(([p, n]) => `<a class="${p === active ? "on" : ""}" href="${p}.html?l=${lid}">${n}</a>`).join("")}</nav>`;
}

export async function boot({ page = "", sync = true } = {}) {
  const here = location.pathname.split("/").pop() || "index.html";
  document.body.classList.add("page");
  $("#hdr").outerHTML = `<header class="hdr"><div class="in">
    <button class="ico" id="menu" aria-label="Menu">${I("M4 7h16M4 12h16M4 17h16")}</button>
    <a class="logo" href="/index.html"><img src="/img/logo-nav.webp" alt="MoneyOdds League"></a><div class="grow"></div>
    <a class="chip" id="chip" href="/login.html">Log in</a></div></header><div class="demo" id="demo" hidden>DEMO MODE · play money only · no real cash is used</div>
    <div class="scrim" id="scrim"></div>
    <aside class="drawer" id="drawer"><a href="/index.html" class="${here === "index.html" ? "on" : ""}">🏠 Home</a>
    <h4>Leagues</h4>${LEAGUES.map((l) => `<a href="/league.html?l=${l.id}"><span class="badge">${l.short}</span>${l.name}</a>`).join("")}
    <h4>Account</h4><a href="/bets.html">🎫 My bets</a><a href="/account.html">👤 My account</a>
    <h4>Help</h4><a href="/how-to-play.html">❓ How to play</a><a href="/responsible-gambling.html">🛡️ Responsible gambling</a><a href="/terms.html">📄 Terms</a><a href="/privacy.html">🔒 Privacy</a></aside>`;
  const f = $("#ftr");
  if (f) f.outerHTML = `<footer class="ftr"><div class="links"><a href="/how-to-play.html">How to play</a><a href="/responsible-gambling.html">Responsible gambling</a><a href="/terms.html">Terms</a><a href="/privacy.html">Privacy</a><a href="https://moneyoddspredictions.co.ke" rel="noopener">Money Odds Predictions</a></div>
    <p><span class="age">18+</span>Gambling can be addictive. Play responsibly and only with money you can afford to lose.</p>
    <p class="dim">${LICENCE_TEXT ? esc(LICENCE_TEXT) : "MoneyOdds League is in demo mode with play money only."} Virtual matches are computer-generated and not real events.</p></footer>`;
  const open = (on) => { $("#drawer").classList.toggle("on", on); $("#scrim").classList.toggle("on", on); };
  $("#menu").onclick = () => open(true); $("#scrim").onclick = () => open(false);
  $("#drawer").addEventListener("click", (e) => e.target.closest("a") && open(false));
  if (sync) { try { const h = await syncClock(); $("#demo").hidden = !h.demo; } catch {} await loadUser(); }
  paintChip(true); reveal();
}
let shown = 0;
export function paintChip(first = false) {
  const c = $("#chip"); if (!c) return;
  if (S.user) {
    c.href = "/account.html";
    if (first && !shown) { c.innerHTML = `<span>💰</span><span id="bal"></span>`; countUp($("#bal"), S.user.balance_cents / 100, { fmt: (v) => "KES " + v.toLocaleString("en-KE", { maximumFractionDigits: 2 }) }); }
    else c.innerHTML = `<span>💰</span><span id="bal">${kes(S.user.balance_cents)}</span>`;
    shown = S.user.balance_cents;
  } else { c.href = "/login.html?next=" + encodeURIComponent(location.pathname + location.search); c.textContent = "Log in"; }
}
export { logout };
