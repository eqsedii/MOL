import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { sha256Hex, hmacHex } from "../public/engine/sha256.js";

test("sha256 matches node crypto", () => {
  for (const s of ["", "abc", "x".repeat(55), "x".repeat(56), "x".repeat(64), "x".repeat(1000)])
    assert.equal(sha256Hex(s), createHash("sha256").update(s).digest("hex"));
});
test("hmac matches node crypto", () => {
  for (const [k, m] of [["k", "m"], ["secret", "round:5"], ["x".repeat(100), "long key"]])
    assert.equal(hmacHex(k, m), createHmac("sha256", k).update(m).digest("hex"));
});
