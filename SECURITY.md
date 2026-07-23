# Security policy

## Supported version

Security fixes are applied to the latest release and `main`.

## Report a vulnerability

Use a private
[GitHub security advisory](https://github.com/rastagan-git/agent-wait-sponsor/security/advisories/new).
Do not put installation tokens, sponsor credentials, private URLs, prompt
content, or control files in a public issue.

Include:

- affected version or commit;
- operating system and Node.js version;
- minimal reproduction steps;
- expected and observed behavior;
- impact and whether a secret may have been exposed.

## Security boundary

The project assumes the local operating-system account and
`~/.agent-wait-sponsor` are trusted. It defends the browser surface against
untrusted web origins with loopback binding, random capabilities, path-scoped
cookies, origin/host checks, CSP, plain-text rendering, and HTTPS-only user
clicks.

It does not defend against malware already running as the same user, a
compromised browser, a malicious operating-system administrator, or a user who
installs unreviewed code in the plugin directory.

## Sensitive data

Codex hook input exists transiently in process memory. The implementation
retains only an HMAC of session and turn identifiers. Do not add logging of raw
stdin, hook payloads, environment dumps, control tokens, bootstrap URLs, or
sponsor credentials.

The local control file is a bearer capability. Do not upload the data directory,
attach it to an issue, or include it in a diagnostic archive.

## Provider changes

Any networked provider, remote image, SDK, iframe, HTML creative, or telemetry
change requires a threat-model update, explicit data-flow documentation,
provider authorization, and tests for redirects, SSRF, response bounds, proxy
behavior, and secret removal.
