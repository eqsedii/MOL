# How fairness works

1. **Secret seed per round** = `HMAC-SHA256(MASTER_SECRET, "<league>:round:<n>")`.
2. **Commit** = `SHA-256(seed)`. Both the seed and commit of every finished round are stored in the `rounds` table for auditors and test labs.
3. Scores are drawn from the seed with a deterministic HMAC stream (`public/engine/rng.js`) using the same probabilities that set the odds, so published prices and real results agree.
4. Odds are recomputed on the server for every bet; the browser never sends odds.
5. A round's results are sent to the browser only after betting on that round has closed.

The public "Fair" page was removed from the website in v0.2. It can return later, for example as a regulator-facing page.

## Honest limitation (important for certification)
The commit proves a result was not changed after bets were placed. It does **not** stop the operator from knowing future results, because the operator holds `MASTER_SECRET`. Test labs and the GRA will look at this. Ways to strengthen it before real money:
- Mix in an external public randomness source (for example a drand beacon) that nobody controls.
- Keep the secret in a separate, access-logged service so nobody (including staff) can read future seeds.
