# iNeeds installer audit

Audit date: 2026-07-23

This was a read-only review of the signed installer page, downloaded manifest,
native bundle, and the advertising page it referenced. No installer,
uninstaller, vendor test, or live-ad workflow was executed. Secret installation
tokens, site identifiers, placement identifiers, and private share paths are
intentionally omitted.

This document describes observed technical and contract risks. It is not an
accusation of malware and not a legal opinion.

## What the native bundle did

- Added Codex `UserPromptSubmit` and `Stop` hooks.
- Opened one remote advertising page while one or more turns were active.
- On Windows, used a persistent dedicated browser profile and a predictable
  local DevTools port.
- Removed proxy environment variables and launched supported browsers with
  proxy-bypass flags.
- Stored raw session and turn identifiers locally, while the native runtime did
  not place prompt text in the remote URL.
- Spawned one detached Node timer per distinct turn for expiry cleanup.
- Used broad whole-config backup/restore and substring-based hook ownership.
- Shipped without a source license.

No obvious credential-stealing routine, dynamic code evaluation, or downloaded
executable was present in the native files reviewed. That does not make the
system fully local: the remotely served page was the effective trust boundary
and could change independently of the bundle.

## What could not be verified

The native bundle contained no:

- publisher balance lookup;
- impression or payout receipt;
- revenue-share percentage;
- CPM or price table;
- withdrawal flow;
- local ledger tying a view to a publisher account;
- evidence showing who receives the advertising revenue.

The public [iNeeds homepage](https://ineeds.club/) describes a general digital
content distribution and monetization platform. That public description does
not independently verify a specific agent-ad earnings rate or token-cost
payback claim.

## Advertising-page boundary

The referenced page loaded third-party advertising code and reported events to
remote services. Even if the native hook does not send a prompt, a remote page
can still receive normal web metadata such as IP address, user agent, cookies,
storage, and browser fingerprint signals. Deliberate proxy bypass can also
expose a network path the user did not intend to use.

The original local "minimum visible" delay measured wall-clock time. It did not
prove foreground focus, viewport intersection, human attention, accepted
traffic, or a paid impression.

## Contract review

The reviewed page used Tencent advertising inventory. The 2025-05-14
[Tencent Ads Youlianghui Developer Agreement](https://public.gdtimg.com/adnet-web/static/agreement/%E8%85%BE%E8%AE%AF%E5%B9%BF%E5%91%8A%E4%BC%98%E9%87%8F%E6%B1%87%E5%BC%80%E5%8F%91%E8%80%85%E5%8D%8F%E8%AE%AE-20250514.pdf)
has provisions relevant to this design:

- section 3.4.11(9) restricts automatically directing browser windows to other
  websites;
- section 6.1.1 treats self visits, encouraged visits, and programmatic visits
  as invalid traffic examples;
- section 6.1.3 restricts excessive or disruptive placements;
- section 6.1.4 restricts program or plugin traffic hijacking and ads placed on
  unregistered third-party media.

Whether a particular deployment is allowed depends on the provider's written
approval and the actual implementation. A fork should not assume approval or
payment.

## Clean-room decision

Agent Wait Sponsor keeps only the general lifecycle idea:

- start on a turn-scoped hook;
- share one viewer across concurrent turns;
- stop after the last turn;
- fail open so Codex work continues.

Everything else was rewritten from scratch. The public repository:

- uses a loopback-only viewer and local declarative cards;
- respects the user's normal network configuration;
- never opens an external landing page automatically;
- replaces raw identifiers with a local HMAC;
- measures focus, visibility, and viewport intersection;
- uses one broker instead of one sleeper process per turn;
- makes disablement robust;
- contains no iNeeds or Tencent provider adapter.

This removes the audited client-side black box. It does not create an ad buyer,
settlement system, or guaranteed revenue.
