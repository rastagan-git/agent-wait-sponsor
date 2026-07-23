import assert from "node:assert/strict";
import { test } from "node:test";
import { TurnState } from "../scripts/lib/turn-state.mjs";

const cards = [
  {
    id: "one",
    sponsor: "Fixture",
    headline: "One",
    body: "Body",
    ctaLabel: "",
    landingUrl: "",
  },
  {
    id: "two",
    sponsor: "Fixture",
    headline: "Two",
    body: "Body",
    ctaLabel: "",
    landingUrl: "",
  },
];

test("shares one exposure across concurrent turns", () => {
  let now = 1_000;
  const state = new TurnState({
    cards,
    minimumVisibleMs: 2_000,
    now: () => now,
  });

  assert.equal(state.start("a"), true);
  assert.equal(state.start("a"), false);
  assert.equal(state.start("b"), true);
  assert.equal(state.snapshot().activeCount, 2);

  state.updateVisibility({ visible: true, focused: true, ratio: 1 });
  now += 1_500;
  state.stop("a");
  assert.equal(state.snapshot().active, true);
  assert.equal(state.snapshot().stats.impressions, 0);

  now += 700;
  state.stop("b");
  assert.equal(state.snapshot().active, false);
  assert.equal(state.snapshot().stats.impressions, 1);
  assert.equal(state.snapshot().stats.visibleMs, 2_200);
});

test("hidden or unfocused time is not viewable", () => {
  let now = 10_000;
  const state = new TurnState({
    cards,
    minimumVisibleMs: 1_000,
    now: () => now,
  });
  state.start("a");
  state.updateVisibility({ visible: true, focused: false, ratio: 1 });
  now += 5_000;
  state.stop("a");
  assert.equal(state.snapshot().stats.impressions, 0);
  assert.equal(state.snapshot().stats.visibleMs, 0);
});

test("a stop tombstone prevents late start resurrection", () => {
  let now = 20_000;
  const state = new TurnState({ cards, now: () => now });
  assert.equal(state.stop("late"), false);
  assert.equal(state.start("late"), false);
  assert.equal(state.snapshot().activeCount, 0);
});

test("counts at most one local click per exposure", () => {
  const clickable = [{ ...cards[0], landingUrl: "https://example.com/", ctaLabel: "Visit" }];
  const state = new TurnState({ cards: clickable });
  state.start("clickable");
  assert.equal(state.click(), true);
  assert.equal(state.click(), false);
  assert.equal(state.snapshot().stats.clicks, 1);
});

test("stale turns expire without fabricating an impression", () => {
  let now = 30_000;
  const state = new TurnState({
    cards,
    minimumVisibleMs: 1_000,
    maxTurnAgeMs: 60_000,
    now: () => now,
  });
  state.start("stale");
  now += 60_001;
  state.cleanup();
  assert.equal(state.snapshot().active, false);
  assert.equal(state.snapshot().stats.impressions, 0);
  assert.equal(state.start("stale"), false);
});
