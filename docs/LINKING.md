# Linking MOL to Money Odds Predictions

Your main site (`moneyoddspredictions.co.ke`) is static pages + a Cloudflare Worker (`money-odds-api`). MOL is a **separate** Worker and database, so a problem in one cannot break the other.

## Option A: subdomain (recommended)
1. In `wrangler.toml` uncomment the `[[routes]]` block and set `league.moneyoddspredictions.co.ke`.
2. This needs the domain's DNS on the **same Cloudflare account**. If DNS is elsewhere, add a CNAME to your `mol-league.<subdomain>.workers.dev` address only if your registrar's DNS supports it, or move DNS to Cloudflare (free).
3. Push; the deploy workflow does the rest.

## Option B: simple link (works today)
Add a menu item on the main site pointing to the workers.dev URL. In `index.html` of the main repo, next to the existing nav links:
```html
<a href="https://league.moneyoddspredictions.co.ke">Virtual League</a>
```
(Use the workers.dev address until the subdomain is live.)

## Shared login (later)
Accounts are separate for now (phone + PIN). When you want one login for both, add a signed-token handoff from the main site; keep the wallet inside MOL only.
