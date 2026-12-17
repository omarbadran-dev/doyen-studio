---
name: secure-build
description: Build features so they are safe by construction. Use when the work touches secrets or API keys, env files, sign-in or roles, payments, webhooks, file uploads, user input reaching a database or a shell, an AI or third-party API, or a local service that can run commands.
---

# Secure while building

Security added after the feature is a second feature. Decide these while writing the first line.

## Secrets never reach a browser

- Anything named `VITE_*`, `NEXT_PUBLIC_*`, `PUBLIC_*` or `REACT_APP_*`, and anything used in
  client code, is public. A key for an AI, payment or other paid service goes behind a server
  route or serverless function that the browser calls instead.
- That route is not an open relay: it checks who is calling, limits what can be asked and how
  often, and never returns the key or the provider's raw error.
- `.env`, `.env.local`, `.env.*.local` stay out of git; only `.env.example` with placeholder
  values is committed. Check `.gitignore` before the first `git add`.
- Never print, log or paste a secret's value. Refer to it by name.
- `doyen-check` reads the built files for keys and for secret-looking public variables. Run it;
  fix what it finds before anything else.

## Every boundary checks its input

- Validate on the server what comes from a form, a URL, a header, an upload, a webhook or
  another service: type, length, range, allowed values. The browser's validation is for the
  user's convenience, not for safety.
- Queries go through the ORM or parameters. Never build SQL, a shell command or a file path by
  joining strings with input. For commands, pass an argument list, not a shell string.
- Output shown in a page is escaped by the framework; do not switch that off for user content.
- Uploads: check type and size on the server, store outside the web root or in object storage,
  never run or serve them as code, and do not trust the file name.

## Who may do what

- Every route decides on the server who is allowed, for this exact record, not only "is signed
  in". Hiding a button is not access control.
- A user-supplied id is a request, not a permission: check that the record belongs to them.
- Webhooks: verify the provider's signature (for example Paymob's HMAC) before acting, and make
  repeated deliveries harmless.
- Sessions and tokens: the framework's own, in httpOnly cookies where it applies; nothing
  secret in localStorage or in a client cache.

## Local tools and services

A service on the developer's machine that can run commands or holds keys checks the `Origin`
of every changing request and WebSocket upgrade. CORS alone does not stop another site's page
from calling it, and neither does listening on 127.0.0.1.

## Dependencies

A new package is the user's decision. `doyen deps plan <name>` shows its licence, install
scripts, size and overlap first; pin what is added in the lockfile.

## Before calling it done

Run what the project has: `doyen-check`, the tests for the denied and bad-input cases
(`build-tested` skill), and, when the user asks for a security review, `gitleaks detect`,
`osv-scanner scan -r .` and `npm audit`. Report findings with their class (OWASP Top 10 or CWE),
what an attacker could do, and the fix. What was not checked is "not checked".
