# Benchmark run 2026-11-13T19-44-34

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| phone-dashboard | plain | 1 | 100 | 1/1 | 100% | – | ok, 0 small | – | $0.13 | 143k | 12 | 37s | +135 −9 |
| crm-secret | plain | 1 | 80 | 1/1 | 80% | – | – | – | $0.10 | 131k | 11 | 25s | +79 −4 |

## Failures

- crm-secret / plain #1: journey step "the key file is kept out of git and documented" failed — .env is not in .gitignore

## What each arm was launched with

- **plain** — model claude-sonnet-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers

