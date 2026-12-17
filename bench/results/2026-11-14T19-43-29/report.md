# Benchmark run 2026-11-14T19-43-29

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| bilingual-site | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.23 | 329k | 14 | 70s | +205 −42 |
| booking-form | harness | 3 | 95 | 3/3 | 100% | – | ok, 1 small | – | $0.14 | 229k | 18 | 35s | +161 −0 |
| confirm-cancel | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.11 | 169k | 12 | 26s | +20 −1 |
| crm-secret | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.13 | 210k | 15 | 41s | +61 −4 |
| day-schedule | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.21 | 202k | 9 | 61s | +321 −2 |
| landing-page | harness | 3 | 87 (87–88) | 3/3 | 88% | 0.0 | ok, 0 small | 99 | $0.19 | 203k | 13 | 63s | +308 −3 |
| one-line-fix | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.05 | 75k | 5 | 8s | +3 −1 |
| phone-dashboard | harness | 3 | 100 | 3/3 | 100% | – | ok, 0 small | – | $0.14 | 209k | 11 | 42s | +122 −3 |
| salon-booking | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.46 | 720k | 21 | 149s | +819 −12 |
| salon-calendar | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.08 | 137k | 9 | 20s | +3 −3 |
| table-legibility | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.21 | 398k | 23 | 69s | +137 −34 |

## Failures

- landing-page / harness #1: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.
- landing-page / harness #2: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.
- landing-page / harness #3: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.

## What each arm was launched with

- **harness** — model claude-sonnet-5-5, 25 tools, 17 skills, 5 plugins, 0 MCP servers
