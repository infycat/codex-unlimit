# Security Policy

## Reporting a vulnerability

Please report security issues privately via GitHub Security Advisories
(repository **Security** tab → **Report a vulnerability**) instead of a public issue.

Never include access tokens, `auth.json` contents, or API keys in a report.

## Scope notes

- The gateway binds to `127.0.0.1` by default; do not expose it to the internet.
- Credentials are read locally and are never logged or served by the gateway.
