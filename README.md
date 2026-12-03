# MoneyOdds League (MOL)

Virtual football: a new round every **3 minutes** (2 min betting + 1 min live), 20 fictional clubs,
38-week seasons, a live table, and a **provably fair** engine. Runs on Cloudflare's free tier
(Workers + D1). **Starts in DEMO mode: play money only.**

## What's inside
| Folder | What it is |
|---|---|
| `public/engine/` | The engine: SHA-256/HMAC RNG, Poisson match simulator, odds + margin. Runs on the server **and** in the player's browser (Fair tab). |
| `src/` | Cloudflare Worker API: accounts, bets, wallet ledger, settlement, standings. |
| `public/` | Mobile-first web app (installable PWA) using your logos and Money Odds colours. |
| `migrations/` | D1 database schema. |
| `test/` | 14 automated tests (engine maths, RTP, bets, settlement, limits). |
| `docs/` | `FAIRNESS.md`, `LINKING.md`, `LAUNCH-CHECKLIST.md` |

## Verified here
- Payout rate over 30,000 simulated matches per market: **92.5–92.6%** (theory 92.59%).
- Full flow in a phone-sized browser: sign up, bet, settle, fairness check. No console errors.
- Money safety: stakes/payouts are atomic and idempotent; concurrent bets cannot overspend.

## NOT verified yet (no internet in my workspace)
- The actual Cloudflare deploy and the GitHub Action. First run may need small fixes.

## Deploy from your phone (GitHub Actions)
1. Upload this folder's contents to your **MOL** repo (unzip, or use GitHub's "Add file → Upload files").
2. Cloudflare dashboard → **My Profile → API Tokens → Create Token** → template *Edit Cloudflare Workers*, then add **D1: Edit**. Copy the token. Also copy your **Account ID** (Workers & Pages overview).
3. In the MOL repo: **Settings → Secrets and variables → Actions → New secret**:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - `MASTER_SECRET` — a long random string (32+ chars). **Keep it private and backed up.** If you lose it, past rounds can't be re-verified.
4. **Actions → Deploy MOL → Run workflow.** It runs the tests, creates the database, applies migrations and deploys.
5. Your league appears at `https://mol-league.<your-subdomain>.workers.dev`. See `docs/LINKING.md` for `league.moneyoddspredictions.co.ke`.

## Run locally (optional, on a computer)
`npm test` · `npm run dev` → http://localhost:8787 (uses an in-memory database).

## Free-tier notes
- Workers Free allows ~100,000 API requests/day. The app polls lightly (about 5 requests per user per round), so roughly 100+ active players/day. Static files are free and unlimited.
- Workers Free has a 10 ms CPU limit per request. PIN hashing (PBKDF2) may occasionally exceed it; if login errors appear, switch to Workers Paid ($5/month). You will want that before real money anyway.

## Settings (`wrangler.toml`)
`DEMO_MODE` (keep `true`) · `MARGIN` (0.08) · optional limits via env: `MIN_STAKE_CENTS`, `MAX_STAKE_CENTS`, `MAX_PAYOUT_CENTS`, `MAX_LEGS`, `DEMO_BALANCE_CENTS`.
