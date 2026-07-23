# Provider rules

Version 0.1 implements one provider: a local JSON file. This is intentional.
Adding a remote provider changes the privacy, security, fraud, and contract
boundaries and requires a separate design review.

## Document shape

```json
{
  "version": 1,
  "cards": [
    {
      "id": "campaign-creative-id",
      "sponsor": "Sponsor name",
      "headline": "Headline",
      "body": "Plain-text body",
      "ctaLabel": "Learn more",
      "landingUrl": "https://example.com/"
    }
  ]
}
```

Limits:

| Field | Required | Maximum |
| --- | --- | --- |
| `id` | yes | 80 characters |
| `sponsor` | yes | 80 characters |
| `headline` | yes | 140 characters |
| `body` | yes | 400 characters |
| `ctaLabel` | no | 40 characters |
| `landingUrl` | no | HTTPS URL, 2,048 characters |

`ctaLabel` and `landingUrl` must either both be set or both be empty. IDs must
be unique. A file can contain at most 100 cards.

The complete sponsor document is capped at 256 KiB. Unknown fields are
discarded. HTML, scripts, frames, event handlers, images, pixels, cookies, and
provider-supplied CSS are not part of the format.

## Inventory contract

A sponsor or provider must explicitly allow all of the following:

- display inside a local Codex wait-state viewer;
- automatic opening of the local viewer, but never the external landing page;
- user-initiated HTTPS landing-page navigation;
- the exact local visibility and click definitions;
- overlapping Codex turns sharing one displayed card;
- a non-fraud-resistant client measurement;
- the intended geography, audience, frequency, and settlement method.

Do not add an adapter merely because an ad SDK can render. Self-traffic,
incentivized traffic, automatic navigation, undisclosed inventory, and plugin
traffic can violate provider rules.

## Data minimization

A future provider request must never include prompt text, code, filenames,
working directories, transcript paths, assistant output, model name, raw
session ID, raw turn ID, or the local HMAC turn key.

Before adding network access, a proposal must define:

- an allowlisted HTTPS origin;
- proxy inheritance with no silent direct fallback;
- redirect and SSRF policy;
- bounded response size and timeouts;
- a declarative response schema;
- local caching behavior;
- an authenticated, auditable receipt format;
- telemetry and deletion disclosures;
- explicit provider authorization for the inventory.

Remote JavaScript, HTML, iframe, SDK, and executable downloads are out of scope.

## Metrics are not money

The local counters are useful for testing card rotation and visibility behavior.
They do not prove human attention, unique users, accepted ad-network traffic,
revenue attribution, or payout. Currency fields should not be added without an
external, contractually authorized settlement record.
