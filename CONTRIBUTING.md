# Contributing

## Ground rules

- Keep the default disabled and the test suite offline.
- Do not submit vendor source copied from an unlicensed bundle.
- Do not commit signed installer links, tokens, publisher IDs, placement IDs,
  control files, private share URLs, prompts, transcripts, or real ad
  credentials.
- Do not add automatic clicks, landing-page navigation, self-traffic, proxy
  bypass, remote JavaScript, iframes, or executable downloads.
- Do not describe local counters as revenue or billable proof.

## Development

Node.js 22 or newer is required.

```bash
npm run check
npm test
```

Changes to hook commands must pass on Windows, macOS, and Linux. Changes to the
viewer must preserve plain-text rendering, loopback-only access, CSP, and
user-initiated HTTPS navigation.

Provider proposals must follow [`docs/PROVIDER_SPEC.md`](./docs/PROVIDER_SPEC.md)
and include the provider terms that explicitly authorize this inventory.

## Pull requests

Keep changes small and explain:

1. what changed;
2. why it is needed;
3. what data crosses each trust boundary;
4. how it was tested;
5. any contract or measurement assumptions.

Run `git diff --check` before submitting.
