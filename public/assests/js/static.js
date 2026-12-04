import { $, S } from "./core.js";
import { boot } from "./layout.js";
await boot();
const r = $("#rtp"); if (r && S.health) r.textContent = Math.round(S.health.rtp * 100) + "%";
