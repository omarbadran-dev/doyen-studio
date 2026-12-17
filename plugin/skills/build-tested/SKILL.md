---
name: build-tested
description: Write code together with the tests that prove it, and fix bugs by reproducing them first. Use when fixing a bug, adding or changing logic, an API route, a form's behaviour, or anything where "it works" needs to be shown, not said.
---

# Tests alongside the code

Use the project's own test runner and conventions. If it has none, say so and ask before adding
one: a test framework is a dependency.

## Fixing a bug

1. **Reproduce it first.** Write the smallest test that fails for the reason the user reported.
   Run it and watch it fail. A fix without a failing test is a guess.
2. **Find the cause, not the symptom.** Read the code path; do not change things until one
   works. If the first fix does not hold, stop and re-read rather than stacking patches.
3. **Fix it with the smallest change**, run the test, and watch it pass.
4. **Run the rest.** The neighbours of a bug are where the next one comes from.
5. In the report: the cause in one sentence, the test that now guards it.

## New behaviour

- **Logic** (prices, dates, permissions, validation): unit tests of the function, including the
  edges: empty, zero, the maximum, the wrong type, the other language, the day the clocks change.
- **An API route:** a test through the route itself: the allowed call, the call without
  permission, the call with bad input. Each must do the right thing, not just the first.
- **The main journey:** one test that does what a user does (open, fill, submit, see the
  result), in each language the site has.
- Test what the user would notice, not how the code is arranged. A test that breaks on a
  rename and passes on a real bug is worth nothing.

## Honesty about results

- Run the tests; do not predict them. Report the command and its real result.
- Never make a failing test pass by weakening it, skipping it or deleting it. If a test is
  wrong, say why and fix the test in the open.
- A test you could not run is "not run", with the reason.
- Finish with `doyen-check` for anything a browser shows; tests do not see the page.

## Keep the change reviewable

Small steps that each leave the project working, and nothing unrelated in the diff. Commit and
push only when the user asks.
