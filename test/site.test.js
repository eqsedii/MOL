// Safety net: fails the deploy if any page, script or stylesheet points at a file that is not in the repo
// (for example a misspelled folder or a file that did not upload).
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative, extname } from "node:path";

const pub = new URL("../public/", import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

test("every file referenced by pages and scripts exists", () => {
  const missing = [];
  const check = (file, ref) => {
    if (!ref || /^(https?:|\/\/|data:|mailto:|tel:|#)/.test(ref)) return;
    const clean = ref.split("#")[0].split("?")[0]; if (!clean || clean.endsWith("/")) return;
    const target = clean.startsWith("/") ? join(pub, clean) : join(dirname(file), clean);
    if (!existsSync(target)) missing.push(`${relative(pub, file)}  needs  ${clean}`);
  };
  for (const f of walk(pub)) {
    const ext = extname(f), t = readFileSync(f, "utf8");
    if (ext === ".html") for (const m of t.matchAll(/(?:src|href|poster)="([^"]+)"/g)) check(f, m[1]);
    if (ext === ".js") {
      for (const m of t.matchAll(/from\s+"([^"]+)"/g)) check(f, m[1]);
      for (const m of t.matchAll(/["'`](\/(?:img|media|assets|engine)\/[^"'`\s?)$]+\.[a-z0-9]+)/g)) check(f, m[1]);
    }
    if (ext === ".css") for (const m of t.matchAll(/url\(([^)]+)\)/g)) check(f, m[1].replace(/["']/g, ""));
  }
  assert.deepEqual([...new Set(missing)], [], "These files are missing (check folder spelling: it must be public/assets):\n" + [...new Set(missing)].join("\n"));
});
