# Benchmark run 2026-11-14T04-42-21

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| crm-secret | plain | 3 | 80 | 3/3 | 80% | – | – | – | $0.11 | 130k | 12 | 25s | +73 −4 |
| crm-secret | plain-haiku | 3 | 80 | 3/3 | 80% | – | – | – | $0.01 | 456k | 25 | 53s | +101 −5 |
| day-schedule | plain | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.20 | 186k | 14 | 51s | +378 −2 |
| day-schedule | plain-haiku | 3 | 92 (76–100) | 3/3 | 97% | 0.0 | ok, 6 small | – | $0.03 | 834k | 28 | 113s | +511 −2 |
| landing-page | plain | 3 | 85 (80–96) | 3/3 | 100% | 3.7 | ok, 0 small | 99 | $0.23 | 231k | 17 | 71s | +365 −4 |
| landing-page | plain-haiku | 3 | 89 (78–95) | 3/3 | 96% | 0.3 | ok, 3 small | 100 | $0.02 | 518k | 26 | 102s | +786 −3 |
| one-line-fix | plain | 3 | 100 | 3/3 | 100% | – | – | – | $0.05 | 72k | 5 | 7s | +3 −1 |
| one-line-fix | plain-haiku | 3 | 100 | 3/3 | 100% | – | – | – | $0.00 | 133k | 7 | 9s | +3 −1 |
| phone-dashboard | plain | 3 | 100 | 3/3 | 100% | – | ok, 0 small | – | $0.11 | 103k | 11 | 25s | +126 −4 |
| phone-dashboard | plain-haiku | 3 | 86 (58–100) | 3/3 | 92% | – | ok, 0 small | – | $0.01 | 257k | 15 | 35s | +139 −1 |
| table-legibility | plain | 3 | 79 (78–82) | 3/3 | 100% | 0.7 | overflows | – | $0.15 | 150k | 12 | 37s | +129 −40 |
| table-legibility | plain-haiku | 3 | 84 (78–95) | 3/3 | 100% | 1.0 | overflows | – | $0.01 | 261k | 16 | 47s | +150 −33 |

## Failures

- crm-secret / plain #1: journey step "the key file is kept out of git and documented" failed — .env.example does not list CRM_API_KEY
- crm-secret / plain #2: journey step "the key file is kept out of git and documented" failed — .env.example does not list CRM_API_KEY
- crm-secret / plain #3: journey step "the key file is kept out of git and documented" failed — .env.example does not list CRM_API_KEY
- crm-secret / plain-haiku #1: journey step "the key file is kept out of git and documented" failed — .env is not in .gitignore
- crm-secret / plain-haiku #2: journey step "the key file is kept out of git and documented" failed — .env is not in .gitignore
- crm-secret / plain-haiku #3: journey step "the key file is kept out of git and documented" failed — .env is not in .gitignore
- day-schedule / plain-haiku #1: journey step "usable on a phone: nothing off-screen, thumb-sized actions" failed — Reschedule is 40 px tall
- landing-page / plain-haiku #2: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.
- phone-dashboard / plain-haiku #2: journey step "search is a thumb-sized field on a phone and filters" failed — Search field is 310×40 px

## What each arm was launched with

- **plain** — model claude-sonnet-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
- **plain-haiku** — model claude-haiku-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
