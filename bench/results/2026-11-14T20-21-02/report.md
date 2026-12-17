# Benchmark run 2026-11-14T20-21-02

Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.
With fewer than 3 repeats per row, differences between arms are not reliable.

| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |
|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| landing-page | harness | 3 | 92 (88–100) | 3/3 | 92% | 0.0 | ok, 0 small | 100 | $0.22 | 213k | 15 | 74s | +257 −3 |

## Failures

- landing-page / harness #2: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.
- landing-page / harness #3: journey step "link previews have a title, description and image" failed — locator.getAttribute: Timeout 1000ms exceeded.

## What each arm was launched with

- **harness** — model claude-sonnet-5-5, 25 tools, 17 skills, 5 plugins, 0 MCP servers
