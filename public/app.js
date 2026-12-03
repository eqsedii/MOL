import { sha256Hex } from "/engine/sha256.js";
import * as L from "/engine/league.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const kes = (c) => "KES " + (c / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 });
const PICK = { "1X2": { 1: "1", X: "X", 2: "2" }, OU25: { O: "Over 2.5", U: "Under 2.5" }, BTTS: { Y: "GG", N: "NG" } };
const BTN = [["1X2", "1", "1"], ["1X2", "X", "X"], ["1X2", "2", "2"], ["OU25", "O", "O 2.5"], ["OU25", "U", "U 2.5"], ["BTTS", "Y", "GG"], ["BTTS", "N", "NG"]];

const S = { st: null, off: 0, token: localStorage.getItem("mol_token"), user: null, tab: "play", slip: { round: null, legs: new Map() }, stake: "", bets: null, table: null, results: null, lastFetch: 0, busy: false };
const now = () => Math.floor(Date.now() / 1000 + S.off);
const tn = (i) => S.st.teams[i].name;

async function api(path, body) {
  const res = await fetch("/api" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(S.token ? { Authorization: "Bearer " + S.token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && S.token && path !== "/login") { S.token = null; S.user = null; localStorage.removeItem("mol_token"); }
  if (!res.ok) throw Object.assign(new Error(data.message || "Request failed"), { code: data.error });
  return data;
}
function toast(msg, kind = "") {
  const t = $("#toast"); t.textContent = msg; t.className = "toast " + kind; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 3200);
}

// ---------- data ----------
async function loadState() {
  const st = await api("/state");
  S.off = st.now - Date.now() / 1000; S.st = st; S.lastFetch = Date.now();
  $("#demo").hidden = !st.demo;
  const br = bettable();
  if (S.slip.round !== br.round_id) { S.slip.round = br.round_id; S.slip.legs.clear(); }
}
async function loadUser() {
  if (!S.token) { S.user = null; return; }
  try { S.user = await api("/me"); } catch { S.user = null; }
}
const bettable = () => (S.st.current.phase === "betting" ? S.st.current : S.st.next);

// ---------- views ----------
function matchCard(m, br, canBet) {
  const sel = S.slip.legs.get(m.idx);
  const b = (mk, pk, label) => `<button class="od ${sel && sel.market === mk && sel.pick === pk ? "on" : ""}" ${canBet ? "" : "disabled"} data-m="${m.idx}" data-k="${mk}" data-p="${pk}"><i>${label}</i><b>${m.odds[mk][pk].toFixed(2)}</b></button>`;
  return `<div class="mc"><div class="mh"><span>${esc(tn(m.home))}</span><span class="vs">vs</span><span>${esc(tn(m.away))}</span></div>
  <div class="row3">${BTN.slice(0, 3).map((x) => b(...x)).join("")}</div><div class="row4">${BTN.slice(3).map((x) => b(...x)).join("")}</div></div>`;
}
function liveCard(cur) {
  const min = Math.min(90, Math.floor(((now() - cur.closes) / S.st.timing.play) * 90));
  return `<div class="card"><div class="hdr"><h2>Live · Week ${cur.week}</h2><span class="pill live">● ${Math.max(min, 0)}'</span></div>
  ${cur.matches.map((m) => `<div class="leg"><span style="flex:1">${esc(tn(m.home))}</span><span class="score">${m.hg ?? 0} - ${m.ag ?? 0}</span><span style="flex:1;text-align:right">${esc(tn(m.away))}</span></div>`).join("")}</div>`;
}
function viewPlay() {
  const cur = S.st.current, br = bettable();
  const left = br.phase === "betting" ? br.closes - now() : br.start - now();
  const label = br.phase === "betting" ? "Betting closes in" : "Next round opens in";
  return `${cur.phase === "playing" ? liveCard(cur) : ""}
  <div class="hdr"><div><h2>Round ${br.week} · Season ${br.season + 1}</h2><div class="small dim">Fairness commit <span class="mono">${br.commit.slice(0, 12)}…</span></div></div>
  <span class="pill ${br.phase === "betting" ? "bet" : "up"}">${br.phase === "betting" ? "OPEN" : "NEXT"}</span></div>
  <div class="card" style="display:flex;justify-content:space-between;align-items:center"><span class="dim">${label}</span><span class="clock" id="clock">${fmt(left)}</span></div>
  ${br.matches.map((m) => matchCard(m, br, true)).join("")}`;
}
const fmt = (s) => { s = Math.max(0, s); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

function viewBets() {
  if (!S.user) return `<div class="card">Log in to see your bets.<br><br><button class="btn" data-act="auth">Log in / Sign up</button></div>`;
  if (!S.bets) return `<div class="card dim">Loading…</div>`;
  if (!S.bets.length) return `<div class="card dim">No bets yet. Pick some odds on the Play tab.</div>`;
  return S.bets.map((b) => `<div class="card"><div class="hdr" style="margin:0 0 6px"><b>Round ${L.roundInfo(b.round_id).week + 1} · ${kes(b.stake_cents)} @ ${b.total_odds.toFixed(2)}</b>
    <span class="pill ${b.status === "won" ? "bet" : b.status === "lost" ? "live" : "up"}">${b.status.toUpperCase()}</span></div>
    ${b.legs.map((l) => `<div class="leg"><span>${esc(matchName(b.round_id, l.match_idx))} — ${PICK[l.market][l.pick]}</span><span class="${l.result || "dim"}">${l.odds.toFixed(2)} ${l.result === "won" ? "✓" : l.result === "lost" ? "✗" : ""}</span></div>`).join("")}
    ${b.status === "won" ? `<div class="won" style="margin-top:6px"><b>Won ${kes(b.payout_cents)}</b></div>` : ""}</div>`).join("");
}
function matchName(round, i) {
  const { week } = L.roundInfo(round), [h, a] = L.fixtures()[week][i];
  return `${S.st.teams[h].code} v ${S.st.teams[a].code}`;
}
function viewTable() {
  if (!S.table) return `<div class="card dim">Loading…</div>`;
  const t = S.table;
  return `<div class="hdr"><h2>Season ${t.season + 1} table</h2><span class="pill">${t.played_weeks}/38 weeks</span></div><div class="card"><table><tr><th>#</th><th class="t">Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th></tr>
  ${t.rows.map((r, i) => `<tr><td>${i + 1}</td><td class="t">${esc(S.st.teams[r.team].name)}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf - r.ga > 0 ? "+" : ""}${r.gf - r.ga}</td><td class="pts">${r.pts}</td></tr>`).join("")}</table></div>`;
}
function viewResults() {
  if (!S.results) return `<div class="card dim">Loading…</div>`;
  if (!S.results.length) return `<div class="card dim">No finished rounds yet.</div>`;
  return S.results.map((r) => `<div class="card"><div class="hdr" style="margin:0 0 6px"><b>Season ${r.season + 1} · Week ${r.week}</b><span class="small dim">#${r.round_id}</span></div>
  ${r.matches.map((m) => `<div class="leg"><span style="flex:1">${esc(tn(m.home))}</span><b class="num">${m.hg} - ${m.ag}</b><span style="flex:1;text-align:right">${esc(tn(m.away))}</span></div>`).join("")}</div>`).join("");
}
function viewFair() {
  const last = L.roundAt(now()) - 1;
  return `<div class="hdr"><h2>Provably fair</h2></div>
  <div class="card small">Before betting opens, we publish a <b>commit</b>: the SHA-256 of a secret seed. After the round ends we reveal the seed. Check that the seed matches the commit and that the scores come from it — in your own browser, with the same open code the server uses.</div>
  <div class="card"><label class="small dim">Round number</label><input id="vr" type="number" inputmode="numeric" value="${last}" style="width:100%;background:var(--bg);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:12px;font-size:16px;margin:4px 0 10px">
  <button class="btn" data-act="verify">Verify this round</button><div id="vout" style="margin-top:12px"></div></div>
  <div class="card small dim">Odds include a 8% margin (payout rate ≈ 92.6%). Results are drawn from the same probabilities shown in the odds.</div>`;
}

function render() {
  if (!S.st) return;
  const v = { play: viewPlay, bets: viewBets, table: viewTable, results: viewResults, fair: viewFair }[S.tab]();
  $("#view").innerHTML = v;
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
  $("#bal").textContent = S.user ? kes(S.user.balance_cents) : "Log in";
  renderSlip();
}
function renderSlip() {
  const el = $("#slip"), legs = S.slip.legs;
  const show = S.tab === "play" && legs.size > 0;
  document.body.classList.toggle("has-slip", show);
  if (!show) { el.hidden = true; return; }
  const br = bettable();
  let total = 1; legs.forEach((l, m) => (total *= br.matches[m].odds[l.market][l.pick]));
  total = Math.round(total * 100) / 100;
  const stake = Number(S.stake) || 0;
  el.hidden = false;
  el.innerHTML = `<div class="r"><b>${legs.size} selection${legs.size > 1 ? "s" : ""} · odds ${total.toFixed(2)}</b><button class="btn ghost" style="width:auto;padding:6px 12px" data-act="clear">Clear</button></div>
  <div class="quick">${[50, 100, 200, 500].map((x) => `<button data-stake="${x}">${x}</button>`).join("")}</div>
  <input id="stake" type="number" inputmode="decimal" placeholder="Stake (KES)" value="${esc(S.stake)}">
  <div class="r" style="margin:8px 0"><span class="dim small">Possible win</span><b class="num" id="win">${kes(Math.min(Math.floor(stake * 100 * total), S.st.limits.max_payout_cents))}</b></div>
  <button class="btn" data-act="place" ${S.busy ? "disabled" : ""}>${S.busy ? "Placing…" : "Place bet"}</button>`;
}

// ---------- sheets ----------
function sheet(html) {
  closeSheet();
  const d = document.createElement("div"); d.className = "sheet"; d.id = "sheet"; d.innerHTML = `<div>${html}</div>`;
  d.addEventListener("click", (e) => { if (e.target === d) closeSheet(); });
  document.body.appendChild(d); return d;
}
const closeSheet = () => $("#sheet")?.remove();

function authSheet(mode = "login") {
  const reg = mode === "register";
  const d = sheet(`<h2 style="margin-top:0">${reg ? "Create account" : "Log in"}</h2>
  <label>Phone number</label><input id="ph" type="tel" inputmode="tel" placeholder="07XX XXX XXX" autocomplete="tel">
  <label>PIN (4–8 digits)</label><input id="pn" type="password" inputmode="numeric" autocomplete="${reg ? "new-password" : "current-password"}">
  ${reg ? `<label class="chk"><input id="a18" type="checkbox" style="margin-top:3px"> <span>I am 18 or older and accept the house rules.</span></label>` : ""}
  <button class="btn" id="go">${reg ? "Sign up" : "Log in"}</button>
  <p class="small dim" style="text-align:center">${reg ? "Have an account?" : "New here?"} <a href="#" id="sw" style="color:var(--cyan)">${reg ? "Log in" : "Sign up"}</a></p>`);
  d.querySelector("#sw").onclick = (e) => { e.preventDefault(); authSheet(reg ? "login" : "register"); };
  d.querySelector("#go").onclick = async () => {
    try {
      const body = { phone: $("#ph").value, pin: $("#pn").value, ...(reg ? { confirm18: $("#a18").checked } : {}) };
      const r = await api(reg ? "/register" : "/login", body);
      S.token = r.token; localStorage.setItem("mol_token", r.token); S.user = r.user; closeSheet(); toast("Welcome!", "ok"); render();
    } catch (e) { toast(e.message, "err"); }
  };
}
function accountSheet() {
  const u = S.user, excl = u.self_excluded_until && u.self_excluded_until > now();
  const d = sheet(`<h2 style="margin-top:0">${esc(u.phone_masked)}</h2>
  <div class="card"><div class="dim small">Balance ${u.demo ? "(play money)" : ""}</div><div class="clock">${kes(u.balance_cents)}</div></div>
  ${u.demo ? `<button class="btn ghost" id="top">Top up play money</button><br><br>` : ""}
  <label>Daily stake limit (KES)</label><input id="lim" type="number" inputmode="numeric" value="${u.daily_limit_cents / 100}">
  <button class="btn ghost" id="setlim">Save limit</button><br><br>
  <label>Take a break (self-exclusion)</label>
  <div class="quick">${[1, 7, 30, 180].map((x) => `<button data-ex="${x}">${x}d</button>`).join("")}</div>
  ${excl ? `<p class="bad small">Self-excluded until ${new Date(u.self_excluded_until * 1000).toLocaleString()}</p>` : ""}
  <button class="btn ghost" id="out">Log out</button>`);
  d.querySelector("#top")?.addEventListener("click", async () => { try { await api("/demo-topup", {}); await loadUser(); closeSheet(); toast("Play money added", "ok"); render(); } catch (e) { toast(e.message, "err"); } });
  d.querySelector("#setlim").onclick = async () => { try { await api("/limits", { daily_limit_kes: $("#lim").value }); await loadUser(); toast("Limit saved", "ok"); } catch (e) { toast(e.message, "err"); } };
  d.querySelectorAll("[data-ex]").forEach((b) => (b.onclick = async () => { if (!confirm(`Block betting for ${b.dataset.ex} day(s)? This cannot be undone.`)) return; try { await api("/self-exclude", { days: Number(b.dataset.ex) }); await loadUser(); closeSheet(); toast("Break started", "ok"); } catch (e) { toast(e.message, "err"); } }));
  d.querySelector("#out").onclick = () => { S.token = null; S.user = null; S.bets = null; localStorage.removeItem("mol_token"); closeSheet(); render(); };
}

// ---------- actions ----------
async function verify() {
  const out = $("#vout"), id = Number($("#vr").value);
  out.innerHTML = '<span class="dim">Checking…</span>';
  try {
    const r = await api("/round/" + id);
    if (!r.revealed) { out.innerHTML = `<span class="dim">Round ${id} is not finished yet. Its commit is:</span><div class="mono">${esc(r.commit)}</div>`; return; }
    const commitOk = sha256Hex(r.seed) === r.commit;
    const sim = L.simulateRound(r.seed, id);
    const scoresOk = sim.every((m, i) => m.hg === r.matches[i].hg && m.ag === r.matches[i].ag);
    out.innerHTML = `<div class="${commitOk ? "ok" : "bad"}">${commitOk ? "✓" : "✗"} SHA-256(seed) equals the published commit</div>
    <div class="${scoresOk ? "ok" : "bad"}">${scoresOk ? "✓" : "✗"} All 10 scores re-computed from the seed match</div>
    <div class="small dim" style="margin-top:8px">Seed</div><div class="mono">${esc(r.seed)}</div><div class="small dim" style="margin-top:6px">Commit</div><div class="mono">${esc(r.commit)}</div>`;
  } catch (e) { out.innerHTML = `<span class="bad">${esc(e.message)}</span>`; }
}
async function place() {
  if (!S.user) return authSheet("login");
  const stake = Number(S.stake);
  if (!(stake > 0)) return toast("Enter a stake", "err");
  S.busy = true; renderSlip();
  try {
    const legs = [...S.slip.legs].map(([match, l]) => ({ match, market: l.market, pick: l.pick }));
    const r = await api("/bet", { round: S.slip.round, legs, stake_kes: stake });
    S.slip.legs.clear(); S.user.balance_cents = r.balance_cents; S.bets = null;
    toast(`Bet placed · odds ${r.total_odds.toFixed(2)}`, "ok");
  } catch (e) {
    toast(e.message, "err");
    if (e.code === "closed" || e.code === "round") await loadState();
  }
  S.busy = false; render();
}
async function switchTab(tab) {
  S.tab = tab; render();
  try {
    if (tab === "bets" && S.user) { S.bets = (await api("/bets")).bets; await loadUser(); }
    if (tab === "table") S.table = await api("/table");
    if (tab === "results") S.results = (await api("/results?limit=6")).rounds;
  } catch (e) { toast(e.message, "err"); }
  if (S.tab === tab) render();
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("button, a"); if (!t) return;
  if (t.dataset.tab) return switchTab(t.dataset.tab);
  if (t.id === "bal") return S.user ? accountSheet() : authSheet("login");
  if (t.dataset.m !== undefined) {
    const m = Number(t.dataset.m), cur = S.slip.legs.get(m);
    if (cur && cur.market === t.dataset.k && cur.pick === t.dataset.p) S.slip.legs.delete(m); else S.slip.legs.set(m, { market: t.dataset.k, pick: t.dataset.p });
    return render();
  }
  if (t.dataset.stake) { S.stake = t.dataset.stake; return renderSlip(); }
  const a = t.dataset.act;
  if (a === "clear") { S.slip.legs.clear(); return render(); }
  if (a === "place") return place();
  if (a === "auth") return authSheet("login");
  if (a === "verify") return verify();
});
document.addEventListener("input", (e) => {
  if (e.target.id === "stake") {
    S.stake = e.target.value;
    const br = bettable(); let total = 1; S.slip.legs.forEach((l, m) => (total *= br.matches[m].odds[l.market][l.pick]));
    const w = $("#win"); if (w) w.textContent = kes(Math.min(Math.floor((Number(S.stake) || 0) * 100 * Math.round(total * 100) / 100), S.st.limits.max_payout_cents));
  }
});

// ---------- clock & refresh ----------
setInterval(async () => {
  if (!S.st) return;
  const clock = $("#clock"), br = bettable();
  if (clock && S.tab === "play") clock.textContent = fmt(br.phase === "betting" ? br.closes - now() : br.start - now());
  const t = now(), cur = S.st.current;
  const stale = t >= cur.ends || (cur.phase === "betting" && t >= cur.closes) || (cur.phase === "playing" && Date.now() - S.lastFetch > 10000) || Date.now() - S.lastFetch > 120000;
  if (stale && !S.refreshing && Date.now() - (S.lastTry || 0) > 2000) {
    S.refreshing = true; S.lastTry = Date.now();
    try { await loadState(); if (S.token) loadUser().then(render); if (S.tab === "play") render(); } catch {} finally { S.refreshing = false; }
  }
}, 1000);

(async function init() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  if (new Date().getMonth() === 11) $("#logo").src = "/img/logo-xmas.webp";
  try { await loadState(); await loadUser(); render(); } catch (e) { $("#view").innerHTML = `<div class="card bad">Could not load the league. Check your connection and refresh.</div>`; }
})();
