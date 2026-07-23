import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  ensureBroker,
  initialize,
  shutdown,
} from "../scripts/agent-wait-sponsor.mjs";
import { controlPath } from "../scripts/lib/config.mjs";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test("concurrent hooks converge on one local broker", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "agent-wait-sponsor-lifecycle-test-"));
  const env = {
    ...process.env,
    AGENT_WAIT_SPONSOR_DATA_DIR: dataDir,
    AGENT_WAIT_SPONSOR_NO_OPEN: "1",
  };
  try {
    initialize(true, env);
    const controls = await Promise.all(
      Array.from({ length: 8 }, () => ensureBroker(env)),
    );
    assert.equal(controls.every(Boolean), true);
    assert.equal(new Set(controls.map((control) => control.pid)).size, 1);
    assert.equal(new Set(controls.map((control) => control.port)).size, 1);
    assert.equal(existsSync(join(dataDir, "broker-start.lock")), false);
  } finally {
    await shutdown(env);
    const deadline = Date.now() + 3_000;
    while (existsSync(controlPath(env)) && Date.now() < deadline) {
      await sleep(50);
    }
    rmSync(dataDir, { recursive: true, force: true });
  }
});
