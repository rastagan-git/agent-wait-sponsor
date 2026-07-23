export class TurnState {
  constructor({ cards, minimumVisibleMs = 2_000, maxTurnAgeMs = 3_600_000, now = Date.now }) {
    if (!Array.isArray(cards) || !cards.length) throw new Error("cards are required");
    this.cards = cards;
    this.minimumVisibleMs = minimumVisibleMs;
    this.maxTurnAgeMs = maxTurnAgeMs;
    this.now = now;
    this.turns = new Map();
    this.tombstones = new Map();
    this.cardCursor = 0;
    this.activeCard = null;
    this.exposure = null;
    this.stats = { impressions: 0, clicks: 0, visibleMs: 0 };
  }

  cleanup(now = this.now()) {
    for (const [key, expiresAt] of this.tombstones) {
      if (expiresAt <= now) this.tombstones.delete(key);
    }
    for (const [key, turn] of this.turns) {
      if (now - turn.startedAt > this.maxTurnAgeMs) {
        this.turns.delete(key);
        this.tombstones.set(key, now + 5 * 60_000);
      }
    }
    if (this.turns.size === 0 && this.activeCard) this.#finalizeExposure(now);
  }

  start(turnKey, now = this.now()) {
    this.cleanup(now);
    if (this.tombstones.has(turnKey) || this.turns.has(turnKey)) return false;
    if (this.turns.size === 0) {
      this.activeCard = this.cards[this.cardCursor % this.cards.length];
      this.cardCursor += 1;
      this.exposure = {
        cardId: this.activeCard.id,
        visibleMs: 0,
        lastTick: now,
        viewable: false,
        clicked: false,
      };
    }
    this.turns.set(turnKey, { startedAt: now });
    return true;
  }

  stop(turnKey, now = this.now()) {
    this.cleanup(now);
    this.#tick(now);
    const existed = this.turns.delete(turnKey);
    this.tombstones.set(turnKey, now + 5 * 60_000);
    if (this.turns.size === 0 && this.activeCard) this.#finalizeExposure(now);
    return existed;
  }

  updateVisibility({ visible, focused, ratio }, now = this.now()) {
    this.cleanup(now);
    this.#tick(now);
    if (!this.exposure) return;
    this.exposure.viewable =
      this.turns.size > 0 &&
      visible === true &&
      focused === true &&
      Number(ratio) >= 0.5;
    this.exposure.lastTick = now;
  }

  click() {
    if (
      !this.activeCard ||
      !this.activeCard.landingUrl ||
      !this.exposure ||
      this.exposure.clicked ||
      this.turns.size === 0
    ) {
      return false;
    }
    this.exposure.clicked = true;
    this.stats.clicks += 1;
    return true;
  }

  snapshot() {
    return {
      active: this.turns.size > 0,
      activeCount: this.turns.size,
      card: this.activeCard,
      stats: { ...this.stats },
    };
  }

  #tick(now) {
    if (!this.exposure) return;
    if (this.exposure.viewable) {
      const delta = Math.max(0, now - this.exposure.lastTick);
      this.exposure.visibleMs += Math.min(delta, 5_000);
    }
    this.exposure.lastTick = now;
  }

  #finalizeExposure(now) {
    this.#tick(now);
    if (this.exposure) {
      this.stats.visibleMs += this.exposure.visibleMs;
      if (this.exposure.visibleMs >= this.minimumVisibleMs) {
        this.stats.impressions += 1;
      }
    }
    this.activeCard = null;
    this.exposure = null;
  }
}
