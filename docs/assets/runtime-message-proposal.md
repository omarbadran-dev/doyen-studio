# Doyen — Egyptian roots, solidarity with Palestine

Concept proposal for Omar and Claude. No application code or runtime behavior changed.

## Approved identity

The Knowing Eye is the chosen Doyen identity: organic black lettering with an eye inside the o and a vermilion pupil. Egyptian origin and Palestinian solidarity are expressed separately through visible text, not mixed into the core logo.

Public wording: **Made in Egypt. In solidarity with Palestine.**

**صُنع في مصر، تضامنًا مع فلسطين.**

The README contains an original prayer for Gaza. No platform retention or moderation exemption is claimed.

## Long-running task messages

Proposed behavior, for Claude to review:

- Keep actual task status visible. A reflection never substitutes for progress, an error, or an approval request.
- Show the first optional reflection after 45 seconds of an active wait; at most one more every 120 seconds. Do not delay task completion or imply progress that has not happened.
- Offer a single preference with three modes: reflections and prayer / developer tips only / off. Let the user choose; do not infer religion or nationality.
- No timers or reflections in CI, JSON output, noninteractive sessions, or logs intended for machine parsing.
- Do not repeatedly print the same message in one run. Respect reduced-motion preferences; no animated religious text.
- Arabic needs terminal testing: support depends on shaping and bidirectional rendering. Use a user-selected language with an English fallback, not a claim that every terminal handles Arabic correctly.

### Developer reflections

1. While this runs, name the one user outcome this change must improve.
2. A passing build is one check. Try the real user journey too.
3. On a phone, the primary action should be easy to reach and easy to tap.
4. Before adding a dependency, check what the project already provides.
5. Small, clear changes are easier to review and trust.
6. Take a breath, relax your shoulders, and look away from the screen for a moment.

### Gaza solidarity messages

1. A moment for Gaza: may its people find safety, dignity, and peace.
2. Keeping the people of Gaza in our thoughts — and their humanity in view.
3. May families in Gaza find shelter, care, and a safe tomorrow.

### Optional prayer messages

These are original supplications, not quotations attributed to scripture.

1. اللهم احفظ أهل غزة، وآمِن خوفهم، واشفِ جرحاهم.
   O Allah, protect the people of Gaza, grant them safety, and heal their wounded.
2. اللهم أطعم جائعهم، وآوِ مشرّدهم، وارحم من فقدوا.
   O Allah, feed their hungry, shelter their displaced, and have mercy on those they have lost.
3. اللهم فرّج كرب أهل غزة، واجعل لهم من كل ضيق مخرجًا.
   O Allah, ease the suffering of the people of Gaza and grant them relief from hardship.

## Example interactive output

    doyen · Made in Egypt
    In solidarity with Palestine.

    Checking mobile layout…  [actual running task]
    A moment for Gaza: may its people find safety, dignity, and peace.

No invented percentage or elapsed-time estimate. Runtime messages are proposed copy only.
