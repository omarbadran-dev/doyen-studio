# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately through GitHub instead:
[**Report a vulnerability**](https://github.com/omarbadran-dev/doyen-studio/security/advisories/new)
(the Security tab of this repository).

Please include:

- what is affected (the plugin, the `doyen` command, or Doyen Studio) and its version,
- the steps to reproduce it, and
- what an attacker could do with it.

We aim to reply within a few days, and to keep you updated while we work on a fix. We are glad
to credit you in the release notes unless you would rather stay anonymous.

## Supported versions

Doyen is in early development. Security fixes go into the latest release on npm
(`doyen-studio`) and the `main` branch.

## Where keys live

No API key, token or password ships inside Doyen or sits in this repository. Each person brings
their own, and Studio keeps it on their computer:

| Key                                                     | Where Studio keeps it                                                                                                                                                |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude API key, and keys for other AIs added by API key | The computer's password store, under names that start with `Doyen Studio:` (Credential Manager on Windows). The `ANTHROPIC_API_KEY` environment variable also works. |
| Cloudflare Workers AI token, for images                 | The password store, or `CLOUDFLARE_API_TOKEN`. The account id is not a secret and is kept in Studio's settings.                                                      |
| Zernio key, for social posts                            | `ZERNIO_API_KEY` when set, or the password store.                                                                                                                    |
| Sign-ins to Claude Code, Codex, Copilot and the like    | Each tool's own sign-in, in that tool's own files. Studio does not read or copy them.                                                                                |

Studio's settings and project files hold only which key is in use ("saved" or "environment"),
never the key itself. The build takes no keys, so none can be baked into the app. CI scans this
repository's whole history for anything shaped like a key on every pull request, and the
`.githooks/pre-commit` hook can do the same before each commit (see CONTRIBUTING.md).

On macOS and Linux, Studio cannot save keys to the password store yet, so set the environment
variable before starting it (#178).

## What is in scope

- The guard and stop gate that the plugin adds to Claude Code and Codex, for example a way to make
  a consequential action run without the person's approval.
- The `doyen` command, including anything that runs code the project did not install.
- Doyen Studio, including how it stores keys and how team sync handles invites and files.

Doyen's hooks are tripwires, not a sandbox: an agent started without the plugin, or a command written
in a way the guard does not recognise, is a known limit described in the README rather than a
vulnerability. If you find a common case the guard misses, we still want to hear about it.
