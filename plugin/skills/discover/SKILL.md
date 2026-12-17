---
name: discover
description: Find and reuse what already exists before building something new, and vet any package before adding it. Use before a new feature, page, component or integration, and before adding a dependency or copying code from a library or website.
---

# Discover before building

## 1. Look in the project first

Search for the component, helper, token, hook or service you are about to write: names, similar
markup, the project's `components/`, `ui/`, `lib/`, docs and README rules. Reuse it, or extend it
in place. A second date picker, dialog or animation engine next to the first one is a defect.

Respect the project's own rules (README "house rules", docs/, AGENTS.md, CLAUDE.md, ADRs). A
decision recorded as final is changed only with the user's approval.

## 2. Then look outside, briefly

For a larger need, compare at most two or three real options: an existing engine plus your own
interface, a few composed packages, or custom code for the part nothing covers. Choose by total
cost (fit, customisation, upgrades, licence, security, weight on phones), not by stars or novelty.

For visual work (animation, scroll, 3D, shaders, UI foundations), `doyen catalog search <what you
need>` lists candidates with their licence notes, and `doyen deps plan <package>` checks one
against this project.

## 3. Vet a package before adding it

Adding a dependency needs the user's approval; say which package, why, and what you checked:

- **Already there?** Reuse a compatible dependency the project has.
- **Maintained?** Recent releases, open issues handled.
- **Safe?** `npm audit` (or the project's package manager) after installing; no install scripts
  you have not read.
- **Licence for this use.** Check the exact package and version. Observations from 2026-11-13,
  to recheck: Three.js is MIT; GSAP's standard licence allows commercial websites but restricts
  competing visual animation builders; React Bits is MIT **plus Commons Clause**: fine inside a
  client website, not redistributable as a component collection.
- **Weight.** What it adds to the phone's first load; can it load only where it is used?
- **Lockfile.** Use the project's package manager and keep its lockfile; no `--force` or
  `--legacy-peer-deps` to hide a conflict.

## 4. Copying from a site or library

Take ideas and structure, not distinctive artwork, copy or code you have no right to. Keep
licence notices that the licence requires.
