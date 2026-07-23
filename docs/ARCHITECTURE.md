# Architecture

## Data flow

```text
Codex UserPromptSubmit / Stop
        |
        | full hook JSON exists transiently in process memory
        v
short-lived hook CLI
        |
        | HMAC(session_id, turn_id) only
        v
127.0.0.1 broker  <---->  local viewer
        |
        +---- local sponsors.json
        +---- local aggregate stats.json
```

The hook input can contain a prompt, working directory, transcript path, model,
and assistant output. `scripts/lib/hook-event.mjs` parses the bounded input and
immediately creates a three-field event:

```json
{
  "v": 1,
  "event": "turn.started",
  "turnKey": "HMAC-SHA256 output"
}
```

The raw input is not logged, written to disk, included in the viewer state, or
passed to sponsor cards.

## Components

- `hooks/hooks.json`: maps `UserPromptSubmit` to start and `Stop` to stop.
- `scripts/agent-wait-sponsor.mjs`: fail-open hook CLI, initialization, status,
  enable/disable, and broker discovery.
- `scripts/broker.mjs`: one loopback HTTP server, authenticated control surface,
  viewer assets, and local state.
- `scripts/lib/turn-state.mjs`: idempotent turn reference counting, tombstones,
  TTL cleanup, focus/visibility time, and aggregate counters.
- `scripts/lib/provider.mjs`: strict local JSON validation and card projection.
- `assets/`: static local UI. It renders provider text with `textContent`.

## Lifecycle

The first enabled start event acquires a nonce-owned startup lock and spawns one
detached broker. Concurrent hooks poll the authenticated control file and
converge on the same PID and port. The broker verifies lock ownership before
publishing its control capability and removes only the lock whose nonce it
owns. A failed startup leaves the lock for bounded stale recovery.

Each `(session_id, turn_id)` pair becomes a keyed local identifier. Duplicate
starts are idempotent. A stop creates a short tombstone so a delayed start
cannot resurrect a completed turn. Overlapping turns share one card; the card
returns to idle only when the final turn stops or expires.

The broker is intentionally not restarted with active state. A crash marks the
in-progress exposure as lost rather than manufacturing a recoverable
impression.

## Viewer authorization

- The server binds to `127.0.0.1` on a random port.
- Control requests require a random bearer token stored in the user data
  directory.
- The first viewer navigation uses a random bootstrap capability. Successful
  use rotates that capability immediately.
- Viewer endpoints live below a random path and require a path-scoped,
  HttpOnly, SameSite cookie.
- Host and Origin checks reject cross-origin requests.
- CSP blocks remote scripts, frames, objects, forms, and remote images.
- Landing URLs are HTTPS-only and open only after a user click.

The control file is mode `0600` on POSIX where supported. Windows relies on the
inherited ACL of the user's profile directory.

## Measurement

The viewer reports Page Visibility, focus, and Intersection Observer ratio once
per second. Time is accumulated only while all three tests pass and at least
50% of the card is visible. Gaps are bounded to reduce over-counting after a
sleeping or closed tab. `pagehide` sends an explicit inactive beacon, and the
broker also expires a missing visibility heartbeat.

`stats.json` contains aggregate local impressions, clicks, and visible
milliseconds. It deliberately has no currency, CPM, payout, publisher account,
or remote receipt. See [Provider rules](./PROVIDER_SPEC.md).

## Failure behavior

- Hook errors are swallowed and `{}` is returned so a sponsor failure does not
  block a Codex turn.
- Missing session or turn identifiers produce no global stop.
- Invalid cards prevent enablement from being committed.
- `disable` remains a kill switch even when the existing config is malformed.
- A missing `Stop` is handled by maximum-turn-age cleanup.
- Browser tabs are not force-killed; after shutdown they show the broker as
  unavailable.
