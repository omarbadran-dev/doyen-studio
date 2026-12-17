# Benchmark run 2026-11-13T19-23-25

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| table-legibility | plain | 1 | 78 | 1/1 | 100% | 1.0 | overflows | – | $0.14 | 140k | 12 | 37s | +105 −35 |
| booking-form | plain | 1 | 95 | 1/1 | 100% | – | ok, 1 small | – | $0.12 | 116k | 15 | 31s | +205 −1 |
| landing-page | plain | 1 | 96 | 1/1 | 100% | 1.0 | ok, 0 small | 99 | $0.22 | 258k | 19 | 71s | +568 −3 |

## What each arm was launched with

- **plain** — model claude-sonnet-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
