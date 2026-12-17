---
name: handoff
description: The final report after web work, with evidence and nothing claimed that was not checked. Use when finishing a task that changed a site or app, or when asked for a status, summary or handoff.
---

# The final report

Short, by topic, every claim backed by something you ran or looked at. A check you did not run is
"not measured", never "passed".

```text
RESULT: complete | partial | blocked — one sentence on what changed for the user
DECISIONS: reuse / extend / custom, and any direction the user approved (or that is pending)
CHANGED: the files or features that matter, not every line
CHECKED: commands run and their real results (build, tests, doyen audit / doyen check),
         pages and languages looked at, at which widths
UX: the main journey and whether it works; what the phone storyboard showed
NOT MEASURED: what you could not check, and why
CONTENT & DECISIONS NEEDED: each missing fact or approval, why it matters, whether it blocks launch
RELEASE: ready for review | blocked (why) | ready for production pending an authorised deploy
```

- Name pending decisions plainly ("the calendar change needs the lead's approval") rather than
  burying them.
- List draft copy and placeholders that must be replaced before launch.
- Do not call a site production-ready while a main journey, a live integration or the phone
  layout is unverified.
- Never deploy to production, publish, or push without the user's explicit go-ahead.

## A lesson, when there is one

If this task taught something a later session would otherwise learn the hard way (a bug with a
non-obvious cause, a check that was blind, a rule of this project or this client that is written
nowhere), write it to `.doyen/lesson.md` and run `doyen lesson propose` as its own command:

```text
# One line that names the lesson
tags: two-or-three, plain, words

What happened, why, and what to do next time. Under 800 characters. No secrets, no file
contents, no client data: describe, do not copy.
```

The user decides whether it is kept; say in the report that one is waiting. Most tasks have no
lesson: do not write one to have written one.
