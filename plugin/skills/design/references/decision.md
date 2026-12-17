# Asking for a design decision

A decision that changes direction is put to the user before the code changes. One screen, no
essay:

```text
DECISION: Replace the home hero with a full-screen video door
SOURCE:   approved reference (LINEA, screenshot attached) + current home at 390px
BENEFIT:  stronger first impression [hypothesis, not measured]
IMPACT:   home first screen, intro timing, phone data use
RISKS:    hero video weight, reduced-motion fallback, booking button below the fold
VALIDATE: doyen audit on /en/ and /ar/ + booking reachable in two taps
OPTIONS:  [Approve] [Revise] [Reject] [Open references]
```

- **Ask with the agent's own question tool** when there is one (in Claude Code, the
  AskUserQuestion tool, with the options as choices and the screen above, or an ASCII wireframe,
  as the preview). Put the recommended option first and say why; never make it the default by
  silence.
- **Evidence is real**: screenshots of real reference sites with their URLs (`doyen refs <url>`
  captures them with the date, fonts, colours and motion behind the look), or of a working sample
  of this project. A drawing is labelled as a drawing.
- **No numbers without a measurement.** "Likely affects checkout" is honest; "30% better" is not.
- **No answer means no.** Rejected or unanswered, the change is not made. A revised proposal needs
  a new answer.
- Record the answer in the final report, and in `docs/adr/` when the project keeps decision
  records and the decision will outlive the task.
