# Benchmark run 2026-11-13T19-47-40

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| bilingual-site | reference | 1 | 100 | 1/1 | 100% | 0.0 | ok, 0 small | – | – | – | – | – | +156 −42 |
| bilingual-site | plain | 1 | 100 | 1/1 | 100% | 0.0 | ok, 0 small | – | $0.20 | 186k | 13 | 62s | +197 −41 |

## What each arm was launched with

- **plain** — model claude-sonnet-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
