# Security Policy

## Supported Versions

Only the latest `main` branch deployment running at `https://enomai.com` receives security updates.

| Version / Branch | Supported |
| :--- | :--- |
| `main` (latest) | Yes |
| Older commits | No |

## Reporting a Vulnerability

We take security reports seriously. If you discover a security vulnerability in Enomai AIO:

1. **Do not** open a public GitHub issue with exploit details.
2. Report it privately via **GitHub Private Vulnerability Reporting** (`Security` tab -> `Advisories` -> `Report a vulnerability`) or email **security@enomai.com**.
3. Please include steps to reproduce, affected endpoints or files, and potential impact.

### Response Timeline

- **Acknowledgment**: within 48 hours
- **Triage & severity assessment**: within 5 business days
- **Remediation & coordinated disclosure**: prioritized immediately for critical/high findings

## Security Architecture Highlights

- **Fail-Closed Secrets**: Production startup requires `JWT_SECRET` and all third-party credentials via GCP Secret Manager / environment variables; no fallback secrets exist in source code.
- **SSRF & DNS-Rebinding Protection**: Outbound crawls, link checks, image proxying, and headless Chromium renders enforce public-IP validation, DNS-pinned socket lookups, and per-hop redirect validation.
- **XSS & Browser Hardening**: Strict `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, and SVG rejection with sandboxed headers on `/api/proxy-image`.
- **Authentication & MFA**: `HS256` algorithm-pinned JWTs with `token_version` revocation, single-use replay-protected RFC 6238 TOTP verification, client-side QR generation (zero third-party TOTP secret leakage), token-verified invitations, and per-IP/per-user rate limiting.
