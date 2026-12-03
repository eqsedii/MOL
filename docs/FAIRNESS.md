# How fairness works

1. **Secret seed per round** = `HMAC-SHA256(MASTER_SECRET, "round:<n>")`.
2. **Commit** = `SHA-256(seed)`, shown to players *before* betting opens.
3. Scores are drawn from the seed with a deterministic HMAC stream (`public/engine/rng.js`).
4. After the round ends the seed is revealed. Anyone can check `SHA-256(seed) = commit` and re-run the simulation (Fair tab does it in the browser).
5. **Odds and results use the same Poisson probabilities**, with an 8% margin on odds, so the payout rate is ~92.6% by construction (confirmed by simulation in `test/engine.test.js`).
6. Odds are recomputed on the server for every bet; the client never sends odds.
7. Live scores shown during the 60s play phase come from the same pre-determined result, revealed minute by minute only after betting has closed.

## Honest limitation (important for certification)
The commit proves the operator did not change a result after bets were placed. It does **not** stop the operator from knowing results in advance, because the operator holds `MASTER_SECRET`. Test labs and the GRA will look at this. Ways to strengthen it before real money:
- Mix in an external public randomness source (e.g. a future block hash or drand beacon) that nobody controls.
- Keep the secret in a separate, access-logged service so nobody (including staff) can read future seeds.
- Add per-player client seeds for optional extra verification.
