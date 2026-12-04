// Six virtual leagues. Team names follow what Kenyan fans know; no crests, kits are simple colour shirts.
// Row format: name | code | strength (-1..1) | style (-1 defensive .. +1 attacking) | shirt colour | trim colour
const T = (s) => s.trim().split("\n").map((l) => {
  const [name, code, str, style, c1, c2] = l.split("|").map((x) => x.trim());
  return { name, code, str: Number(str), style: Number(style), c1: "#" + c1, c2: "#" + c2 };
});

export const LEAGUES = [
  { id: "english", name: "English League", short: "EL", offset: 0, base: [1.5, 1.2], teams: T(`
Manchester Blue|MCI|0.95|0.3|6cabdd|ffffff
Liverpool|LIV|0.9|0.4|c8102e|ffffff
London Reds|ARS|0.85|0|ef0107|ffffff
London Blues|CHE|0.5|0.1|034694|ffffff
Tottenham|TOT|0.45|0.6|ffffff|132257
Manchester Reds|MUN|0.4|0.2|da291c|111111
Newcastle|NEW|0.4|0.1|111111|ffffff
Aston V|AVL|0.3|0.2|670e36|95bfe5
Brighton|BHA|0.15|0.3|0057b8|ffffff
West Ham|WHU|0.05|0.1|7a263a|1bb1e7
Palace|CRY|-0.05|0|1b458f|c4122e
Fulham|FUL|-0.1|0|ffffff|111111
Wolves|WOL|-0.2|-0.2|fdb913|111111
Everton|EVE|-0.2|-0.4|003399|ffffff
Leeds|LEE|-0.2|0.3|ffffff|1d428a
Leicester|LEI|-0.3|0.1|003090|fdbe11
Southampton|SOU|-0.5|0.2|d71920|ffffff
Burnley|BUR|-0.55|-0.2|6c1d45|99d6ea
West Brom|WBA|-0.65|-0.1|122f67|ffffff
Sheffield U|SHU|-0.9|-0.1|ee2737|ffffff`) },
  { id: "spanish", name: "Spanish League", short: "SL", offset: 20, base: [1.4, 1.1], teams: T(`
Real Madrid|RMA|1|0.3|ffffff|febe10
Barca|BAR|0.95|0.5|a50044|004d98
A.Madrid|ATM|0.85|-0.3|cb3524|ffffff
Villarreal|VIL|0.4|0.3|fbe106|005187
Sevilla|SEV|0.35|0|ffffff|d4021d
Betis|BET|0.3|0.1|0bb363|ffffff
R.Sociedad|RSO|0.3|0|0067b1|ffffff
A.Bilbao|ATH|0.25|-0.1|ee2523|ffffff
Valencia|VAL|0.15|0|ffffff|ff7900
Osasuna|OSA|0|-0.2|d91a21|0a346f
Getafe|GET|-0.1|-0.4|005999|ffffff
Celta Vigo|CEL|-0.1|0.2|8ac3ee|ffffff
Mallorca|MLL|-0.15|-0.2|e20613|111111
Alaves|ALA|-0.3|-0.3|0761af|ffffff
Espanyol|ESP|-0.35|-0.1|007fc8|ffffff
Levante|LEV|-0.4|0.1|b4053f|0b3e8c
Granada|GRA|-0.45|-0.1|a61b2b|ffffff
Valladolid|VLL|-0.6|0|5e2d79|ffffff
Leganes|LEG|-0.65|-0.2|ffffff|1a5ca8
Almeria|ALM|-0.75|0.1|ee1119|ffffff`) },
  { id: "kenyan", name: "Kenyan League", short: "KL", offset: 40, base: [1.25, 0.95], teams: T(`
Gor Mahia|GOR|0.9|0.1|009a44|ffffff
AFC Leopards|AFC|0.7|0|0b3d91|ffffff
Tusker|TUS|0.65|0|fdb913|111111
Homeboyz|KHB|0.5|0.1|c8102e|ffffff
Bandari|BAN|0.4|0|0b2a5c|ffffff
Kenya Police|KPO|0.3|-0.3|1f4fa3|ffffff
Sofapaka|SOF|0.25|0.2|0a8f3c|ffffff
Ulinzi Stars|ULI|0.2|-0.2|0a3d1f|ffd100
Posta Rangers|POS|0.1|-0.1|d71920|ffffff
Nzoia Sugar|NZO|0.05|0|ffffff|0a8f3c
Mathare United|MAT|0|0.3|ffdd00|0a8f3c
KCB|KCB|-0.05|0|0a5ea8|8dc63f
Murang'a Seal|MUR|-0.2|-0.1|f58220|0b2a5c
Shabana|SHA|-0.3|0.1|003d99|ffd100
Muhoroni Youth|MUH|-0.4|0|009a44|ffd100
Bidco United|BID|-0.4|-0.2|e30613|111111
Talanta|TAL|-0.5|0.2|ffd100|e30613
Nairobi City|NCS|-0.6|0|0b2a5c|ffd100
K. Sharks|KAS|-0.7|0.1|0b8fd8|ffffff
Vihiga United|VIH|-0.85|-0.1|8b1e3f|ffffff`) },
  { id: "italian", name: "Italian League", short: "IL", offset: 60, base: [1.35, 1.05], teams: T(`
Inter|INT|0.9|0.3|0068a8|111111
Juventus|JUV|0.85|-0.1|ffffff|111111
Napoli|NAP|0.8|0.2|12a0d7|ffffff
Milan|MIL|0.7|0.1|fb090b|111111
Atalanta|ATA|0.65|0.7|1e71b8|111111
Roma|ROM|0.55|0.1|8e1f2f|f0bc42
Lazio|LAZ|0.5|0.2|87d8f7|ffffff
Fiorentina|FIO|0.3|0.2|4f2683|ffffff
Bologna|BOL|0.2|0.1|1a2f48|a21c26
Torino|TOR|0.05|-0.1|8a1e1e|ffffff
Udinese|UDI|-0.1|-0.1|ffffff|111111
Genoa|GEN|-0.15|0|c9202f|0a1a4a
Sassuolo|SAS|-0.2|0.5|00a752|111111
Verona|VER|-0.3|0|f4d800|0a2e6f
Sampdoria|SAM|-0.35|0|0055a4|ffffff
Cagliari|CAG|-0.4|0.1|a8192c|0a2e6f
Empoli|EMP|-0.5|-0.1|0065b7|ffffff
Parma|PAR|-0.55|0.1|ffffff|fdd800
Lecce|LEC|-0.7|-0.2|f5d000|d6001c
Spezia|SPE|-0.8|-0.2|ffffff|111111`) },
  { id: "worldcup", name: "World Cup", short: "WC", offset: 80, base: [1.35, 1.05], teams: T(`
Brazil|BRA|0.95|0.5|ffdf00|009c3b
Argentina|ARG|0.95|0.3|75aadb|ffffff
France|FRA|0.95|0.2|0055a4|ffffff
England|ENG|0.85|0.1|ffffff|cf081f
Spain|SPA|0.85|0.3|c60b1e|ffc400
Germany|GER|0.8|0.4|ffffff|111111
Portugal|POR|0.8|0.3|c60b1e|006600
Netherlands|NED|0.75|0.3|f36c21|ffffff
Italy|ITA|0.7|-0.1|0068a8|ffffff
Belgium|BEL|0.65|0.2|e30613|111111
Croatia|CRO|0.55|0|ffffff|e30613
Uruguay|URU|0.5|-0.1|7ab2e2|111111
Morocco|MAR|0.45|-0.2|c1272d|006233
Colombia|COL|0.4|0.2|fcd116|003893
Mexico|MEX|0.3|0|006847|ffffff
USA|USA|0.25|0.1|ffffff|0a3161
Senegal|SEN|0.25|0|ffffff|00853f
Japan|JPN|0.2|0.1|0b3d91|ffffff
Nigeria|NGA|0.1|0.2|008751|ffffff
Ghana|GHA|0|0.1|fcd116|ce1126`) },
  { id: "champions", name: "Champions Cup", short: "CL", offset: 100, base: [1.5, 1.2], teams: T(`
Real Madrid|RMA|1|0.3|ffffff|febe10
Manchester Blue|MCI|0.95|0.3|6cabdd|ffffff
Bayern|BAY|0.9|0.4|dc052d|ffffff
Barca|BAR|0.85|0.5|a50044|004d98
PSG|PSG|0.8|0.4|004170|da291c
London Reds|ARS|0.8|0|ef0107|ffffff
Liverpool|LIV|0.8|0.4|c8102e|ffffff
Inter|INT|0.75|0.2|0068a8|111111
Leverkusen|LEV|0.7|0.4|e32219|111111
Atletico|ATM|0.6|-0.3|cb3524|ffffff
Dortmund|BVB|0.55|0.6|fde100|111111
Juventus|JUV|0.5|-0.1|ffffff|111111
Milan|MIL|0.5|0.1|fb090b|111111
Napoli|NAP|0.45|0.2|12a0d7|ffffff
Leipzig|RBL|0.4|0.3|dd0741|ffffff
Benfica|BEN|0.35|0.1|e30613|ffffff
Porto|POR|0.3|0|0a3a8c|ffffff
Ajax|AJA|0.1|0.4|ffffff|d2122e
Celtic|CEL|-0.1|0.2|0a7a3e|ffffff
Galatasaray|GAL|-0.15|0.2|a90432|fdb913`) },
];
export const leagueById = (id) => LEAGUES.find((l) => l.id === id) || null;
