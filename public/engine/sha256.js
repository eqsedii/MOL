// Pure-JS synchronous SHA-256 + HMAC-SHA256 (no dependencies).
// Used so the SAME code runs in the Worker and in the player's browser
// (the "Fair" tab re-computes results with this exact file).
const P = [];
for (let n = 2; P.length < 64; n++) { if (P.every((p) => n % p)) P.push(n); }
const frac = (x) => x - Math.floor(x);
const K = P.map((p) => Math.floor(frac(Math.cbrt(p)) * 2 ** 32) >>> 0);
const H0 = P.slice(0, 8).map((p) => Math.floor(frac(Math.sqrt(p)) * 2 ** 32) >>> 0);
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

export function utf8(s) { return new TextEncoder().encode(s); }
export function toHex(b) { return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); }

export function sha256(data) {
  const bytes = typeof data === "string" ? utf8(data) : data;
  const l = bytes.length, total = (((l + 9 + 63) >> 6) << 6);
  const m = new Uint8Array(total);
  m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor((l * 8) / 2 ** 32));
  dv.setUint32(total - 4, (l * 8) >>> 0);
  const h = Uint32Array.from(H0), w = new Uint32Array(64);
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  const out = new Uint8Array(32), odv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) odv.setUint32(i * 4, h[i] >>> 0);
  return out;
}
export const sha256Hex = (d) => toHex(sha256(d));

export function hmacSha256(key, msg) {
  let k = typeof key === "string" ? utf8(key) : key;
  const m = typeof msg === "string" ? utf8(msg) : msg;
  if (k.length > 64) k = sha256(k);
  const ip = new Uint8Array(64 + m.length), op = new Uint8Array(96);
  for (let i = 0; i < 64; i++) { const kb = k[i] || 0; ip[i] = kb ^ 0x36; op[i] = kb ^ 0x5c; }
  ip.set(m, 64);
  op.set(sha256(ip), 64);
  return sha256(op);
}
export const hmacHex = (k, m) => toHex(hmacSha256(k, m));
