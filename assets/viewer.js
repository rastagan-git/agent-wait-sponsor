"use strict";

const elements = {
  shell: document.querySelector(".shell"),
  idle: document.getElementById("idle"),
  card: document.getElementById("card"),
  status: document.getElementById("status"),
  sponsor: document.getElementById("sponsor"),
  headline: document.getElementById("headline"),
  body: document.getElementById("body"),
  cta: document.getElementById("cta"),
  activeCount: document.getElementById("active-count"),
  stats: document.getElementById("stats"),
};

let intersectionRatio = 0;
let lastCardId = "";

function setText(element, value) {
  element.textContent = typeof value === "string" ? value : "";
}

function render(state) {
  const active = state?.active === true && state?.card;
  elements.idle.hidden = Boolean(active);
  elements.card.hidden = !active;
  elements.status.classList.toggle("is-active", Boolean(active));
  setText(elements.status, active ? "Codex is working" : "Idle");

  const stats = state?.stats || {};
  setText(
    elements.stats,
    `${Number(stats.impressions || 0)} locally qualified · ${Math.round(
      Number(stats.visibleMs || 0) / 1000,
    )}s visible`,
  );

  if (!active) {
    lastCardId = "";
    return;
  }

  const card = state.card;
  setText(elements.activeCount, `${state.activeCount} active turn${state.activeCount === 1 ? "" : "s"}`);
  if (card.id !== lastCardId) {
    lastCardId = card.id;
    setText(elements.sponsor, card.sponsor);
    setText(elements.headline, card.headline);
    setText(elements.body, card.body);

    if (card.ctaLabel && card.landingUrl) {
      elements.cta.hidden = false;
      elements.cta.href = card.landingUrl;
      setText(elements.cta, card.ctaLabel);
    } else {
      elements.cta.hidden = true;
      elements.cta.removeAttribute("href");
      setText(elements.cta, "");
    }
  }
}

async function refresh() {
  try {
    const response = await fetch("api/state", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error("state unavailable");
    render(await response.json());
  } catch {
    setText(elements.status, "Local broker unavailable");
    elements.status.classList.remove("is-active");
  }
}

function reportVisibility() {
  fetch("api/visibility", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      visible: document.visibilityState === "visible",
      focused: document.hasFocus(),
      ratio: intersectionRatio,
    }),
    keepalive: true,
  }).catch(() => {});
}

function reportInactive() {
  const payload = new Blob(
    [JSON.stringify({ visible: false, focused: false, ratio: 0 })],
    { type: "application/json" },
  );
  navigator.sendBeacon("api/visibility", payload);
}

const observer = new IntersectionObserver(
  (entries) => {
    const entry = entries[0];
    intersectionRatio = entry ? entry.intersectionRatio : 0;
    reportVisibility();
  },
  { threshold: [0, 0.5, 1] },
);
observer.observe(elements.card);

document.addEventListener("visibilitychange", reportVisibility);
window.addEventListener("focus", reportVisibility);
window.addEventListener("blur", reportVisibility);
window.addEventListener("pagehide", reportInactive);

elements.cta.addEventListener("click", () => {
  const payload = new Blob(["{}"], { type: "application/json" });
  navigator.sendBeacon("api/click", payload);
});

setInterval(() => {
  refresh();
  reportVisibility();
}, 1_000);

refresh();
reportVisibility();
