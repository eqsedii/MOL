# MoneyOdds League (MOL)

Virtual football in the style of Odileague: **six leagues, a new kick-off every 2 minutes, 29 markets, live scoreboards and instant resulting.** Runs on Cloudflare's free tier (Workers + D1). **Demo mode: play money only.**

## Pages
Home · League (matches) · Match (all markets) · Results · Standings · My bets · My account · Sign in · How to play · Responsible gambling · Terms · Privacy

## Folders
| Folder | What it is |
|---|---|
| `public/engine/` | The engine: HMAC-SHA256 random stream, goal model, 29 markets, fixtures, clock. Runs on the server and in the browser. |
| `src/` | Cloudflare Worker API: accounts, bets, wallet ledger, settlement, standings. |
| `public/` | The website (HTML pages, `assets/` CSS + JS, `media/` hero video, `img/` logos). |
| `migrations/` | D1 database schema (applied automatically on deploy). |
| `test/` | 19 automated tests. They run on every deploy; a failing test stops the deploy. |
| `docs/` | `CHANGES-v0.2.md`, `FAIRNESS.md`, `LINKING.md`, `LAUNCH-CHECKLIST.md` |

## Verified by tests
- Every pick of every market (426 checked) matches simulated results within normal statistical noise.
- Blended payout rate over simulated books: 85.1% at the 85% setting.
- Bets, settlement, limits, self-exclusion, overspending and the ledger are tested against an independent simulation.

## Settings (`wrangler.toml`)
- `DEMO_MODE = "true"` keeps play money. Do not change until licence and certification are done.
- `RTP = "0.85"` payout rate. Lower = bigger house edge, but prices get worse; the code floors it at 0.70.
- Optional env: `MIN_STAKE_CENTS`, `MAX_STAKE_CENTS`, `MAX_PAYOUT_CENTS`, `MAX_LEGS`, `DEMO_BALANCE_CENTS`.
- Licence line in the footer: edit `LICENCE_TEXT` in `public/assets/js/layout.js` once issued.

## Deploy
Push to `main` and the "Deploy MOL" GitHub Action tests, migrates and deploys. Secrets needed once: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `MASTER_SECRET` (keep a private backup of the last one).

## Free-tier notes
Workers Free allows about 100,000 requests/day for the whole Cloudflare account (shared with your main site). The league pages poll lightly (one request about every 45 s per player, plus bets). Static files are free and unlimited. Move to Workers Paid ($5/month) before launch.

## Run locally (optional, on a computer)
`npm test` · `npm run dev` then open http://localhost:8787
