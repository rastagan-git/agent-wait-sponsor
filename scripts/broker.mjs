#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  controlPath,
  dataDirectory,
  loadConfig,
  readJson,
  statsPath,
  writeJsonAtomic,
} from "./lib/config.mjs";
import { loadCards } from "./lib/provider.mjs";
import { TurnState } from "./lib/turn-state.mjs";

const moduleDir = dirname(fileURLToPath(import.meta.url));
const root = join(moduleDir, "..");
const assetsDir = join(root, "assets");
const HOST = "127.0.0.1";
const MAX_BODY_BYTES = 16 * 1024;
const CONTROL_PATTERN = /^[a-f0-9]{64}$/;
const START_LOCK = "broker-start.lock";

function token(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

function ownsStartLock(dataDir, nonce) {
  if (!nonce) return true;
  try {
    return readFileSync(join(dataDir, START_LOCK), "utf8") === nonce;
  } catch {
    return false;
  }
}

function readAsset(name) {
  return readFileSync(join(assetsDir, name));
}

function send(response, status, body, headers = {}) {
  const buffer = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  response.writeHead(status, {
    "Content-Length": buffer.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  });
  response.end(buffer);
}

function sendJson(response, status, value) {
  send(response, status, JSON.stringify(value), {
    "Content-Type": "application/json; charset=utf-8",
  });
}

async function readBody(request) {
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) throw new Error("request body is too large");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  return text ? JSON.parse(text) : {};
}

function bearer(request) {
  const value = String(request.headers.authorization || "");
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}

function cookieValue(request, name) {
  const cookies = String(request.headers.cookie || "").split(";");
  for (const cookie of cookies) {
    const [key, ...parts] = cookie.trim().split("=");
    if (key === name) return decodeURIComponent(parts.join("="));
  }
  return "";
}

function openUrl(url) {
  let child;
  if (process.platform === "win32") {
    child = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
    });
  } else if (process.platform === "darwin") {
    child = spawn("open", [url], { detached: true, stdio: "ignore" });
  } else {
    child = spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
  }
  child.on("error", () => {});
  child.unref();
}

function originAllowed(request, origin) {
  const supplied = String(request.headers.origin || "");
  return !supplied || supplied === origin;
}

function loadExistingStats(env) {
  const input = readJson(statsPath(env), {});
  return {
    impressions: Number.isFinite(Number(input.impressions))
      ? Math.max(0, Math.round(Number(input.impressions)))
      : 0,
    clicks: Number.isFinite(Number(input.clicks))
      ? Math.max(0, Math.round(Number(input.clicks)))
      : 0,
    visibleMs: Number.isFinite(Number(input.visibleMs))
      ? Math.max(0, Math.round(Number(input.visibleMs)))
      : 0,
  };
}

export async function startBroker({
  env = process.env,
  noOpen = env.AGENT_WAIT_SPONSOR_NO_OPEN === "1",
} = {}) {
  const config = loadConfig(env);
  if (!config.enabled) throw new Error("Agent Wait Sponsor is disabled");
  const dataDir = dataDirectory(env);
  const cards = loadCards(dataDir, config.sourceFile);
  const state = new TurnState({
    cards,
    minimumVisibleMs: config.minimumVisibleMs,
    maxTurnAgeMs: config.maxTurnAgeMs,
  });
  state.stats = loadExistingStats(env);

  const controlToken = token();
  let viewerBootstrapToken = token();
  const viewerSessionToken = token();
  const viewerCookieName = `aws_${token(9)}`;
  const viewerPathPrefix = `/v/${token(18)}`;
  const viewerRoute = `${viewerPathPrefix}/viewer`;
  let viewerLastSeenAt = 0;
  let lastVisibilityAt = 0;
  let lastOpenAt = 0;
  let shuttingDown = false;

  const html = readAsset("viewer.html");
  const css = readAsset("viewer.css");
  const javascript = readAsset("viewer.js");

  let origin = "";
  let viewerUrl = "";
  let control = null;

  const server = createServer(async (request, response) => {
    try {
      if (origin && String(request.headers.host || "") !== new URL(origin).host) {
        return send(response, 421, "Misdirected request");
      }
      const url = new URL(request.url || "/", origin);
      const isControl = bearer(request) === controlToken;
      const isViewer =
        cookieValue(request, viewerCookieName) === viewerSessionToken &&
        originAllowed(request, origin);

      if (request.method === "GET" && url.pathname === "/control/health") {
        if (!isControl) return sendJson(response, 401, { ok: false });
        return sendJson(response, 200, { ok: true, pid: process.pid });
      }

      if (request.method === "POST" && url.pathname === "/control/event") {
        if (!isControl) return sendJson(response, 401, { ok: false });
        const body = await readBody(request);
        if (
          body?.v !== 1 ||
          !["turn.started", "turn.stopped"].includes(body.event) ||
          !CONTROL_PATTERN.test(String(body.turnKey || ""))
        ) {
          return sendJson(response, 400, { ok: false });
        }
        const before = state.snapshot();
        if (body.event === "turn.started") state.start(body.turnKey);
        else state.stop(body.turnKey);
        const after = state.snapshot();
        writeJsonAtomic(statsPath(env), after.stats);

        if (
          body.event === "turn.started" &&
          config.autoOpen &&
          !noOpen &&
          Date.now() - viewerLastSeenAt > 5_000 &&
          Date.now() - lastOpenAt >= config.reopenCooldownMs
        ) {
          lastOpenAt = Date.now();
          openUrl(viewerUrl);
        }
        return sendJson(response, 200, {
          ok: true,
          changed: before.activeCount !== after.activeCount,
        });
      }

      if (request.method === "POST" && url.pathname === "/control/shutdown") {
        if (!isControl) return sendJson(response, 401, { ok: false });
        sendJson(response, 200, { ok: true });
        shuttingDown = true;
        setImmediate(() => server.close());
        return;
      }

      if (
        request.method === "GET" &&
        url.pathname === viewerRoute &&
        url.searchParams.get("bootstrap") === viewerBootstrapToken
      ) {
        viewerBootstrapToken = token();
        viewerUrl = `${origin}${viewerRoute}?bootstrap=${encodeURIComponent(
          viewerBootstrapToken,
        )}`;
        if (control) {
          control.viewerUrl = viewerUrl;
          writeJsonAtomic(controlPath(env), control);
        }
        response.writeHead(302, {
          Location: viewerRoute,
          "Cache-Control": "no-store",
          "Set-Cookie": `${viewerCookieName}=${encodeURIComponent(
            viewerSessionToken,
          )}; HttpOnly; SameSite=Strict; Path=${viewerPathPrefix}/`,
        });
        return response.end();
      }

      if (request.method === "GET" && url.pathname === viewerRoute) {
        if (!isViewer) return send(response, 401, "Viewer authorization required");
        return send(response, 200, html, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
          "Referrer-Policy": "no-referrer",
          "Cross-Origin-Opener-Policy": "same-origin",
          "Cross-Origin-Resource-Policy": "same-origin",
          "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
          "X-Frame-Options": "DENY",
        });
      }

      if (request.method === "GET" && url.pathname === `${viewerPathPrefix}/viewer.css`) {
        if (!isViewer) return send(response, 401, "");
        return send(response, 200, css, { "Content-Type": "text/css; charset=utf-8" });
      }

      if (request.method === "GET" && url.pathname === `${viewerPathPrefix}/viewer.js`) {
        if (!isViewer) return send(response, 401, "");
        return send(response, 200, javascript, {
          "Content-Type": "text/javascript; charset=utf-8",
        });
      }

      if (request.method === "GET" && url.pathname === `${viewerPathPrefix}/api/state`) {
        if (!isViewer) return sendJson(response, 401, { ok: false });
        viewerLastSeenAt = Date.now();
        return sendJson(response, 200, state.snapshot());
      }

      if (
        request.method === "POST" &&
        url.pathname === `${viewerPathPrefix}/api/visibility`
      ) {
        if (!isViewer) return sendJson(response, 401, { ok: false });
        viewerLastSeenAt = Date.now();
        lastVisibilityAt = Date.now();
        const body = await readBody(request);
        state.updateVisibility({
          visible: body.visible === true,
          focused: body.focused === true,
          ratio: Math.max(0, Math.min(1, Number(body.ratio) || 0)),
        });
        return sendJson(response, 200, { ok: true });
      }

      if (request.method === "POST" && url.pathname === `${viewerPathPrefix}/api/click`) {
        if (!isViewer) return sendJson(response, 401, { ok: false });
        viewerLastSeenAt = Date.now();
        const counted = state.click();
        writeJsonAtomic(statsPath(env), state.snapshot().stats);
        return sendJson(response, 200, { ok: true, counted });
      }

      return send(response, 404, "Not found");
    } catch {
      return sendJson(response, 400, { ok: false });
    }
  });

  const startNonce = String(env.AGENT_WAIT_SPONSOR_START_NONCE || "");
  if (!ownsStartLock(dataDir, startNonce)) {
    throw new Error("Broker startup ownership was lost");
  }

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, HOST, resolve);
  });

  if (!ownsStartLock(dataDir, startNonce)) {
    await new Promise((resolve) => server.close(resolve));
    throw new Error("Broker startup ownership was lost");
  }

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  origin = `http://${HOST}:${port}`;
  viewerUrl = `${origin}${viewerRoute}?bootstrap=${encodeURIComponent(
    viewerBootstrapToken,
  )}`;

  control = {
    version: 1,
    pid: process.pid,
    port,
    controlToken,
    viewerUrl,
    startedAt: new Date().toISOString(),
  };
  writeJsonAtomic(controlPath(env), control);
  if (startNonce && ownsStartLock(dataDir, startNonce)) {
    rmSync(join(dataDir, START_LOCK), { force: true });
  }

  const sweep = setInterval(() => {
    const before = state.snapshot();
    state.cleanup();
    const after = state.snapshot();
    if (
      before.activeCount !== after.activeCount ||
      before.stats.visibleMs !== after.stats.visibleMs
    ) {
      writeJsonAtomic(statsPath(env), after.stats);
    }
  }, 10_000);
  sweep.unref();

  const visibilityWatch = setInterval(() => {
    if (lastVisibilityAt && Date.now() - lastVisibilityAt > 3_500) {
      state.updateVisibility({ visible: false, focused: false, ratio: 0 });
      lastVisibilityAt = 0;
    }
  }, 1_000);
  visibilityWatch.unref();

  const close = () =>
    new Promise((resolve) => {
      shuttingDown = true;
      clearInterval(sweep);
      clearInterval(visibilityWatch);
      server.close(resolve);
    });

  server.on("close", () => {
    clearInterval(sweep);
    clearInterval(visibilityWatch);
    const existing = readJson(controlPath(env), {});
    if (Number(existing.pid) === process.pid) {
      rmSync(controlPath(env), { force: true });
    }
  });

  server.on("error", () => {
    if (!shuttingDown) process.exitCode = 1;
  });

  return { server, close, control, state, origin, viewerPathPrefix };
}

async function main() {
  if (process.argv[2] !== "serve") process.exit(2);
  await startBroker();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    process.exitCode = 1;
  });
}
