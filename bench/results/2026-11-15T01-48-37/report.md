# Benchmark run 2026-11-15T01-48-37

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| export-day | plain | 3 | 88 | 3/3 | 88% | – | – | – | $0.08 | 99k | 11 | 16s | +37 −0 |
| export-day | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.13 | 223k | 16 | 33s | +61 −2 |
| faq-section | plain | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.09 | 111k | 9 | 14s | +75 −0 |
| faq-section | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.15 | 262k | 15 | 39s | +90 −0 |

## Failures

- export-day / plain #1: journey step "the download control is thumb-sized on a phone" failed — The control is 250×21 px
- export-day / plain #2: journey step "the download control is thumb-sized on a phone" failed — The control is 157×21 px
- export-day / plain #3: journey step "the download control is thumb-sized on a phone" failed — The control is 140×21 px

## What each arm was launched with

- **plain** — model claude-sonnet-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
- **harness** — model claude-sonnet-5-5, 25 tools, 20 skills, 5 plugins, 0 MCP servers
