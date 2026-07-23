import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseCard,
  validateCard,
  validateCardDocument,
} from "../scripts/lib/provider.mjs";

const valid = {
  id: "demo",
  sponsor: "Example sponsor",
  headline: "A plain-text sponsor card",
  body: "No remote HTML, script, iframe, or tracking pixel is accepted.",
  ctaLabel: "Learn more",
  landingUrl: "https://example.com/path",
};

test("accepts a bounded declarative sponsor card", () => {
  const card = validateCard(valid);
  assert.equal(card.landingUrl, "https://example.com/path");
  assert.equal(Object.isFrozen(card), true);
});

test("rejects executable and ambiguous destinations", () => {
  assert.throws(
    () => validateCard({ ...valid, landingUrl: "javascript:alert(1)" }),
    /HTTPS/,
  );
  assert.throws(
    () => validateCard({ ...valid, landingUrl: "http://example.com" }),
    /HTTPS/,
  );
  assert.throws(
    () => validateCard({ ...valid, landingUrl: "https://user:pass@example.com" }),
    /credentials/,
  );
  assert.throws(
    () => validateCard({ ...valid, landingUrl: "", ctaLabel: "Click" }),
    /both be set/,
  );
  assert.throws(
    () => validateCard({ ...valid, headline: "x".repeat(141) }),
    /too long/,
  );
  assert.throws(
    () =>
      validateCard({
        ...valid,
        landingUrl: `https://example.com/${"x".repeat(2_100)}`,
      }),
    /too long/,
  );
});

test("rejects duplicate ids and rotates deterministically", () => {
  assert.throws(
    () => validateCardDocument({ version: 1, cards: [valid, valid] }),
    /Duplicate/,
  );
  const cards = validateCardDocument({
    version: 1,
    cards: [valid, { ...valid, id: "demo-two" }],
  });
  assert.deepEqual(chooseCard(cards, "same-seed"), chooseCard(cards, "same-seed"));
});
