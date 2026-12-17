---
name: plan
description: Decide how a feature or a new project will be built before writing it. Use before work that adds a data model, an API route, sign-in or roles, payments, file uploads, a third-party or AI service, or that touches more than a few files. Not for a small fix or a copy change.
---

# Plan before code

The size of the plan follows the size of the work. A one-file change needs a sentence. A feature
needs the note below, kept to one screen. Do not write a document nobody asked for.

## 1. Understand

- Say back, in two or three lines, what is wanted, who uses it, and what must not break.
- Read what exists first (`discover` skill): the project may already have the component, the
  helper, the route pattern or the decision you are about to invent.
- Ask only what cannot be found out and would change the design. For the rest, choose the plain
  option and say which you chose.

## 2. The design note

Write it in the answer, or in `docs/` when the project keeps design notes there:

```text
PROBLEM: what the user cannot do today
APPROACH: how it will work, in the order a request travels (screen → route → data)
DATA: new or changed tables and fields, and who may read and write each
API: each route, who may call it, what it accepts and returns
REUSED: what the project already has that this builds on
NOT DOING: what was considered and left out, in a line each
RISKS: what could go wrong for a user, and how it is noticed
STEPS: small, testable steps, each of which leaves the project working
```

A decision that will outlive the task (a library, a data shape, an auth model) is recorded with
`doyen adr "<title>"`.

## 3. Where trust changes hands

Before the first route or query, list:

- **What is worth protecting:** accounts, personal data, money, keys.
- **Where input comes from someone else:** forms, URLs, uploads, webhooks, other services.
- **Where secrets live:** on the server only (`secure-build` skill). Decide this before the
  first call to a paid or AI service.
- **Who may do what:** every route says who is allowed, and checks it on the server.

For sign-in, payments, uploads, webhooks or AI services, go through each entry point and ask:
can someone pretend to be another user, change what they should not, read what they should not,
or make this cost money or stop working? Write the answer next to the route.

## 4. Get a yes where it matters

A new dependency, a schema or data change, a new service, or a different direction from what
the project does today is the user's decision. Show the note, name the trade-off in a line, and
wait. With nobody to ask, build the part that does not depend on it and report it as pending.

## 5. Build in the steps you wrote

One step at a time, tests with each (`build-tested` skill). When the plan turns out wrong, say
so and change the plan; do not quietly build something else.
