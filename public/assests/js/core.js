// Shared helpers: API, clock sync, session, formatting.
import { sha256Hex } from "/engine/sha256.js";
export { sha256Hex };
export const S = { off: 0, token: localStorage.getItem("mol_token"), user: null, health: null };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const kes = (c) => "KES " + (c / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 });
export const now = () => Math.floor(Date.now() / 1000 + S.off);
export const params = () => Object.fromEntries(new URLSearchParams(location.search));
export const hhmm = (ts) => new Date(ts * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const mmss = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

export async function api(path, body) {
  const res = await fetch("/api" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(S.token ? { Authorization: "Bearer " + S.token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && S.token && path !== "/login") logout(false);
  if (!res.ok) throw Object.assign(new Error(data.message || "Something went wrong"), { code: data.error, status: res.status });
  return data;
}
export async function syncClock() {
  const t0 = Date.now(), h = await api("/health");
  S.off = h.now - (t0 + Date.now()) / 2000; S.health = h; return h;
}
export async function loadUser() {
  if (!S.token) return (S.user = null);
  try { S.user = await api("/me"); } catch { S.user = null; }
  return S.user;
}
export function setSession(token, user) { S.token = token; S.user = user; localStorage.setItem("mol_token", token); }
export function logout(go = true) { S.token = null; S.user = null; localStorage.removeItem("mol_token"); if (go) location.href = "/index.html"; }
export function needLogin() {
  if (S.token) return false;
  location.href = "/login.html?next=" + encodeURIComponent(location.pathname + location.search); return true;
}
let tt;
export function toast(msg, kind = "") {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.className = "toast " + kind; t.textContent = msg; requestAnimationFrame(() => t.classList.add("on"));
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 3200);
}
