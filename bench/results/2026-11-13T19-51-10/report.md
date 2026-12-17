# Benchmark run 2026-11-13T19-51-10

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| bilingual-site | user | 1 | 100 | 1/1 | 100% | 0.0 | ok, 0 small | – | $0.42 | 798k | 20 | 74s | +199 −41 |
| booking-form | user | 1 | 95 | 1/1 | 100% | – | ok, 1 small | – | $0.32 | 328k | 11 | 48s | +216 −0 |
| crm-secret | user | 1 | 100 | 1/1 | 100% | – | – | – | $0.31 | 493k | 16 | 47s | +80 −5 |

## What each arm was launched with

- **user** — model claude-sonnet-5-5, 91 tools, 219 skills, 50 plugins, 18 MCP servers

