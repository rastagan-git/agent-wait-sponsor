import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { test } from "node:test";
import {
  currentBroker,
  initialize,
  shutdown,
} from "../scripts/agent-wait-sponsor.mjs";
import { pluginRoot } from "../scripts/lib/config.mjs";

function runCli(args, input, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [join(pluginRoot, "scripts", "agent-wait-sponsor.mjs"), ...args],
      {
        cwd: pluginRoot,
        env,
        windowsHide: true,
      },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(JSON.stringify(input));
  });
}

function allFileText(directory) {
  let output = "";
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isFile()) output += readFileSync(path).toString("utf8");
  }
  return output;
}

test("enabled start/stop hooks keep private fields out of local state", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "agent-wait-sponsor-hook-live-test-"));
  const env = {
    ...process.env,
    AGENT_WAIT_SPONSOR_DATA_DIR: dataDir,
    AGENT_WAIT_SPONSOR_NO_OPEN: "1",
  };
  const identity = {
    session_id: "integration-session",
    turn_id: "integration-turn",
  };
  const promptSentinel = "PRIVATE_PROMPT_INTEGRATION_SENTINEL";
  const outputSentinel = "PRIVATE_OUTPUT_INTEGRATION_SENTINEL";
  try {
    initialize(true, env);
    const started = await runCli(
      ["hook", "start"],
      {
        ...identity,
        prompt: promptSentinel,
        cwd: "C:\\private\\workspace",
        transcript_path: "C:\\private\\transcript.jsonl",
      },
      env,
    );
    assert.equal(started.code, 0, started.stderr);
    assert.deepEqual(JSON.parse(started.stdout), {});
    assert.ok(await currentBroker(env));

    const stopped = await runCli(
      ["hook", "stop"],
      {
        ...identity,
        last_assistant_message: outputSentinel,
      },
      env,
    );
    assert.equal(stopped.code, 0, stopped.stderr);
    assert.deepEqual(JSON.parse(stopped.stdout), {});

    const persisted = allFileText(dataDir);
    assert.doesNotMatch(persisted, new RegExp(promptSentinel));
    assert.doesNotMatch(persisted, new RegExp(outputSentinel));
    assert.doesNotMatch(persisted, /private\\workspace|private\\transcript/i);
  } finally {
    await shutdown(env);
    rmSync(dataDir, { recursive: true, force: true });
  }
});
