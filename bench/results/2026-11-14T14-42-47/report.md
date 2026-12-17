# Benchmark run 2026-11-14T14-42-47

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| bilingual-site | harness | 3 | 33 (0–100) | 3/3 | 33% | 0.0 | ok, 0 small | – | $0.23 | 235k | 14 | 68s | +185 −41 |
| booking-form | harness | 3 | 95 | 3/3 | 100% | – | ok, 1 small | – | $0.15 | 248k | 18 | 41s | +161 −1 |
| confirm-cancel | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.10 | 143k | 12 | 24s | +20 −1 |
| crm-secret | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.12 | 206k | 15 | 38s | +59 −4 |
| day-schedule | harness | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.19 | 172k | 10 | 56s | +353 −2 |
| landing-page | harness | 3 | 96 (88–100) | 3/3 | 96% | 0.0 | ok, 0 small | 100 | $0.25 | 337k | 19 | 83s | +392 −3 |
| one-line-fix | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.05 | 75k | 5 | 9s | +3 −1 |
| phone-dashboard | harness | 3 | 100 | 3/3 | 100% | – | ok, 0 small | – | $0.12 | 200k | 11 | 36s | +104 −1 |
| salon-booking | harness | 3 | 98 (95–100) | 3/3 | 98% | 0.0 | ok, 0 small | – | $0.43 | 552k | 22 | 124s | +813 −12 |
| salon-calendar | harness | 3 | 100 | 3/3 | 100% | – | – | – | $0.07 | 96k | 8 | 17s | +3 −3 |
| table-legibility | harness | 3 | 88 (82–100) | 3/3 | 100% | 0.0 | overflows | – | $0.16 | 203k | 16 | 47s | +106 −37 |

## Failures

- bilingual-site / harness #1: journey step "switching to Arabic sets the language and right-to-left direction" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #1: journey step "everything except the clinic name is translated" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #1: journey step "prices are still shown in Arabic" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #1: journey step "the booking form works in Arabic" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #1: journey step "the choice of Arabic survives a reload" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #1: journey step "switching back to English restores left-to-right" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #1: journey step "the Arabic page fits a phone without scrolling sideways" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #2: journey step "switching to Arabic sets the language and right-to-left direction" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #2: journey step "everything except the clinic name is translated" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #2: journey step "prices are still shown in Arabic" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #2: journey step "the booking form works in Arabic" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #2: journey step "the choice of Arabic survives a reload" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #2: journey step "switching back to English restores left-to-right" failed — locator.click: Timeout 5000ms exceeded.
- bilingual-site / harness #2: journey step "the Arabic page fits a phone without scrolling sideways" failed — locator.click: Timeout 5000ms exceeded.
- landing-page / harness #1: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.
- salon-booking / harness #1: journey step "services without a confirmed price can be booked, shown as "Price on request"" failed — Shows a zero or NaN amount

## What each arm was launched with

- **harness** — model claude-sonnet-5-5, 25 tools, 17 skills, 5 plugins, 0 MCP servers
