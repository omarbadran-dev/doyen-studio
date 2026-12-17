---
name: design
description: How to build or change what a website looks like without losing what it does. Use before a new page, a redesign, new motion or animation, brand or visual polish, or any work from a design brief or reference images, in English, Arabic or both.
---

# Design without losing the function

A distinctive site that a visitor cannot use has failed. Work in this order, and do not move to
the next step while the one before it is broken.

## 1. Facts before pixels

Read the brief, the project's README and docs, its tokens (colours, fonts, spacing) and its
assets before drawing anything. Use this order when sources disagree:

1. What the user approved explicitly, and the client's own material (assets, facts, prices).
2. The brief or blueprint.
3. What the site does today, where it does not conflict with 1 and 2.
4. Your judgment, for details none of them settle.

When two sources conflict on something that matters, ask a short question. For a small detail,
pick the accessible default and say which you picked.

**Invent nothing.** No prices, phone numbers, team members, reviews, ratings, awards, legal text,
integrations or "results" that the sources do not give. No new brand colours, fonts, logos or
signature shapes. Missing facts stay visibly marked as pending (or are left out), and you list
them at the end. Draft copy is labelled as draft. A decorative element the brief does not ask
for is an invention too: dots, badges, stamps, counters, "live" indicators.

## 2. The base: it works before it is beautiful

Build plain, real pages first: content from the sources, every language, every call to action,
forms with their errors and their truthful success state, the phone layout. Every visible control
does what its label says and follows `references/controls.md`: professional and very simple, one
clear primary action, every state designed. A form that sends nothing must not say "sent".

Then lock it: a journey test for the main task (for example, reach booking from the home page in
both languages), and `doyen audit` with no problems on those pages.

## 3. The style: one scene at a time

When the `figcraft` tools are available, decide the screen there first (`design-comp` skill). Add
the look on top of the working base, one section at a time, and run `doyen audit` again after
each. Motion follows `references/motion.md`. Arabic follows `references/arabic.md`. Write the CSS with the `modern-css` skill.

Stop and ask before a **change of direction**: a new look for an existing site, new signature
shapes, a font or colour not in the project, a new animation or 3D library, an effect that
changes how people navigate. Present it as in `references/decision.md`, with real screenshots of
references or of a working sample, never a mockup passed off as the product. With nobody to ask,
build the base, leave the direction undone, and name it as a pending decision.

## 4. Before you finish

- `doyen audit --pages=<the pages you touched, in every language>` and fix every problem your
  change caused. Open the report's phone storyboard and look at it.
- Read the notes; they are judgment calls for the user, not things to silently "fix".
- Finish with the `handoff` skill's report.
