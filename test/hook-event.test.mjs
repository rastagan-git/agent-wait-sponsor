import assert from "node:assert/strict";
import { test } from "node:test";
import { computeTurnKey, projectHookEvent } from "../scripts/lib/hook-event.mjs";

const secret = Buffer.alloc(32, 7);

test("projects only a keyed turn identifier", () => {
  const projected = projectHookEvent(
    {
      session_id: "session-private",
      turn_id: "turn-private",
      prompt: "do not retain this prompt",
      cwd: "C:\\private\\repo",
      transcript_path: "C:\\private\\transcript.jsonl",
      last_assistant_message: "also private",
      model: "private-model",
    },
    "start",
    secret,
  );

  assert.deepEqual(Object.keys(projected).sort(), ["event", "turnKey", "v"]);
  assert.equal(projected.event, "turn.started");
  assert.match(projected.turnKey, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(projected), /private|prompt|cwd|model/i);
});

test("turn keys are stable per pair and unlinkable across pairs", () => {
  const first = computeTurnKey(secret, "session-a", "turn-a");
  assert.equal(first, computeTurnKey(secret, "session-a", "turn-a"));
  assert.notEqual(first, computeTurnKey(secret, "session-a", "turn-b"));
  assert.notEqual(first, computeTurnKey(Buffer.alloc(32, 8), "session-a", "turn-a"));
});

test("missing identifiers fail closed without a global stop", () => {
  assert.equal(projectHookEvent({ session_id: "only-session" }, "stop", secret), null);
  assert.equal(projectHookEvent({ turn_id: "only-turn" }, "stop", secret), null);
  assert.equal(projectHookEvent({}, "start", secret), null);
});
