import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { pluginRoot } from "../scripts/lib/config.mjs";

function run(command, input, dataDir) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      cwd: pluginRoot,
      env: {
        ...process.env,
        PLUGIN_ROOT: pluginRoot,
        AGENT_WAIT_SPONSOR_DATA_DIR: dataDir,
        AGENT_WAIT_SPONSOR_NO_OPEN: "1",
      },
      shell: true,
      windowsHide: true,
    });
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
    child.stdin.end(input);
  });
}

test("platform hook commands return valid fail-open JSON", async () => {
  const hooks = JSON.parse(readFileSync(join(pluginRoot, "hooks", "hooks.json"), "utf8"));
  const dataDir = mkdtempSync(join(tmpdir(), "agent-wait-sponsor-hook-test-"));
  try {
    for (const event of ["UserPromptSubmit", "Stop"]) {
      const entry = hooks.hooks[event][0].hooks[0];
      const command = process.platform === "win32" ? entry.commandWindows : entry.command;
      const result = await run(
        command,
        JSON.stringify({
          session_id: "hook-config-session",
          turn_id: `hook-config-${event}`,
          prompt: "must not be retained",
          last_assistant_message: "must not be retained",
        }),
        dataDir,
      );
      assert.equal(result.code, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout), {});
    }
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
});
