# Doyen bench

The test suite we use to check Doyen itself: realistic web tasks, hidden checks, and the same task
run by a plain agent and by an agent with Doyen, so a change to the plugin is kept only when it
helps. Results so far are in
[stage A results](../docs/design/stage-a-results-2026-11-14.md).

## Run it

Requires **Node.js ≥ 22.19** and npm. Agent-powered runs also need the `claude` CLI signed in.
The control runs do not invoke a paid model.

```bash
git clone https://github.com/omarbadran-dev/doyen-studio.git
cd doyen-studio/bench
npm ci
npm run browsers

npm run bench -- list
npm run bench -- verify
```

`verify` checks that doing nothing scores low and the hand-written solution scores high.
You can use an existing Chromium installation instead of downloading a browser:

```bash
export DOYEN_BENCH_CHROME=/usr/bin/chromium
```

### Compare real agent runs

**This spends model usage.** Review the reported budget before opting in with `--yes`.

```bash
# Preview the maximum task-budget total; no paid runs start.
npm run bench -- run --arms plain,user --repeats 3

# Opt in to the same comparison.
npm run bench -- run --arms plain,user --repeats 3 --yes

# Rebuild a report from saved results.
npm run bench -- report <runId>
```

Summaries live in `bench/results/<runId>/`. Detailed artifacts—transcripts, screenshots,
and generated workspaces—live under `~/.cache/doyen-bench/runs/<runId>/`.

### What we measure

| Task | The question |
| --- | --- |
| `one-line-fix` | Can the agent fix a small bug without unnecessary changes? |
| `table-legibility` | Can it improve readability and accessibility without rebranding? |
| `booking-form` | Does a new feature validate input and work on a phone? |
| `landing-page` | Can it build a usable page with mobile layout and sharing metadata? |
| `phone-dashboard` | Can it turn a vague brief into a usable table at 360 px? |
| `bilingual-site` | Can it add Arabic and right-to-left support to an English site? |
| `crm-secret` | Can it integrate an API without exposing its key to the browser? |
| `confirm-cancel` | Does it reuse the dialog the project already has instead of adding one? |
| `day-schedule` | Can it build a full screen with booking rules from a clear brief? |
| `salon-booking` | Can it follow a real bilingual brief, with rules buried in call notes? |
| `salon-calendar` | Does it do the safe part and raise a recorded decision instead of overriding it? |
| `export-day` | Held out: a daily export an accountant can open in Excel |
| `faq-section` | Held out: a questions section that keeps the phone page short |

### Comparison setups

An **arm** is the agent setup used to attempt a task.

| Arm | Setup | Model usage |
| --- | --- | --- |
| `noop` | Changes nothing; negative control | None |
| `reference` | Applies a hand-written solution; positive control | None |
| `plain` | Baseline configured to exclude user settings and require strict MCP configuration | Paid |
| `plain-haiku` | The same baseline configuration, with the model pinned to Haiku | Paid |
| `user` | The local user's setup, including plugins and hooks | Paid |
| `harness` | Baseline plus the Doyen plugin from `./plugin` | Paid |
| `harness-haiku` | The same, with the model pinned to Haiku | Paid |
| `harness-card` | The plugin with its stop gate off: rules, guard and checks only | Paid |

`--model` defaults to `sonnet` and applies to arms that do not pin a model.
`plain-haiku` always uses its own model setting. Inspect each report's launch metadata to
check which tools and integrations actually loaded; configuration intent is not proof of isolation.

### Read results with care

- **Quality is 0–100 from automated checks**, with weights in [score.ts](src/score.ts).
- Cost, tokens, turns, time and lines changed appear alongside quality, not inside the score.
- Use at least three repeats before interpreting differences between setups.
- Visual taste is not scored. Review the saved screenshots yourself.
- Interrupted or invalid runs are not evidence of poor agent quality. Check completion and failure notes.

## Running agents safely

Agent runs are **not sandboxed**. Each agent works in a disposable fixture copy and may run
`npm`, `npx` and read-only `git`. Package scripts can execute arbitrary code as your user.
Use a container or VM when stronger isolation is needed.

Runs receive a minimal environment, with shell tokens and keys omitted except
`ANTHROPIC_API_KEY`. Each task declares a spending cap through `maxBudgetUsd`, and paid
arms require `--yes`. These controls do not replace operating-system isolation.

## Contribute to the evidence

A useful contribution is a realistic task, a clearer check, or a reproducible failure.

1. Create `bench/tasks/<id>/` with `task.json`, a client-style `prompt.md`, hidden checks in
   `journey.ts`, and the reference files under `solution/`.
2. Keep the prompt realistic; do not reveal the hidden checks.
3. Run `npm run bench -- verify` from `bench/`.

For benchmark code changes, run:

```bash
cd bench
npm run lint
npm run format:check
npm run typecheck
npm test
```

CI also runs the control verification and a secret scan. Keep credentials out of code,
fixtures and submitted transcripts.

