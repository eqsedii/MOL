// Fictional clubs (no real-world team names or trademarks).
// [name, code, attack, defence]  -> defence is "goals conceded factor" (lower = better).
export const TEAMS = [
  ["Lions Gate", "LGT", 1.30, 0.80], ["Blue Falcons", "BFA", 1.22, 0.86],
  ["Golden Eagles", "GEA", 1.18, 0.90], ["Savanna Stars", "SAV", 1.12, 0.92],
  ["Coastal Rangers", "CRA", 1.08, 0.95], ["Rift Valley", "RVA", 1.05, 0.97],
  ["Highland United", "HIG", 1.02, 0.98], ["Lakeside FC", "LAK", 1.00, 1.00],
  ["Thunder City", "THU", 1.15, 1.02], ["Royal Cheetahs", "CHE", 0.98, 1.00],
  ["Desert Kings", "DKI", 0.95, 1.03], ["Iron Hornets", "HOR", 0.92, 1.04],
  ["Silver Wolves", "WOL", 0.90, 1.06], ["Crimson Tide", "CRI", 1.10, 1.10],
  ["Northern Giants", "NOR", 0.88, 1.08], ["Phoenix Rising", "PHO", 0.85, 1.10],
  ["Harbour Town", "HAR", 0.82, 1.12], ["Black Panthers", "PAN", 0.95, 1.15],
  ["Sunrise Athletic", "SUN", 0.80, 1.15], ["Emerald FC", "EME", 0.78, 1.18],
].map(([name, code, atk, def]) => ({ name, code, atk, def }));
