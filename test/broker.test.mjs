import assert from "node:assert/strict";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { startBroker } from "../scripts/broker.mjs";

const cleanups = [];

afterEach(async () => {
  while (cleanups.length) await cleanups.pop()();
});

function fixtureDirectory() {
  const dir = mkdtempSync(join(tmpdir(), "agent-wait-sponsor-test-"));
  writeFileSync(
    join(dir, "config.json"),
    JSON.stringify({
      version: 1,
      enabled: true,
      autoOpen: false,
      minimumVisibleMs: 1_000,
      maxTurnAgeMs: 60_000,
      reopenCooldownMs: 1_000,
      sourceFile: "sponsors.json",
    }),
  );
  writeFileSync(
    join(dir, "sponsors.json"),
    JSON.stringify({
      version: 1,
      cards: [
        {
          id: "fixture",
          sponsor: "Fixture",
          headline: "Offline integration test",
          body: "No real advertisement is loaded.",
          ctaLabel: "",
          landingUrl: "",
        },
      ],
    }),
  );
  return dir;
}

test("broker authenticates control and viewer surfaces", async () => {
  const dir = fixtureDirectory();
  const env = {
    ...process.env,
    AGENT_WAIT_SPONSOR_DATA_DIR: dir,
    AGENT_WAIT_SPONSOR_NO_OPEN: "1",
  };
  const broker = await startBroker({ env, noOpen: true });
  cleanups.push(async () => {
    await broker.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const unauthorized = await fetch(`${broker.origin}/control/health`);
  assert.equal(unauthorized.status, 401);

  const headers = {
    Authorization: `Bearer ${broker.control.controlToken}`,
    "Content-Type": "application/json",
  };
  const start = await fetch(`${broker.origin}/control/event`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      v: 1,
      event: "turn.started",
      turnKey: "a".repeat(64),
    }),
  });
  assert.equal(start.status, 200);

  const firstBootstrapUrl = broker.control.viewerUrl;
  const bootstrap = await fetch(firstBootstrapUrl, { redirect: "manual" });
  assert.equal(bootstrap.status, 302);
  assert.equal(bootstrap.headers.get("location"), `${broker.viewerPathPrefix}/viewer`);
  assert.notEqual(broker.control.viewerUrl, firstBootstrapUrl);
  assert.equal(
    (await fetch(firstBootstrapUrl, { redirect: "manual" })).status,
    401,
  );
  const cookie = bootstrap.headers.get("set-cookie").split(";")[0];
  assert.match(
    bootstrap.headers.get("set-cookie"),
    new RegExp(`Path=${broker.viewerPathPrefix.replaceAll("/", "\\/")}\\/`),
  );

  const viewer = await fetch(`${broker.origin}${broker.viewerPathPrefix}/viewer`, {
    headers: { Cookie: cookie },
  });
  assert.equal(viewer.status, 200);
  assert.match(await viewer.text(), /Agent Wait Sponsor/);
  assert.match(viewer.headers.get("content-security-policy"), /default-src 'none'/);
  assert.equal(
    (await fetch(`${broker.origin}/viewer`, { headers: { Cookie: cookie } })).status,
    404,
  );

  const state = await fetch(`${broker.origin}${broker.viewerPathPrefix}/api/state`, {
    headers: { Cookie: cookie },
  });
  const snapshot = await state.json();
  assert.equal(snapshot.activeCount, 1);
  assert.equal(snapshot.card.id, "fixture");
  assert.equal("turnKey" in snapshot, false);
  assert.equal(
    (
      await fetch(`${broker.origin}${broker.viewerPathPrefix}/api/state`, {
        headers: { Cookie: cookie, Origin: "https://evil.example" },
      })
    ).status,
    401,
  );

  const stop = await fetch(`${broker.origin}/control/event`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      v: 1,
      event: "turn.stopped",
      turnKey: "a".repeat(64),
    }),
  });
  assert.equal(stop.status, 200);
  assert.equal(broker.state.snapshot().active, false);
});
