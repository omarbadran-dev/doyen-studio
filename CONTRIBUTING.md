# Contributing to Doyen

Thank you for helping. Doyen is young and every report, idea and fix makes it better.

## Ways to help

- **Report a bug.** Open an issue with what you ran, what you expected and what happened. Include
  your OS, Node version, and whether you use Claude Code or Codex. `doyen doctor` prints most of it.
- **Suggest an idea.** Open an issue first and describe the problem it solves, so we can agree on
  the approach before anyone writes code.
- **Send a pull request.** Small, focused pull requests are easiest to review and merge.

To report a security problem, please follow [SECURITY.md](SECURITY.md) instead of opening a public
issue.

## Before you open a pull request

1. Fork the repository and create a branch from `main`.
2. Keep the change to one subject. If you touch the plugin and Studio, open two pull requests.
3. Run the checks for the part you changed:

   **Plugin and bench** (Node.js 22.19 or later)

   ```bash
   cd bench
   npm ci
   npm ci --ignore-scripts --prefix ../plugin
   npm run lint
   npm run typecheck
   npm run format:check
   npm test
   ```

   **Doyen Studio** (see [studio/app/README.md](studio/app/README.md) for setup)

   ```bash
   cd studio/app
   go test ./...
   cd frontend && npm test
   ```

4. Describe what changes for a person using Doyen, and how you checked it.

CI runs the same checks and a secret scan on every pull request. To catch a key before it is even
committed, turn on the repository's hook once in your clone. It uses
[gitleaks](https://github.com/gitleaks/gitleaks) when you have it installed:

```bash
git config core.hooksPath .githooks
```

## Ground rules

- **No secrets.** Never commit API keys, tokens, passwords or real `.env` files, including in test
  fixtures and agent transcripts. Use values that are plainly fake, such as `not-a-real-key`.
- **No new dependencies without a reason.** Say why the package is needed, its licence, and whether
  it runs install scripts.
- **Arabic and English.** Text a person sees in Studio needs both languages, and Arabic must read
  correctly right to left.
- **Be kind.** People of every background are welcome here. Disagree with ideas, never with people.

## Licence

By contributing, you agree that your contribution is licensed under the
[Apache License 2.0](LICENSE), the same licence as the rest of the project.
