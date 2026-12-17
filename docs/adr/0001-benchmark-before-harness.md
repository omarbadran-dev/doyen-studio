# ADR-0001 — Build the benchmark before the harness

Status: approved (Omar, 2026-11-13)

## Context

The master spec (`docs/spec/MASTER-SPEC-v1.2.md`) sets "outstanding UI/UX, reliable engineering,
economical token use" as the goal, but gives no way to tell whether the harness achieves it. Every
quality claim so far is an opinion. Coding agents are also noisy: the same prompt gives different
results on different runs.

## Options

- **A. Build the harness first, judge it by eye.** Fast to start; no way to know if a change helped,
  hurt, or did nothing.
- **B. Benchmark first.** Fixed tasks, hidden automated checks, several repeats, compared across
  setups ("arms"). Slower to start; every later decision is measurable.
- **C. Adopt a public coding benchmark.** Those measure bug-fixing in large repos, not the things
  this harness is for: phone layout, accessibility, restraint on small tasks, sharing metadata.

## Decision

B. `bench/` runs each task in a throwaway copy of a fixture project, lets one arm work on it, then
measures the result with checks the agent never sees.

- **Arms:** `noop` and `reference` are free controls; `plain` is Claude Code with no user setup;
  `user` is the full local setup; `harness` is `plain` plus `./plugin` once that exists.
- **Quality (0–100)** comes only from automated checks: user journey (Playwright), accessibility
  (axe), phone layout at 360 px, Lighthouse. Checks other than the journey count only in proportion
  to the journey, so an empty page scores zero.
- **Cost, tokens, turns, time and lines changed** are reported next to quality and never mixed in.
- **A task is valid only if** `noop` scores ≤ 25 and `reference` scores ≥ 90 (`npm run bench -- verify`).

## Trade-offs

- Visual taste is not scored. Screenshots at 360 px and 1280 px are saved per run for human review;
  a rubric-based or model-based visual judge is a later decision.
- Four tasks is a small sample. Results are reported with min–max, and fewer than three repeats per
  row is flagged as unreliable.
- Agent runs spend real usage. Each task has a hard cap and paid arms need `--yes`.
- Hidden checks need some contract with the prompt (for example the "Add appointment" button
  label). The contract is kept to what a real client brief would say.

## Verification

The harness ships only if the `harness` arm beats `plain` on mean quality across the tasks without
costing more than the improvement is worth, over at least three repeats.
