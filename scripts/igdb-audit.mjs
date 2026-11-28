import https from "https";

// Credentials come from the environment, never from source.
// Run with: node --env-file=apps/web/.env.local scripts/igdb-audit.mjs
const CLIENT_ID = process.env.IGDB_CLIENT_ID;
const CLIENT_SECRET = process.env.IGDB_CLIENT_SECRET;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("Missing IGDB_CLIENT_ID or IGDB_CLIENT_SECRET. See apps/web/.env.example.");
  process.exit(1);
}

const GAMES = [
  { slug: "elden-ring",                              igdbId: 119133, title: "Elden Ring" },
  { slug: "the-legend-of-zelda-breath-of-the-wild",  igdbId: 7346,   title: "The Legend of Zelda: Breath of the Wild" },
  { slug: "hades--1",                                igdbId: 113112, title: "Hades" },
  { slug: "red-dead-redemption-2",                   igdbId: 25076,  title: "Red Dead Redemption 2" },
  { slug: "cyberpunk-2077",                          igdbId: 1877,   title: "Cyberpunk 2077" },
  { slug: "god-of-war-ragnarok",                     igdbId: 112875, title: "God of War Ragnarök" },
  { slug: "baldurs-gate-iii",                        igdbId: 119171, title: "Baldur's Gate III" },
  { slug: "hollow-knight",                           igdbId: 14593,  title: "Hollow Knight" },
];

function request(url, opts = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, opts, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    req.on("error", reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

async function main() {
  // 1. Get Twitch OAuth token
  const tokenRes = await request(
    `https://id.twitch.tv/oauth2/token?client_id=${CLIENT_ID}&client_secret=${CLIENT_SECRET}&grant_type=client_credentials`,
    { method: "POST" }
  );
  const token = tokenRes.body.access_token;
  console.log("Got Twitch token ✓\n");

  // 2. Fetch all 8 games by ID in one IGDB request
  const ids = GAMES.map((g) => g.igdbId).join(",");
  const igdbRes = await request("https://api.igdb.com/v4/games", {
    method: "POST",
    headers: {
      "Client-ID": CLIENT_ID,
      Authorization: `Bearer ${token}`,
      "Content-Type": "text/plain",
    },
    body: `fields id,slug,name; where id = (${ids}); limit 10;`,
  });

  const live = igdbRes.body;
  const liveById = Object.fromEntries(live.map((g) => [g.id, g]));

  console.log("Audit results:");
  console.log("=".repeat(70));

  let allOk = true;
  for (const game of GAMES) {
    const found = liveById[game.igdbId];
    if (!found) {
      console.log(`❌ NOT FOUND  igdbId=${game.igdbId} (${game.title})`);
      allOk = false;
      continue;
    }
    const slugOk = found.slug === game.slug;
    const nameOk = found.name === game.title;
    const status = slugOk && nameOk ? "✅" : "❌";
    if (!slugOk || !nameOk) allOk = false;
    console.log(`${status} igdbId=${game.igdbId} — ${found.name}`);
    if (!slugOk) console.log(`   slug  seed="${game.slug}"  live="${found.slug}"`);
    if (!nameOk) console.log(`   name  seed="${game.title}"  live="${found.name}"`);
  }

  console.log("=".repeat(70));
  console.log(allOk ? "\n✅ All games verified — no mismatches." : "\n❌ Mismatches found — fix seed.ts.");
}

main().catch(console.error);
