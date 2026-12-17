# ADR-0002 — Build the harness first as a Claude Code plugin

Status: accepted (Omar, 2026-11-13), on the condition that the complete harness is built — the
plugin first, then the global CLI and the Codex adapter

## Context

The master spec's agreed direction is one globally installed CLI that works with Claude Code and
Codex (D-01, D-16), coordinated by a small deterministic policy engine (§2). ADR-0001 put a
benchmark in front of any harness work and set the ship rule: the `harness` arm must beat `plain`
on mean quality without costing more than the gain is worth, over at least three repeats.

The benchmark now exists and has run once per task. `plain` already scores 78–100. What it loses
is narrow: a page that scrolls sideways on a phone, small tap targets, a contrast violation, a
key file left out of `.gitignore`. In every transcript the agent stopped at "it compiles" and
never looked at the page. No run loaded a skill, although every arm had them. A large personal
setup (the `user` arm) cost 2.2–3.0× and improved one task.

Two facts shape the choice of form:

- The benchmark's `harness` arm is already defined as `plain` plus `--plugin-dir <repo>/plugin`.
- Inside Claude Code, the only place a harness can observe or stop a tool call, and the only
  place it can run something when the agent tries to finish, is a hook. A `SKILL.md` or a prompt
  is advice (spec §7.1).

A local CLI pilot (SWEH 0.1.0) exists outside this repository; its Claude Code adapter was never
written.

## Options

1. **Global CLI first, adapters later** — what the spec describes. Portable across agents.
   But a CLI outside the agent cannot intercept tool calls, so "ask" and "verify" stay advisory
   until an adapter exists, and the benchmark cannot measure a CLI without one.
2. **Claude Code plugin first** — hooks for the deterministic parts, a standalone check program,
   a few short skills. Claude Code only.
3. **Instructions only** — a CLAUDE.md or system-prompt addition. Cheapest. Cannot verify or
   enforce anything.
4. **MCP server** — checks exposed as tools. Portable to other MCP clients, but tool schemas ride
   in every prompt and it adds a long-lived local service.
5. **Curated library of existing skills and plugins** — what the `user` arm approximates.

## Decision

Option 2. The first version of the harness is a Claude Code plugin in `plugin/`, as designed in
[`docs/design/plugin-v1.md`](../design/plugin-v1.md):

- a card of about 200 tokens injected once per session;
- a deterministic check program (`doyen-check`) with no Claude dependency and no runtime npm
  dependencies;
- command hooks: a guard that asks before consequential actions, a gate that checks the work when
  the agent tries to stop and blocks at most once by default (how strict is a user setting), a
  decision log;
- at most three short skills, added only if the benchmark shows they pay.

Option 3 is not discarded: it is the first measured stage (card only). If plain text closes the
gap, only the text ships.

This does not replace D-01 or D-16. The plugin is the Claude Code adapter the spec needs anyway,
built first because it is the only form the benchmark can measure today. The check program and
the consequential-action rules are written so that the CLI and the Codex adapter can reuse them
unchanged. Those two are still to be built: Omar's acceptance is for the whole harness in this
order, not for the plugin instead of the rest.

## Trade-offs

- **Claude Code only.** Codex gets nothing from v1. Accepted: the spec is "Claude Code first",
  and nothing portable is being thrown away.
- **Tied to Claude Code's plugin and hook behaviour.** Several assumptions about hooks in
  headless mode are unverified (design note §11). If hooks do not fire there, this decision is
  reopened.
- **Enforcement is partial.** Hooks see only tool calls routed through Claude Code, and a shell
  command can be written in ways the guard does not recognise. The plugin is a set of tripwires,
  not a sandbox, and its documentation must say so.
- **The plugin runs code on its own.** A gate that builds the project is a new way for an
  untrusted repository to execute scripts. Mitigated by build consent stored outside the
  repository (design note §4.5, threat T6).
- **Overlap with the benchmark's checks.** The plugin checks the same standards the benchmark
  grades (WCAG AA, 360 px, 44 px), because both come from the spec. Two held-out tasks, written
  after the plugin is frozen, guard against teaching to the test.
- **No interactive polish.** Decision previews with real references, the TUI and the design
  intelligence in the spec are all deferred.

## Verification

- The assumptions in design note §11 (V1–V9) are checked with a throwaway plugin before any real
  plugin code is written. As of 2026-11-13 only part of V1 is confirmed (the plugin loads and its
  SessionStart hook runs in headless mode); the usage limit stopped the rest.
- The plugin's guard and gate have negative tests: bypass strings for the self-allow, injection
  strings through page content, malformed hook input.
- Stages are measured separately (card only → card + check + hooks → + skills) against a `plain`
  baseline of at least three repeats, with thresholds fixed before the first `harness` run:
  ship at mean quality ≥ plain + 4 for sweep cost ≤ 1.5× and one-line-fix cost ≤ 1.25×; do not
  ship below +2 or above 2× (design note §9.2). Omar agreed to these numbers on 2026-11-13, and raised the sweep
  ceiling to 1.6× on 2026-12-15 (see design note §6).
- This ADR is revisited when the stage results exist, and again when the CLI work starts.
