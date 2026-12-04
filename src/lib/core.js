// Shared helpers: config, JSON/CORS responses.
export const nowSec = () => Math.floor(Date.now() / 1000);

export function cfg(env) {
  const n = (v, d) => (v === undefined || v === "" || Number.isNaN(Number(v)) ? d : Number(v));
  return {
    demo: String(env.DEMO_MODE ?? "true") !== "false",
    // Payout rate (RTP): share of stakes the game pays back on average. 0.85 = house keeps 15%.
    // Guard rail: below 70% most favourites hit the 1.01 odds floor, so the shown prices stop being honest.
    rtp: Math.min(0.98, Math.max(0.70, n(env.RTP, 0.85))),
    get margin() { return 1 / this.rtp - 1; },
    slotsAhead: 12,
    minStake: n(env.MIN_STAKE_CENTS, 1000),        // KES 10
    maxStake: n(env.MAX_STAKE_CENTS, 500000),      // KES 5,000
    maxPayout: n(env.MAX_PAYOUT_CENTS, 10000000),  // KES 100,000
    maxLegs: n(env.MAX_LEGS, 12),
    demoBalance: n(env.DEMO_BALANCE_CENTS, 100000),// KES 1,000 play money
  };
}

export class HttpError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const h = { Vary: "Origin" };
  if (origin && allowed.includes(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    h["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
  }
  return h;
}
export function respond(request, env, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders(request, env) },
  });
}
export function preflight(request, env) { return new Response(null, { status: 204, headers: corsHeaders(request, env) }); }
export async function readJson(request) {
  try { return await request.json(); } catch { throw new HttpError(400, "bad_json", "Invalid JSON body"); }
}
