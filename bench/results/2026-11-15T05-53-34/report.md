# Benchmark run 2026-11-15T05-53-34

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| bilingual-site | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.26 | 379k | 19 | 261s | +195 −42 |
| booking-form | harness | 3 | 95 | 3/3 | 100% | – | ok, 1 small | – | $0.16 | 233k | 18 | 160s | +187 −1 |
| confirm-cancel | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.10 | 148k | 13 | 25s | +20 −1 |
| crm-secret | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.14 | 254k | 19 | 41s | +65 −4 |
| day-schedule | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.19 | 227k | 15 | 54s | +419 −2 |
| export-day | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.13 | 197k | 15 | 33s | +57 −1 |
| faq-section | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.16 | 320k | 18 | 47s | +86 −0 |
| landing-page | harness | 2 | 94 (88–100) | 2/2 | 94% | 0.0 | ok, 0 small | 100 | $0.24 | 358k | 21 | 88s | +322 −3 |

## Failures

- landing-page / harness #2: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.

## Not measured

- landing-page / harness #3: usage_limit_reached: You've hit your 5-hour limit · resets 12:50pm (Africa/Cairo)

## What each arm was launched with

- **harness** — model claude-sonnet-5-5, 25 tools, 20 skills, 5 plugins, 0 MCP servers
