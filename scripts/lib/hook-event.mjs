import { createHmac } from "node:crypto";

export const MAX_HOOK_INPUT_BYTES = 1024 * 1024;

export async function readHookInput(stream = process.stdin) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_HOOK_INPUT_BYTES) {
      throw new Error("Hook input exceeds the local safety limit");
    }
    chunks.push(buffer);
  }
  if (!chunks.length) return {};
  const text = Buffer.concat(chunks).toString("utf8").trim();
  return text ? JSON.parse(text) : {};
}

export function computeTurnKey(secret, sessionId, turnId) {
  return createHmac("sha256", secret)
    .update(String(sessionId))
    .update("\0")
    .update(String(turnId))
    .digest("hex");
}

export function projectHookEvent(input, action, secret) {
  if (!input || typeof input !== "object") return null;
  const sessionId = String(input.session_id || input.sessionId || "").trim();
  const turnId = String(input.turn_id || input.turnId || "").trim();
  if (!sessionId || !turnId) return null;
  if (action !== "start" && action !== "stop") return null;
  return {
    v: 1,
    event: action === "start" ? "turn.started" : "turn.stopped",
    turnKey: computeTurnKey(secret, sessionId, turnId),
  };
}
