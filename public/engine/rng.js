// Deterministic random stream: HMAC-SHA256(seed, "<stream>:<counter>").
// Anyone holding the revealed seed can regenerate every number.
import { hmacSha256, utf8 } from "./sha256.js";

export class Rng {
  constructor(seed, stream = "") { this.key = utf8(seed); this.stream = stream; this.n = 0; }
  /** float in [0,1) with 48 bits of precision */
  next() {
    const mac = hmacSha256(this.key, `${this.stream}:${this.n++}`);
    let x = 0;
    for (let i = 0; i < 6; i++) x = x * 256 + mac[i];
    return x / 2 ** 48;
  }
  gauss() {
    const u = Math.max(this.next(), 1e-12), v = this.next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
}
