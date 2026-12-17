# Benchmark run 2026-11-15T14-27-53

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| export-day | plain | 5 | 88 | 5/5 | 88% | – | – | – | $0.09 | 110k | 11 | 18s | +38 −0 |
| export-day | harness | 5 | 100 | 5/5 | 100% | – | – | – | $0.14 | 239k | 16 | 37s | +61 −1 |
| faq-section | plain | 4 | 100 | 4/4 | 100% | 0.0 | ok, 0 small | – | $0.10 | 125k | 10 | 17s | +79 −0 |

## Failures

- export-day / plain #1: journey step "the download control is thumb-sized on a phone" failed — The control is 146×21 px
- export-day / plain #2: journey step "the download control is thumb-sized on a phone" failed — The control is 167×21 px
- export-day / plain #3: journey step "the download control is thumb-sized on a phone" failed — The control is 140×21 px
- export-day / plain #4: journey step "the download control is thumb-sized on a phone" failed — The control is 140×21 px
- export-day / plain #5: journey step "the download control is thumb-sized on a phone" failed — The control is 146×21 px

## Not measured

- faq-section / plain #5: usage_limit_reached: You've hit your 5-hour limit · resets 8:30pm (Africa/Cairo)

## What each arm was launched with

- **plain** — model claude-sonnet-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
- **harness** — model claude-sonnet-5-5, 25 tools, 21 skills, 5 plugins, 0 MCP servers
