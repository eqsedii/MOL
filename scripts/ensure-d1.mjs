// Creates the D1 database if it does not exist and writes its id into wrangler.toml.
// Needs CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID in the environment (set as GitHub secrets).
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const NAME = "mol-db";
const run = (c) => execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const list = () => JSON.parse(run("npx wrangler d1 list --json"));
let db = list().find((d) => d.name === NAME);
if (!db) { console.log("Creating D1 database", NAME); run(`npx wrangler d1 create ${NAME}`); db = list().find((d) => d.name === NAME); }
if (!db) throw new Error("Could not find or create D1 database");
const id = db.uuid || db.id || db.database_id;
writeFileSync("wrangler.toml", readFileSync("wrangler.toml", "utf8").replace(/database_id = "[^"]*"/, `database_id = "${id}"`));
console.log("D1 ready:", id);
