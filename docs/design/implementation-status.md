# Implementation status against the master spec

Date: 2026-11-15. Maps `docs/spec/MASTER-SPEC-v1.2.md` to what exists in `plugin/` and `bench/`,
with the evidence for each claim. **Done** means built, tested and exercised; **partial** means
built with a stated gap; **not done** means nothing exists yet.

## Modules (spec §2.2)

| Module | Status | What exists | Evidence |
| --- | --- | --- | --- |
| `context-loader` | partial | Session card with a project line from fixed words; `doyen scan`; skills loaded on demand | `hooks/card.ts`, `cli/main.ts` scan; the scripted repository map (Floorplan idea) is not built |
| `task-router` | partial | Fast path vs full check in the stop gate (size of the change); consequential classes D, P, M, S, A; cumulative-impact detector for shared files (§3.2) | `hooks/stop-gate.ts`, `hooks/classify.ts`, `sharedFiles()` in `check/project.ts` |
| `discovery-engine` | partial | `doyen catalog` (39 candidates), `doyen refs` (real reference capture), `doyen:discover` skill | No candidate search beyond the catalogue; no repository health scoring |
| `candidate-evaluator` | partial | `doyen deps plan`: licence, install scripts, peers, size, overlap | Registry facts only; maintenance and advisories are not scored (`npm audit` is suggested) |
| `stack-advisor` | partial | `doyen stack` compares 2–3 stacks against the §6.1 inputs with evidence, limits, cost and reuse, keeps the existing framework unless it is a blocker (§6.3), and `--adr` records the comparison; rule-based, so the agent supplies the judgment | `cli/stack.ts`; tests in `bench/test/plugin.test.ts` |
| `design-intelligence` | partial | `doyen:design` skill with motion, Arabic and decision references; `doyen audit`; `doyen refs` | Tuned on the Lucii build; taste is not judged by any program |
| `decision-preview` | partial | Decision screen format in the design skill, asked through the agent's own question tool; Codex approvals with `doyen approve` | No Ink TUI (spec D-17 is "proposed"); plain text is used |
| `implementation-adapter` | done | Claude Code and Codex plugins from one package; `doyen install` / `uninstall` | Installed and removed in throwaway configs for both agents; Codex ran the SessionStart hook |
| `quality-engine` | partial | `doyen check` (gate), `doyen audit` (design) with settled- and mid-motion scroll storyboards, secrets and env hygiene, dependency verify, Open Graph/Twitter meta checks, approved-assets manifest, `impeccable detect` and DESIGN.md lint passes | No journey runner of its own; performance is lab weight only; no security scanner integration |
| `docs-engine` | partial | `doyen adr` scaffolds records; handoff skill's report format | No diagram rendering |
| `release-controller` | partial | `doyen release staging` (consented command after a clean check), `doyen release production` (person at the terminal, and now requires a `rollback` command on file per §12.5), `doyen release rollback`; every release recorded with the working-tree fingerprint | Not exercised against a real host |
| `reporter` | done | Short text for agents, HTML reports with screenshots for people, handoff format | `check/report.ts`, `check/audit-report.ts`, `skills/handoff` |

## Phases (spec §14)

| Phase | Status | Notes |
| --- | --- | --- |
| P0 Contracts | done | Command set, settings schema and ADR-0002/0003; help text matches what runs |
| P1 Global bootstrap | done for this machine | `doyen install` and `doctor` for Claude Code and Codex; not tested on other operating systems |
| P2 Risk and approval | partial | Classes and asks/denials with tests; cumulative-impact detector live; guard hook blocks when it fails (onFailure) |
| P3 Discovery and reuse | partial | Catalogue, refs, deps plan, discover skill; no general candidate search |
| P4 UI preview | partial | Real reference capture and decision format; previews go through the agent's question tool |
| P5 Stack and docs | partial | ADR scaffold; `doyen stack` adviser (comparison + ADR), judgment left to the agent |
| P6 Validation | partial | Check, audit, deps verify; journeys are the benchmark's, not a product feature |
| P7 Delivery | partial | Release command with staging consent, production gate requiring a rollback plan, rollback command, release log; untested on a host |
| P8 Distribution | not done | Runs from a clone through a symlink; an npm package needs a JavaScript build first (Node does not strip types under `node_modules`, proven) |

## Later requirements (spec §21–25)

| Requirement | Status | Notes |
| --- | --- | --- |
| D-19 Normal and epic design | partial | Design skill and motion contract cover both; no epic scene planner |
| D-20 Library catalogue | done as catalogue | 39 entries with four separate statuses; no recipes, so none is "integrated" |
| D-21 Optional and manual extras | partial | Integration level recorded per entry; no provider connections |
| D-22 Dependency installation | done | `doyen deps plan / add / verify / restore`, live-tested on npm and on the Lucii pnpm monorepo |
| D-23 File completeness | partial | Undeclared imports, missing installs, lockfile conflicts, broken links, failed requests; no asset manifest check |

## Measured

- Benchmark, 13 tasks: see `docs/design/stage-a-results-2026-11-14.md` and `bench/results/`.
- Real project: the Lucii comparison (plain against harness on the same task) is in
  `bench/real/` runs on this machine; its summary is reported to Omar, not committed, because it
  describes a client project.

## Known limits

- Hooks are tripwires, not a sandbox (spec §7.1).
- No program judges taste; a new visual direction is always put to the person.
- The stop gate has 90 seconds; on a big project it relies on a fresh build the agent made itself.
