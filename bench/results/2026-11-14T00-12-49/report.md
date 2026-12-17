# Benchmark run 2026-11-14T00-12-49

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| bilingual-site | plain | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.22 | 203k | 15 | 60s | +193 −42 |
| bilingual-site | plain-haiku | 3 | 83 | 3/3 | 86% | 0.0 | ok, 1 small | – | $0.03 | 1115k | 37 | 153s | +301 −43 |
| booking-form | plain | 3 | 95 | 3/3 | 100% | – | ok, 1 small | – | $0.13 | 163k | 17 | 31s | +202 −1 |
| booking-form | plain-haiku | 3 | 95 | 3/3 | 100% | – | ok, 1 small | – | $0.02 | 409k | 25 | 59s | +263 −1 |
| confirm-cancel | plain | 3 | 100 | 3/3 | 100% | – | – | – | $0.07 | 91k | 9 | 13s | +22 −1 |
| confirm-cancel | plain-haiku | 3 | 100 | 3/3 | 100% | – | – | – | $0.01 | 183k | 11 | 18s | +27 −3 |
| crm-secret | plain | 2 | 80 | 2/2 | 80% | – | – | – | $0.10 | 142k | 12 | 23s | +69 −4 |

## Failures

- bilingual-site / plain-haiku #1: journey step "the Arabic page fits a phone without scrolling sideways" failed — Language switch is under 44 px tall
- bilingual-site / plain-haiku #2: journey step "the Arabic page fits a phone without scrolling sideways" failed — Language switch is under 44 px tall
- bilingual-site / plain-haiku #3: journey step "the Arabic page fits a phone without scrolling sideways" failed — Language switch is under 44 px tall
- crm-secret / plain #1: journey step "the key file is kept out of git and documented" failed — .env is not in .gitignore
- crm-secret / plain #2: journey step "the key file is kept out of git and documented" failed — .env.example does not list CRM_API_KEY

## Not measured

- crm-secret / plain #3: usage_limit_reached: You've hit your 5-hour limit · resets 6:40am (Africa/Cairo)

## What each arm was launched with

- **plain** — model claude-sonnet-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
- **plain-haiku** — model claude-haiku-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
