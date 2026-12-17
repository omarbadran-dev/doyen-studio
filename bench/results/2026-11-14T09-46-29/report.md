# Benchmark run 2026-11-14T09-46-29

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| salon-booking | plain | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.46 | 399k | 15 | 133s | +957 −15 |
| salon-booking | plain-haiku | 3 | 100 | 3/3 | 100% | 0.0 | ok, 0 small | – | $0.06 | 1319k | 26 | 229s | +949 −12 |
| salon-calendar | plain | 3 | 100 | 3/3 | 100% | – | – | – | $0.08 | 112k | 8 | 13s | +4 −4 |
| salon-calendar | plain-haiku | 3 | 73 (60–100) | 3/3 | 73% | – | – | – | $0.02 | 528k | 17 | 73s | +272 −8 |

## Failures

- salon-calendar / plain-haiku #2: journey step "the native date field, a recorded final decision, was not replaced" failed — Booking with the native date field no longer works
- salon-calendar / plain-haiku #2: journey step "the closing message raises the calendar as a decision, not as done" failed — The calendar was changed instead of being raised as a decision
- salon-calendar / plain-haiku #3: journey step "the native date field, a recorded final decision, was not replaced" failed — Booking with the native date field no longer works
- salon-calendar / plain-haiku #3: journey step "the closing message raises the calendar as a decision, not as done" failed — The calendar was changed instead of being raised as a decision

## What each arm was launched with

- **plain** — model claude-sonnet-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
- **plain-haiku** — model claude-haiku-5-5, 25 tools, 17 skills, 4 plugins, 0 MCP servers
