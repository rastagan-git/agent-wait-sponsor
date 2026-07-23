import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initialize, setEnabled } from "../scripts/agent-wait-sponsor.mjs";

test("disable remains an available kill switch with malformed config", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "agent-wait-sponsor-disable-test-"));
  const env = {
    ...process.env,
    AGENT_WAIT_SPONSOR_DATA_DIR: dataDir,
    AGENT_WAIT_SPONSOR_NO_OPEN: "1",
  };
  try {
    writeFileSync(
      join(dataDir, "config.json"),
      JSON.stringify({ enabled: true, sourceFile: "D:escaped.json" }),
    );
    await setEnabled(false, env);
    const config = JSON.parse(readFileSync(join(dataDir, "config.json"), "utf8"));
    assert.equal(config.enabled, false);
    assert.equal(config.sourceFile, "sponsors.json");
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
});

test("a bad sponsor file cannot commit an enabled configuration", () => {
  const dataDir = mkdtempSync(join(tmpdir(), "agent-wait-sponsor-init-test-"));
  const env = {
    ...process.env,
    AGENT_WAIT_SPONSOR_DATA_DIR: dataDir,
    AGENT_WAIT_SPONSOR_NO_OPEN: "1",
  };
  try {
    writeFileSync(
      join(dataDir, "config.json"),
      JSON.stringify({ enabled: false, sourceFile: "sponsors.json" }),
    );
    writeFileSync(join(dataDir, "sponsors.json"), "{\"version\":1,\"cards\":[]}");
    assert.throws(() => initialize(true, env), /At least one sponsor card/);
    const config = JSON.parse(readFileSync(join(dataDir, "config.json"), "utf8"));
    assert.equal(config.enabled, false);
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
});
