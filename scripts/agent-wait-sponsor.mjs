#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import {
  closeSync,
  copyFileSync,
  existsSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  DEFAULT_CONFIG,
  configPath,
  controlPath,
  dataDirectory,
  ensureDirectory,
  getOrCreateSecret,
  loadConfig,
  pluginRoot,
  readJson,
  saveConfig,
  statsPath,
  validateConfig,
} from "./lib/config.mjs";
import { projectHookEvent, readHookInput } from "./lib/hook-event.mjs";
import { loadCards } from "./lib/provider.mjs";

const START_LOCK = "broker-start.lock";

function createStartLock(path) {
  const nonce = randomBytes(16).toString("hex");
  const handle = openSync(path, "wx", 0o600);
  writeFileSync(handle, nonce, { encoding: "utf8" });
  return { handle, nonce };
}

function ownsStartLock(path, nonce) {
  if (!nonce) return false;
  try {
    return readFileSync(path, "utf8") === nonce;
  } catch {
    return false;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestControl(control, pathname, options = {}) {
  if (
    !control ||
    !Number.isInteger(Number(control.port)) ||
    !String(control.controlToken || "")
  ) {
    return null;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 700);
  try {
    const response = await fetch(
      `http://127.0.0.1:${Number(control.port)}${pathname}`,
      {
        method: options.method || "GET",
        headers: {
          Authorization: `Bearer ${control.controlToken}`,
          ...(options.body ? { "Content-Type": "application/json" } : {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      },
    );
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function currentBroker(env = process.env) {
  const control = readJson(controlPath(env), null);
  if (!control) return null;
  const health = await requestControl(control, "/control/health");
  if (health?.ok) return control;
  rmSync(controlPath(env), { force: true });
  return null;
}

async function ensureBroker(env = process.env) {
  const existing = await currentBroker(env);
  if (existing) return existing;

  const dataDir = dataDirectory(env);
  ensureDirectory(dataDir);
  const lockPath = join(dataDir, START_LOCK);
  let lockHandle = null;
  let lockNonce = "";
  let ownsLock = false;
  let brokerReady = false;
  try {
    try {
      const created = createStartLock(lockPath);
      lockHandle = created.handle;
      lockNonce = created.nonce;
      ownsLock = true;
    } catch {
      try {
        if (Date.now() - statSync(lockPath).mtimeMs > 10_000) {
          rmSync(lockPath, { force: true });
          const created = createStartLock(lockPath);
          lockHandle = created.handle;
          lockNonce = created.nonce;
          ownsLock = true;
        }
      } catch {
        // Another hook is starting the broker.
      }
    }

    if (lockHandle !== null) {
      closeSync(lockHandle);
      lockHandle = null;
      const child = spawn(process.execPath, [join(pluginRoot, "scripts", "broker.mjs"), "serve"], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: {
          ...env,
          PLUGIN_ROOT: env.PLUGIN_ROOT || pluginRoot,
          AGENT_WAIT_SPONSOR_DATA_DIR: dataDir,
          AGENT_WAIT_SPONSOR_START_NONCE: lockNonce,
        },
      });
      child.on("error", () => {});
      child.unref();
    }

    const deadline = Date.now() + 1_600;
    while (Date.now() < deadline) {
      const control = await currentBroker(env);
      if (control) {
        brokerReady = true;
        return control;
      }
      await sleep(60);
    }
    return null;
  } finally {
    if (lockHandle !== null) closeSync(lockHandle);
    if (ownsLock && brokerReady && ownsStartLock(lockPath, lockNonce)) {
      try {
        rmSync(lockPath, { force: true });
      } catch {
        // Best effort; stale locks are reclaimed on the next start.
      }
    }
  }
}

async function runHook(action, env = process.env) {
  try {
    const config = loadConfig(env);
    if (!config.enabled) return;
    const input = await readHookInput();
    const projected = projectHookEvent(input, action, getOrCreateSecret(env));
    if (!projected) return;
    const control =
      action === "start" ? await ensureBroker(env) : await currentBroker(env);
    if (!control) return;
    await requestControl(control, "/control/event", {
      method: "POST",
      body: projected,
    });
  } catch {
    // Hooks are deliberately fail-open. Never block a Codex turn because a
    // local sponsor viewer is missing or misconfigured.
  }
}

function initialize(enable, env = process.env) {
  const dataDir = dataDirectory(env);
  ensureDirectory(dataDir);
  const sponsorPath = join(dataDir, "sponsors.json");
  if (!existsSync(sponsorPath)) {
    copyFileSync(join(pluginRoot, "sponsors.example.json"), sponsorPath);
  }
  let current;
  try {
    current = loadConfig(env);
  } catch {
    current = { ...DEFAULT_CONFIG };
  }
  const config = validateConfig({ ...current, enabled: enable });
  loadCards(dataDir, config.sourceFile);
  getOrCreateSecret(env);
  saveConfig(config, env);
  return { config, dataDir };
}

async function setEnabled(enabled, env = process.env) {
  if (enabled) return initialize(true, env);

  const dataDir = dataDirectory(env);
  ensureDirectory(dataDir);
  let current;
  try {
    current = loadConfig(env);
  } catch {
    current = { ...DEFAULT_CONFIG };
  }
  const config = saveConfig({ ...current, enabled: false }, env);
  const control = await currentBroker(env);
  if (control) {
    await requestControl(control, "/control/shutdown", { method: "POST" });
  }
  return { config, dataDir };
}

async function printStatus(env = process.env) {
  const config = loadConfig(env);
  const broker = await currentBroker(env);
  const stats = readJson(statsPath(env), {
    impressions: 0,
    clicks: 0,
    visibleMs: 0,
  });
  process.stdout.write(
    `${JSON.stringify(
      {
        enabled: config.enabled,
        autoOpen: config.autoOpen,
        dataDirectory: dataDirectory(env),
        brokerRunning: Boolean(broker),
        stats,
      },
      null,
      2,
    )}\n`,
  );
}

async function shutdown(env = process.env) {
  const control = await currentBroker(env);
  if (!control) return false;
  const result = await requestControl(control, "/control/shutdown", {
    method: "POST",
  });
  return result?.ok === true;
}

async function main() {
  const [command, subcommand, ...rest] = process.argv.slice(2);

  if (command === "hook" && ["start", "stop"].includes(subcommand)) {
    await runHook(subcommand);
    process.stdout.write("{}\n");
    return;
  }

  if (command === "init") {
    const enabled = rest.includes("--enable") || subcommand === "--enable";
    const { config, dataDir } = initialize(enabled);
    process.stdout.write(
      `Initialized ${dataDir}\nEnabled: ${config.enabled}\n` +
        (config.enabled
          ? "Open Codex /hooks and review the plugin hooks before use.\n"
          : "Run the enable command after reviewing config.json and sponsors.json.\n"),
    );
    return;
  }

  if (command === "enable") {
    const { dataDir } = await setEnabled(true);
    process.stdout.write(`Enabled Agent Wait Sponsor in ${dataDir}\n`);
    return;
  }

  if (command === "disable") {
    const { dataDir } = await setEnabled(false);
    process.stdout.write(`Disabled Agent Wait Sponsor in ${dataDir}\n`);
    return;
  }

  if (command === "status") {
    await printStatus();
    return;
  }

  if (command === "shutdown") {
    process.stdout.write((await shutdown()) ? "Broker stopped.\n" : "Broker was not running.\n");
    return;
  }

  if (command === "doctor") {
    const config = loadConfig();
    const cards = config.enabled
      ? loadCards(dataDirectory(), config.sourceFile).length
      : 0;
    process.stdout.write(
      `${JSON.stringify(
        {
          node: process.version,
          configPath: configPath(),
          enabled: config.enabled,
          cards,
          hookFile: existsSync(join(pluginRoot, "hooks", "hooks.json")),
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  process.stderr.write(
    "Usage: agent-wait-sponsor.mjs init [--enable] | enable | disable | status | doctor | shutdown\n",
  );
  process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}

export {
  currentBroker,
  ensureBroker,
  initialize,
  requestControl,
  runHook,
  setEnabled,
  shutdown,
};
