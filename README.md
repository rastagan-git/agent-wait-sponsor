# Agent Wait Sponsor

[简体中文](./README-CN.md)

Agent Wait Sponsor is an opt-in, local-first Codex plugin that shows plain-text
sponsor cards while a Codex turn is active.

It is infrastructure for direct sponsor inventory, not an ad network, a payout
service, or evidence of passive income. Version 0.1 deliberately supports only
local sponsor files. It does not connect to iNeeds, Tencent Ads, or any other
remote ad provider. Distribution is through GitHub and the Codex plugin
marketplace format; this is not an npm package.

## What it protects

- Disabled by default. Nothing opens until you initialize and enable it.
- The hook receives Codex's event JSON, then immediately projects only
  `session_id` and `turn_id` into a local HMAC key. Prompt text, code, working
  paths, transcript paths, model names, and assistant output are not stored or
  sent to a sponsor.
- Sponsor cards are loaded from `~/.agent-wait-sponsor/sponsors.json`.
- The viewer and broker bind only to `127.0.0.1`. They use random capabilities,
  random URL paths, a path-scoped HttpOnly cookie, strict origin/host checks,
  and a restrictive Content Security Policy.
- Cards contain bounded plain text and an optional HTTPS link. Remote HTML,
  JavaScript, iframes, images, tracking pixels, and automatic clicks are not
  accepted.
- The project does not change proxy variables, bypass a VPN, or make provider
  requests. A remote request happens only after the user clicks an HTTPS CTA.
- Local counts are diagnostics. They are not billable impression receipts.

Codex officially exposes `UserPromptSubmit` and `Stop` as turn-scoped hooks.
The interval between them is the whole turn, not a precise "model thinking"
timer. See the [Codex hooks documentation](https://learn.chatgpt.com/docs/hooks).

## Requirements

- Codex with plugin lifecycle hooks
- Node.js 22 or newer
- A desktop browser for the viewer

## Install from a clone

```bash
git clone https://github.com/rastagan-git/agent-wait-sponsor.git
cd agent-wait-sponsor
npm test
codex plugin marketplace add .
codex plugin add agent-wait-sponsor@agent-wait-sponsor
```

Initialize the local data directory without enabling the viewer:

```bash
npm run init
```

Review and edit `~/.agent-wait-sponsor/sponsors.json`, then enable it:

```bash
npm run enable
```

In Codex, open `/hooks`, review the two plugin hooks, and explicitly trust them.
Start a new task if the newly installed plugin is not visible in the current
one.

## Sponsor file

The initializer copies [`sponsors.example.json`](./sponsors.example.json) to the
local data directory. A card has this shape:

```json
{
  "id": "direct-sponsor-2026-07",
  "sponsor": "Example sponsor",
  "headline": "A plain-text sponsor message",
  "body": "Agree on placement, measurement, and payment directly.",
  "ctaLabel": "Visit sponsor",
  "landingUrl": "https://example.com/"
}
```

Both CTA fields must be present or both must be empty. Only HTTPS destinations
are accepted. Restart the broker after changing cards:

```bash
npm run shutdown
```

The next eligible turn starts it again.

## Commands

| Command | Effect |
| --- | --- |
| `npm run init` | Create local config and examples, still disabled |
| `npm run enable` | Enable the hook behavior |
| `npm run disable` | Disable it and stop the local broker |
| `npm run status` | Show local configuration and aggregate counters |
| `npm run doctor` | Validate the runtime and active sponsor file |
| `npm run shutdown` | Stop the broker without changing enabled state |
| `npm test` | Run the offline test suite |

Configuration lives in `~/.agent-wait-sponsor/config.json`. See
[`config.example.json`](./config.example.json) for the supported fields.
`AGENT_WAIT_SPONSOR_DATA_DIR` can override the data path for development and
tests.

## Measurement semantics

One card is shared while one or more Codex turns overlap. A local impression is
counted only after the card has been visible, focused, and at least 50% in the
viewport for the configured minimum duration. A local click is counted at most
once per exposure and requires an actual user click.

These signals are honest-client measurements, not fraud-resistant proof.
Provider contracts decide whether an inventory format is allowed and whether an
event is payable. Do not use this project for self-clicking, encouraged traffic,
automatic navigation to landing pages, or manufactured impressions.

## Why there is no iNeeds adapter

This project began with a read-only audit of an iNeeds agent-ad installer. The
native bundle did not show obvious prompt exfiltration, but it delegated the
actual ad page to mutable remote content, deliberately bypassed configured
proxies, and contained no local payout ledger or proof of which publisher
received revenue. The bundle also had no source license.

The audited page used Tencent advertising inventory. The
[Tencent Ads Youlianghui Developer Agreement](https://public.gdtimg.com/adnet-web/static/agreement/%E8%85%BE%E8%AE%AF%E5%B9%BF%E5%91%8A%E4%BC%98%E9%87%8F%E6%B1%87%E5%BC%80%E5%8F%91%E8%80%85%E5%8D%8F%E8%AE%AE-20250514.pdf)
contains restrictions relevant to automatic browser navigation, self or
incentivized traffic, disruptive ad placement, and plugin-based traffic
hijacking. A provider integration therefore needs explicit contractual approval
for this inventory format; technical compatibility alone is not permission.

See the full, non-secret [audit notes](./docs/INEEDS-AUDIT.md). This repository
is a clean-room implementation and contains no copied vendor code, signed
installation token, publisher identifier, placement identifier, or private
share URL.

## Known limitations

- A turn can include tool calls, approvals, and waiting time; it is not pure
  inference time.
- A crash or forced shutdown may skip `Stop`; stale turns expire by TTL.
- Active exposure time is intentionally not recovered after a broker crash.
- Local aggregate counts have no monetary value until a sponsor contract says
  otherwise.
- The viewer remains on an idle local screen after a turn. Cross-browser tab
  killing is intentionally avoided.
- Headless or remote Codex sessions cannot summon a browser on another machine.
- Version 0.1 has no remote provider adapter, payout calculation, or withdrawal
  flow.

Read [Architecture](./docs/ARCHITECTURE.md),
[Provider rules](./docs/PROVIDER_SPEC.md), and [Security](./SECURITY.md) before
adding a networked provider.

## Uninstall

From the clone:

```bash
npm run disable
codex plugin remove agent-wait-sponsor@agent-wait-sponsor
codex plugin marketplace remove agent-wait-sponsor
```

The local data directory is retained so uninstalling the plugin does not
silently destroy sponsor configuration or counters. Delete
`~/.agent-wait-sponsor` yourself only after reviewing it.

## Development

```bash
npm run check
npm test
```

The test suite is offline and uses fixture cards only. Contributions must follow
[`CONTRIBUTING.md`](./CONTRIBUTING.md).

Apache-2.0 licensed. See [`LICENSE`](./LICENSE).
