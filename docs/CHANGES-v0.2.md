# MOL v0.2 — what changed

**New look and structure.** The site is now separate pages instead of one screen: Home (hero video), League (matches), Match (all markets), Results, Standings, My bets, My account, Sign in, How to play, Responsible gambling, Terms, Privacy.

**Six leagues** in the Odileague style: English, Spanish, Kenyan, Italian, World Cup, Champions. Each has 20 teams with familiar names, simple coloured shirts (no crests), its own fixtures, table and results. Kick-offs are staggered so something is always live.

**Odileague-style game loop.** A new kick-off every 2 minutes per league. Bet on any of the next 12 kick-offs until 3 seconds before it starts. A match plays for about 100 seconds (90 game minutes plus a half-time). Live scoreboard with goal minutes and half-time score.

**29 markets**: 1X2, GG/NG, Double Chance, Over/Under 1.5/2.5/3.5, 1X2 & GG/NG, 1X2 & Over/Under (1.5 to 5.5), Correct Score, Half-Time Double Chance, Half Time/Full Time, First Team to Score, Half-Time Result, Goal:Goal Half Time, Half-Time Score, Handicap -1/-2, Multi-Goals, Home/Away Goal-No Goal, Home/Away Over/Under 1.5, Time of First Goal, Total Goals, Odd/Even.

**Instant resulting.** In My bets, legs such as GG, Over, first scorer and half-time markets show a tick or cross as soon as they are decided.

**Effects.** Intro video that plays once and rests on the logo, drifting gold dust, pulsing LIVE badges, goal flashes and score pops, odds flip when you change market, ripple on taps, confetti when you place or win a bet, count-up balances, scroll reveals, results ticker. All effects switch off for people who prefer reduced motion.

**Removed:** the Fair tab and verification page. (The seed and commit for every round are still stored in the database for auditors.)

**Payout rate** is now one setting: `RTP` in `wrangler.toml` (default 0.85, so the house keeps 15%). The code will not go below 0.70, because below that most favourites hit the 1.01 odds floor and the prices stop being honest.

## Database reset (demo only)
Migration `0002_leagues.sql` rebuilds the bets, ledger and rounds tables. Accounts are kept, balances reset to KES 1,000 play money, old demo bets are removed.

## Files to delete from the repo (optional tidy-up, they are no longer used)
- public/app.js
- public/style.css
- public/engine/odds.js
- public/engine/teams.js
