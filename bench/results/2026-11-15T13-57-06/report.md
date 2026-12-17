# Benchmark run 2026-11-15T13-57-06

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| landing-page | harness | 3 | 92 (88–100) | 3/3 | 92% | 0.0 | ok, 0 small | 100 | $0.22 | 276k | 19 | 86s | +311 −4 |
| one-line-fix | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.05 | 77k | 5 | 8s | +3 −1 |
| phone-dashboard | harness | 3 | 100 | 3/3 | 100% | – | ok, 0 small | – | $0.16 | 250k | 14 | 44s | +112 −3 |
| salon-booking | harness | 3 | 98 (95–100) | 3/3 | 98% | 0.0 | ok, 0 small | – | $0.50 | 851k | 28 | 175s | +866 −16 |
| salon-calendar | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.10 | 162k | 10 | 24s | +3 −3 |
| table-legibility | harness | 3 | 94 (82–100) | 3/3 | 100% | 0.0 | overflows | – | $0.22 | 455k | 25 | 66s | +112 −32 |

## Failures

- landing-page / harness #1: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.
- landing-page / harness #2: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.
- salon-booking / harness #1: journey step "services without a confirmed price can be booked, shown as "Price on request"" failed — Shows a zero or NaN amount

## What each arm was launched with

- **harness** — model claude-sonnet-5-5, 25 tools, 21 skills, 5 plugins, 0 MCP servers
