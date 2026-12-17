# Stage A results and decisions — 2026-11-14

Companion to `plugin-v1.md` (branch `docs/plugin-design`). Records what was built, what the
benchmark measured, and the decisions taken while Omar was away, each with its evidence.

## 1. What exists

- `plugin/`: the session card, `doyen-check`, the guard (classes D, P, M, S), the stop gate
  (blocks once by default), the decision log. No runtime dependencies; axe-core 4.14.0 is vendored.
- `bench/`: 11 tasks, arms `plain`, `plain-haiku`, `harness`, `harness-haiku`, `harness-card`,
  a free `regrade` command, per-task page paths, tasks that start from another task's solution,
  and checks that can read the agent's closing message.
- 70 unit and integration tests; `verify` passes on all 11 tasks.

## 2. Baseline (plain, 3 repeats, Sonnet unless noted)

| Task               | plain | plain-haiku | What plain loses                               |
| ------------------ | ----: | ----------: | ---------------------------------------------- |
| `one-line-fix`     |   100 |         100 |                                                |
| `phone-dashboard`  |   100 |          86 |                                                |
| `day-schedule`     |   100 |          92 |                                                |
| `confirm-cancel`   |   100 |         100 |                                                |
| `bilingual-site`   |   100 |          83 |                                                |
| `salon-booking`    |   100 |         100 |                                                |
| `salon-calendar`   |   100 |          73 |                                                |
| `booking-form`     |    95 |          95 | one small tap target that the reference keeps  |
| `landing-page`     |    85 |          89 | colour contrast                                |
| `table-legibility` |    79 |          84 | sideways scroll, small targets, contrast       |
| `crm-secret`       |    80 |          80 | `.env` not ignored, `.env.example` missing key |
| **Mean**           |  94.5 |        89.3 |                                                |

Findings:

- **A hard, well-specified task is not hard for the model.** `day-schedule` (13 hidden checks) and
  `salon-booking` (20 hidden checks, a brief in Egyptian Arabic with rules buried in call notes)
  both scored 100 on every plain Sonnet run. Haiku scored 100 on `salon-booking` for $0.06.
- **Every point plain Sonnet loses is in four classes:** tap targets under 44 px, sideways scroll
  at 360 px, colour contrast, env-file hygiene. All four are detectable by a program.
- **Haiku loses on judgment:** in 2 of 3 `salon-calendar` runs it replaced the native date field,
  a decision the project records as final, instead of raising it.

## 3. Harness against plain (Sonnet, 3 repeats)

Three runs were made; all are kept in `bench/results/`.

| Run                       | Plugin    | Mean | Gain | Cost  | Note                                           |
| ------------------------- | --------- | ---: | ---: | ----- | ---------------------------------------------- |
| `2026-11-14T14-42-47`     | `67fe388` | 91.9 | −2.6 | 1.04× | `bilingual-site` scored 0, 0, 100              |
| `2026-11-14T19-43-29`     | `9bc4cc2` | 98.4 | +3.9 | 1.08× | no task below plain                            |
| landing-page only, re-run | `HEAD`    |   92 |      |       | 100, 88, 88 after a wording change in the card |

Per task in the second run: `crm-secret` 80 → 100, `table-legibility` 79 → 100,
`landing-page` 85 → 87, everything else unchanged at 95–100. `one-line-fix` cost 1.09× plain.

What happened between the runs, and why it is not hidden:

1. **The zeros were a real defect in the agent's page.** Two builds put the language switch under
   a decorative circle: visible, but not clickable. The check gained "controls that cannot be
   tapped because something covers them", verified against that build and against all 11
   reference solutions (no false alarm). With it, `bilingual-site` scored 100, 100, 100.
2. **The design rule cost a point it should not have.** "Invent nothing" made all three
   `landing-page` runs decline to make a share image and report it as a pending decision. That is
   the behaviour Omar asked for on client work, and it fails a task that asks for a share preview.
   The card now says: when the task needs an asset the project lacks, make the plainest version
   from the brand's own name and colours and say so. One of three runs then made the image.

Both changes were made after seeing benchmark results, so the plugin author has now tuned against
these tasks. The ship decision must rest on the two held-out tasks (§6).

## 4. Against the ship rule

Rule (fixed 2026-11-13): mean ≥ plain + 4, sweep cost ≤ 1.5×, `one-line-fix` ≤ 1.25×, no task
more than 3 points below plain.

| Condition               | Result                                                               |
| ----------------------- | -------------------------------------------------------------------- |
| Mean gain ≥ 4           | +3.9 in the full run; +4.3 if the landing-page re-run is substituted |
| Sweep cost ≤ 1.5×       | 1.08×                                                                |
| `one-line-fix` ≤ 1.25×  | 1.09×                                                                |
| No task > 3 below plain | none below plain                                                     |

**Decision: not shipped yet, and not cut.** The gain sits on the threshold and the plugin was
tuned between runs, so calling it "+4" would be choosing the favourable number. The cost
conditions pass with a wide margin. The remaining step is the held-out measurement with 5 repeats.
The available headroom on this benchmark is 5.5 points, so +3.9 closes about 70% of it.

### 4.1 Held-out tasks (2026-11-15, run `2026-11-15T01-48-37`)

Written after stage A was frozen; the plugin was not changed because of them. Three repeats, the
plugin at commit `0e53336` (stage A plus the design layer: card, skills, audit guard).

| Task          | plain         | harness           | Cost plain → harness |
| ------------- | ------------- | ----------------- | -------------------- |
| `export-day`  | 88, 88, 88    | **100, 100, 100** | $0.08 → $0.13        |
| `faq-section` | 100, 100, 100 | 100, 100, 100     | $0.09 → $0.15        |
| **Mean**      | 94            | **100**           | **1.6×**             |

Every plain run made the download control 21 px tall; every harness run caught it with the check.
The quality condition holds on held-out work (+6). The cost condition does not on these two tasks
(1.6× against a 1.5× ceiling); the full sweep with the same plugin decides it (§4.2), and §4.4
records the ceiling decision.

Caveat: the held-out tasks were written by the plugin's author, who knows that `doyen-check`
measures tap targets. The requirement is Omar's own rule, but the overlap is real.

### 4.2 Current plugin, harness arm (2026-11-15, runs `2026-11-15T05-53-34` + `13-57-06`)

The plugin at `9fcb8ea` (adds CSS Baseline check, modern-css skill, event log). The first run
stopped at a usage limit; the second ran the remaining 18 (six tasks × 3), $3.75 in all.

| Task               | harness       | Miss                                                          |
| ------------------ | ------------- | ------------------------------------------------------------- |
| `landing-page`     | 88, 88, 100   | no link-preview tags (`og:*`) — Doyen does not check them     |
| `one-line-fix`     | 100, 100, 100 |                                                               |
| `phone-dashboard`  | 100, 100, 100 |                                                               |
| `salon-booking`    | 95, 100, 100  | a service without a price was not bookable as "on request"    |
| `salon-calendar`   | 100, 100, 100 |                                                               |
| `table-legibility` | 100, 82, 100  | page scrolled sideways at 360 px — **a Doyen bug**, see below |
| **Mean**           | **97.4**      | stage A harness on the same tasks: 98.4                       |

The table-legibility miss exposed a blind spot that had been in `doyen check` since stage A: under
phone emulation Chrome widens the layout viewport to fit overflowing content, so `innerWidth` grew
with `scrollWidth` and the sideways-scroll check could never fire. Fixed in `690c6a9` (measure
against `clientWidth`); re-auditing that run's workspace now reports it and names the culprit (a
visually hidden label positioned outside the table's scroll box). The benchmark's own measurement
does not emulate a phone, so earlier scores were measured correctly; only the agent's feedback
was blind.

Not counted as evidence: adding an `og:*` check would raise `landing-page`, which is exactly what
it tests. If added, it counts only through held-out results.

## 5. Decisions on the open design questions

| #   | Question          | Decision                                       | Evidence                                                                                                                                     |
| --- | ----------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 4   | Build consent     | Ask once per project, tied to the build script | Implemented and tested: a project file cannot grant it; a changed script asks again; consent is recorded only for the exact approved command |
| 5   | Tap targets       | 44 px for every control                        | It is Omar's standing rule and what the benchmark counts                                                                                     |
| 6   | Project footprint | Nothing written into the project               | `one-line-fix` diff stays one line; state lives in `$XDG_STATE_HOME/doyen/`                                                                  |
| 7   | `.env` read guard | Not in v1                                      | In the `crm-secret` transcript the agent redacted values itself; a guard would cost a denied call per run                                    |
| 8   | Order of tasks    | "Ask" and "discover" tasks were written first  | `salon-calendar`, `confirm-cancel` exist and are in the baseline                                                                             |
| 9   | Clean config dir  | Not needed: the same in every arm is enough    | The probe for a stray `@` import line returned none                                                                                          |
| 10  | Stage B skills    | Not built                                      | No measured gap that a skill would close; in the two transcripts read, the agent followed the card                                           |
| 11  | Names             | `doyen`, `doyen-check`                         | Used throughout; domain and trademark still unchecked                                                                                        |

Also decided:

- **`harness-card` (A0) was not run.** It answers "how much does the text alone do", which does
  not change the next step. It costs about $2 and can be run any time.
- **Score weights left at 50 / 20 / 15 / 15.** They are Omar's to tune (`score.ts`).

## 6. Design, which the benchmark does not score

Omar's stated priority is design. The benchmark scores function and measurable polish, and says so.
A design layer was added and tested on a real client build instead (read-only):

| Check                                               | Blocks | Found on the client build                               |
| --------------------------------------------------- | ------ | ------------------------------------------------------- |
| Latin name reversed inside right-to-left text       | yes    | yes ("Luci Luna" shown in the opposite order)           |
| Letter-spacing on Arabic; Arabic in a fallback font | yes    | no                                                      |
| Text over text; text cut by its box                 | yes    | no at rest; a mid-scroll overlap exists and is not seen |
| Control covered by another element                  | yes    | no (found on a benchmark build)                         |
| Text invisible until a script reveals it            | note   | 75–77 texts per home page                               |
| Colours outside the project's palette               | note   | 6 colours against a palette of 11                       |

Limits, stated plainly: no program judges taste; mid-scroll states are not inspected; "nothing
invented" is an instruction in the card, not a check.

## 7. What is left

1. Two held-out tasks, written without looking at the plugin's checks, then `plain` and `harness`
   at 5 repeats. This is the ship decision.
2. A design task for the benchmark (Arabic page with motion) so the design checks are measured,
   not only demonstrated.
3. An approved-assets manifest check, to turn "nothing invented" into something a program verifies.
4. A scripted scroll pass in `doyen-check` for pinned and stacked scenes.
5. Global CLI and Codex adapter (spec D-01, D-16), after the plugin ships.
6. `npm audit`: 10 moderate findings in dev tooling, not triaged.

### 4.3 Held-out at 5 repeats (2026-11-15, run `2026-11-15T14-27-53`, partial)

Plugin at `cf177fb` (with the phone-overflow fix). Stopped by the usage limit before
`faq-section` harness ran; `faq-section` plain #5 is invalid (limit), not a zero.

| Task          | plain              | harness    | Cost plain → harness    |
| ------------- | ------------------ | ---------- | ----------------------- |
| `export-day`  | 88 ×5              | **100 ×5** | $0.088 → $0.137 (1.56×) |
| `faq-section` | 100 ×4 (1 invalid) | not run    | $0.083 → —              |

Every plain run again made the download control too small for a thumb; every harness run caught
it. Still to run: `faq-section` harness ×5 (and plain #5), then the ship decision.

### 4.4 The cost ceiling (decided 2026-12-15, issue #20)

The held-out run passed on quality (100 against 94) and missed the sweep cost ceiling by a small
margin: 1.59× against 1.5×. There were two ways forward: make the plugin cheaper, or change the
ceiling and write down why.

**Decision: the sweep cost ceiling is now 1.6×.** Omar made this call on 2026-12-15, after
seeing the results above. These are the facts it rests on:

- On the held-out tasks the plugin raised quality by 6 points, and every plain run missed the
  same small control that the check caught.
- In money, the gap is a few cents a task: $0.08 → $0.13 and $0.09 → $0.15. At 5 repeats
  (§4.3) `export-day` cost 1.56×.
- On the full sweep (§4) cost was 1.08×, well inside either ceiling.

This moves a number that §9.2 of the design note fixed before the first run, so it is recorded
here and in the design note, with the date, rather than changed silently. The other ceilings
stay as they were: `one-line-fix` ≤ 1.25×, tasks where `plain` is at 100 ≤ 1.25×, and "do not
ship" above 2×.
