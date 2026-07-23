import assert from "node:assert/strict";
import { test } from "node:test";
import { validateConfig } from "../scripts/lib/config.mjs";

test("accepts a simple sponsor filename", () => {
  assert.equal(validateConfig({ sourceFile: "sponsors.local.json" }).sourceFile, "sponsors.local.json");
});

test("rejects traversal, drive-relative, and control-character filenames", () => {
  for (const sourceFile of [
    "../sponsors.json",
    "..\\sponsors.json",
    "D:sponsors.json",
    ".hidden",
    "sponsors\u0000.json",
  ]) {
    assert.throws(() => validateConfig({ sourceFile }), /simple filename/);
  }
});
