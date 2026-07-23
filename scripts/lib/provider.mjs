import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

const LIMITS = Object.freeze({
  id: 80,
  sponsor: 80,
  headline: 140,
  body: 400,
  ctaLabel: 40,
  landingUrl: 2_048,
});

function cleanText(value, field, required = true) {
  const text = typeof value === "string" ? value.trim() : "";
  if (required && !text) throw new Error(`${field} is required`);
  if (text.length > LIMITS[field]) throw new Error(`${field} is too long`);
  return text;
}

function cleanLandingUrl(value) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return "";
  if (text.length > LIMITS.landingUrl) {
    throw new Error("landingUrl is too long");
  }
  const url = new URL(text);
  if (url.protocol !== "https:") {
    throw new Error("landingUrl must use HTTPS");
  }
  if (url.username || url.password) {
    throw new Error("landingUrl must not contain embedded credentials");
  }
  return url.toString();
}

export function validateCard(input) {
  if (!input || typeof input !== "object") throw new Error("card must be an object");
  const landingUrl = cleanLandingUrl(input.landingUrl);
  const ctaLabel = cleanText(input.ctaLabel, "ctaLabel", false);
  if (Boolean(landingUrl) !== Boolean(ctaLabel)) {
    throw new Error("ctaLabel and landingUrl must either both be set or both be empty");
  }
  return Object.freeze({
    id: cleanText(input.id, "id"),
    sponsor: cleanText(input.sponsor, "sponsor"),
    headline: cleanText(input.headline, "headline"),
    body: cleanText(input.body, "body"),
    ctaLabel,
    landingUrl,
  });
}

export function validateCardDocument(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.cards)) {
    throw new Error("Sponsor file must contain version 1 and a cards array");
  }
  const cards = input.cards.map(validateCard);
  if (!cards.length) throw new Error("At least one sponsor card is required");
  if (cards.length > 100) throw new Error("At most 100 sponsor cards are supported");
  const ids = new Set();
  for (const card of cards) {
    if (ids.has(card.id)) throw new Error(`Duplicate card id: ${card.id}`);
    ids.add(card.id);
  }
  return cards;
}

export function loadCards(dataDir, sourceFile) {
  const base = resolve(dataDir);
  const path = resolve(base, sourceFile);
  const relation = relative(base, path);
  if (
    !relation ||
    isAbsolute(relation) ||
    relation === ".." ||
    relation.startsWith(`..${sep}`) ||
    relation.includes("\0")
  ) {
    throw new Error("Sponsor file escaped the plugin data directory");
  }
  if (statSync(path).size > 256 * 1024) {
    throw new Error("Sponsor file exceeds the 256 KiB safety limit");
  }
  return validateCardDocument(JSON.parse(readFileSync(path, "utf8")));
}

export function chooseCard(cards, seed) {
  if (!cards.length) throw new Error("No sponsor cards are available");
  const digest = createHash("sha256").update(String(seed)).digest();
  return cards[digest.readUInt32BE(0) % cards.length];
}
