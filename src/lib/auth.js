import { HttpError, nowSec, cfg } from "./core.js";
import { sha256Hex } from "../../public/engine/sha256.js";

const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

/** Kenyan numbers -> 2547XXXXXXXX / 2541XXXXXXXX, else null */
export function normalizePhone(raw) {
  const d = String(raw || "").replace(/\D/g, "");
  let p = null;
  if (/^0[17]\d{8}$/.test(d)) p = "254" + d.slice(1);
  else if (/^254[17]\d{8}$/.test(d)) p = d;
  else if (/^[17]\d{8}$/.test(d)) p = "254" + d;
  return p;
}

async function hashPin(pin, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256);
  return hex(bits);
}
function safeEq(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function newSession(env, userId) {
  const token = rand(32);
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?1,?2,?3)")
    .bind(sha256Hex(token), userId, nowSec() + 30 * 86400).run();
  return token;
}

export function publicUser(u) {
  return {
    id: u.id, phone_masked: "•••• " + u.phone.slice(-4), balance_cents: u.balance_cents, demo: !!u.is_demo,
    daily_limit_cents: u.daily_limit_cents, self_excluded_until: u.self_excluded_until || null,
  };
}

export async function register(env, { phone, pin, confirm18 }) {
  const p = normalizePhone(phone);
  if (!p) throw new HttpError(400, "bad_phone", "Enter a valid Kenyan phone number");
  if (!/^\d{4,8}$/.test(String(pin || ""))) throw new HttpError(400, "bad_pin", "PIN must be 4 to 8 digits");
  if (confirm18 !== true) throw new HttpError(400, "age", "You must confirm you are 18 or older");
  const c = cfg(env), id = rand(8), salt = rand(16), t = nowSec();
  const hash = await hashPin(String(pin), salt);
  try {
    await env.DB.prepare(
      "INSERT INTO users(id,phone,pin_hash,pin_salt,balance_cents,is_demo,age_confirmed_at,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?7)"
    ).bind(id, p, hash, salt, c.demo ? c.demoBalance : 0, c.demo ? 1 : 0, t).run();
  } catch (e) {
    if (String(e.message).includes("UNIQUE")) throw new HttpError(409, "exists", "Phone already registered. Please log in.");
    throw e;
  }
  if (c.demo) {
    await env.DB.prepare("INSERT INTO ledger(user_id,type,amount_cents,balance_after_cents,ref,created_at) VALUES(?1,'demo_credit',?2,?2,?3,?4)")
      .bind(id, c.demoBalance, "demo:" + id + ":0", t).run();
  }
  const user = await env.DB.prepare("SELECT * FROM users WHERE id=?1").bind(id).first();
  return { token: await newSession(env, id), user: publicUser(user) };
}

export async function login(env, { phone, pin }) {
  const p = normalizePhone(phone), t = nowSec();
  const bad = new HttpError(401, "bad_login", "Wrong phone or PIN");
  if (!p) throw bad;
  const u = await env.DB.prepare("SELECT * FROM users WHERE phone=?1").bind(p).first();
  if (!u) throw bad;
  if (u.locked_until && u.locked_until > t) throw new HttpError(429, "locked", "Too many attempts. Try again in a few minutes.");
  const ok = safeEq(await hashPin(String(pin || ""), u.pin_salt), u.pin_hash);
  if (!ok) {
    const fails = u.fail_count + 1;
    await env.DB.prepare("UPDATE users SET fail_count=?2, locked_until=?3 WHERE id=?1")
      .bind(u.id, fails >= 5 ? 0 : fails, fails >= 5 ? t + 600 : null).run();
    throw bad;
  }
  await env.DB.prepare("UPDATE users SET fail_count=0, locked_until=NULL WHERE id=?1").bind(u.id).run();
  return { token: await newSession(env, u.id), user: publicUser(u) };
}

export async function requireUser(request, env) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get("Authorization") || "");
  if (!m) throw new HttpError(401, "auth", "Please log in");
  const row = await env.DB.prepare(
    "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2"
  ).bind(sha256Hex(m[1]), nowSec()).first();
  if (!row) throw new HttpError(401, "auth", "Session expired. Please log in.");
  return row;
}
