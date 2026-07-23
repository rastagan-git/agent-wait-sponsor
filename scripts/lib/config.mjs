import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const moduleDir = dirname(fileURLToPath(import.meta.url));
export const pluginRoot = resolve(moduleDir, "..", "..");

export const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  enabled: false,
  autoOpen: true,
  minimumVisibleMs: 2_000,
  maxTurnAgeMs: 60 * 60 * 1_000,
  reopenCooldownMs: 15_000,
  sourceFile: "sponsors.json",
});

export function dataDirectory(env = process.env) {
  return resolve(
    env.AGENT_WAIT_SPONSOR_DATA_DIR ||
      env.PLUGIN_DATA ||
      join(homedir(), ".agent-wait-sponsor"),
  );
}

export function ensureDirectory(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  try {
    chmodSync(path, 0o700);
  } catch {
    // Windows does not apply POSIX modes. The directory still lives in the
    // current user's profile unless an explicit test path is supplied.
  }
}

export function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(path, value) {
  ensureDirectory(dirname(path));
  const temporary = `${path}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  renameSync(temporary, path);
  try {
    chmodSync(path, 0o600);
  } catch {
    // Best effort on Windows.
  }
}

function boundedNumber(value, fallback, minimum, maximum) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(maximum, Math.max(minimum, Math.round(numeric)));
}

export function validateConfig(input = {}) {
  const sourceFile =
    typeof input.sourceFile === "string" && input.sourceFile.trim()
      ? input.sourceFile.trim()
      : DEFAULT_CONFIG.sourceFile;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(sourceFile)) {
    throw new Error(
      "sourceFile must be a simple filename inside the plugin data directory",
    );
  }
  return {
    version: 1,
    enabled: input.enabled === true,
    autoOpen: input.autoOpen !== false,
    minimumVisibleMs: boundedNumber(
      input.minimumVisibleMs,
      DEFAULT_CONFIG.minimumVisibleMs,
      1_000,
      60_000,
    ),
    maxTurnAgeMs: boundedNumber(
      input.maxTurnAgeMs,
      DEFAULT_CONFIG.maxTurnAgeMs,
      60_000,
      24 * 60 * 60 * 1_000,
    ),
    reopenCooldownMs: boundedNumber(
      input.reopenCooldownMs,
      DEFAULT_CONFIG.reopenCooldownMs,
      1_000,
      10 * 60 * 1_000,
    ),
    sourceFile,
  };
}

export function configPath(env = process.env) {
  return join(dataDirectory(env), "config.json");
}

export function loadConfig(env = process.env) {
  const path = configPath(env);
  if (!existsSync(path)) return { ...DEFAULT_CONFIG };
  return validateConfig(readJson(path, {}));
}

export function saveConfig(config, env = process.env) {
  const validated = validateConfig(config);
  writeJsonAtomic(configPath(env), validated);
  return validated;
}

export function secretPath(env = process.env) {
  return join(dataDirectory(env), "secret.key");
}

export function getOrCreateSecret(env = process.env) {
  const path = secretPath(env);
  ensureDirectory(dirname(path));
  if (existsSync(path)) {
    const secret = readFileSync(path);
    if (secret.length === 32) return secret;
    throw new Error("The local secret has an unexpected length");
  }
  const secret = randomBytes(32);
  writeFileSync(path, secret, { mode: 0o600 });
  try {
    chmodSync(path, 0o600);
  } catch {
    // Best effort on Windows.
  }
  return secret;
}

export function controlPath(env = process.env) {
  return join(dataDirectory(env), "broker.json");
}

export function statsPath(env = process.env) {
  return join(dataDirectory(env), "stats.json");
}
