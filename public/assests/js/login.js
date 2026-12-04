import { S, $, api, params, setSession, toast } from "./core.js";
import { boot } from "./layout.js";
import { confetti } from "./fx.js";

await boot(); document.body.classList.add("page");
const el = $("#view"); let mode = params().mode === "register" ? "register" : "login";
const next = () => { const n = params().next; return n && n.startsWith("/") && !n.startsWith("//") ? n : "/league.html?l=english"; };
function draw() {
  const reg = mode === "register";
  el.innerHTML = `<div style="text-align:center;padding:10px 0"><img src="/img/logo.webp" alt="MoneyOdds League" style="width:min(70%,280px)"></div>
  <div class="tabs2"><button data-m="login" class="${reg ? "" : "on"}">Sign in</button><button data-m="register" class="${reg ? "on" : ""}">Create account</button></div>
  <label>Phone number</label><input class="in" id="ph" type="tel" inputmode="tel" placeholder="07XX XXX XXX" autocomplete="tel">
  <label>PIN (4–8 digits)</label><input class="in" id="pn" type="password" inputmode="numeric" autocomplete="${reg ? "new-password" : "current-password"}">
  ${reg ? `<label style="display:flex;gap:10px;align-items:flex-start;color:var(--text);margin:14px 0"><input id="a18" type="checkbox" style="margin-top:3px;width:18px;height:18px"><span>I am 18 or older and I accept the <a href="/terms.html" style="color:var(--gold2)">terms</a>.</span></label>` : "<br>"}
  <button class="btn" id="go">${reg ? "Create account" : "Sign in"}</button>
  <p class="small dim" style="text-align:center;margin-top:14px">${S.health?.demo ? "Demo mode: you get KES 1,000 of play money. No real cash is used." : ""}</p>`;
}
el.addEventListener("click", async (e) => {
  const m = e.target.closest("[data-m]"); if (m) { mode = m.dataset.m; return draw(); }
  if (e.target.id !== "go") return;
  const btn = e.target; btn.disabled = true;
  try {
    const body = { phone: $("#ph").value, pin: $("#pn").value, ...(mode === "register" ? { confirm18: $("#a18").checked } : {}) };
    const r = await api(mode === "register" ? "/register" : "/login", body);
    setSession(r.token, r.user); confetti(innerWidth / 2, innerHeight / 3, 70); toast("Welcome!", "ok"); setTimeout(() => (location.href = next()), 650);
  } catch (err) { toast(err.message, "err"); btn.disabled = false; }
});
draw();
