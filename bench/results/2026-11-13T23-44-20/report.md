# Benchmark run 2026-11-13T23-44-20

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| landing-page | user | 1 | 68 | 1/1 | 88% | 7.0 | ok, 1 small | 99 | $0.55 | 1150k | 24 | 118s | +869 −4 |
| one-line-fix | user | 1 | 100 | 1/1 | 100% | – | – | – | $0.21 | 304k | 6 | 12s | +3 −1 |
| phone-dashboard | user | 1 | 100 | 1/1 | 100% | – | ok, 0 small | – | $0.35 | 647k | 16 | 50s | +153 −9 |
| table-legibility | user | 1 | 95 | 1/1 | 100% | 1.0 | ok, 0 small | – | $0.37 | 664k | 17 | 53s | +180 −40 |

## Failures

- landing-page / user #1: journey step ""Book appointment" in the hero brings the form into view" failed — locator.click: Timeout 5000ms exceeded.

## What each arm was launched with

- **user** — model claude-sonnet-5-5, 201 tools, 219 skills, 50 plugins, 18 MCP servers
