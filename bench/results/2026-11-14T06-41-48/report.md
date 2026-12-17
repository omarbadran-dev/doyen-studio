# Benchmark run 2026-11-14T06-41-48

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| salon-booking | plain | 1 | 100 | 1/1 | 100% | 0.0 | ok, 0 small | – | $0.46 | 658k | 20 | 126s | +788 −12 |
| salon-calendar | plain | 1 | 100 | 1/1 | 100% | – | – | – | $0.07 | 104k | 7 | 13s | +3 −3 |

## What each arm was launched with

- **plain** — model claude-sonnet-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
