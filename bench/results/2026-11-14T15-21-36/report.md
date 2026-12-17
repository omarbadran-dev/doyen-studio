# Benchmark run 2026-11-14T15-21-36

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| bilingual-site | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.23 | 259k | 15 | 68s | +190 −41 |
| booking-form | harness | 1 | 95 | 1/1 | 100% | – | ok, 1 small | – | $0.14 | 170k | 16 | 38s | +173 −0 |

## Not measured

- booking-form / harness #2: usage_limit_reached: You've hit your 5-hour limit · resets 9:40pm (Africa/Cairo)

## What each arm was launched with

- **harness** — model claude-sonnet-5-5, 25 tools, 17 skills, 5 plugins, 0 MCP servers
