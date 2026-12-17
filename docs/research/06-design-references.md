# Design references by type of project

Collected 2026-12-10. Part of the [research index](README.md). Stacks and awards below come mostly
from third-party write-ups; open the site and confirm before quoting them to a client. References are
for ideas: never copy their images, text or logos.

## 3D and animated sites

| Reference | How it is built (as reported) |
| --- | --- |
| Bruno Simon, Awwwards Site of the Month, Jan 2026 | Three.js on WebGPU, TSL shaders |
| Oryzo by Lusion, Site of the Month, Apr 2026 | Three.js, GSAP; a 3D object flattens and re-inflates on scroll |
| Vectr, Site of the Day, Jul 2026 | Astro + Three.js |
| [Immersive Garden](https://www.awwwards.com/case-study-immersive-gardens-new-website.html) | Three.js, GSAP, Lenis; assets made in Blender, Houdini, ZBrush |
| [Iventions](https://www.hontran.dev/blog/iventions-award-winning-events-website-case-study) | Next.js, Three.js, GSAP; praised menu and page transitions |
| [Scroll-driven 3D gallery](https://tympanus.net/codrops/2026/07/07/building-a-scroll-driven-3d-gallery-using-a-blender-camera-path-with-three-js-and-gsap/) (tutorial) | camera path drawn in Blender, Three.js, GSAP |
| [Scroll-driven 3D world](https://tympanus.net/codrops/2026/04/28/more-than-a-portfolio-building-a-scroll-driven-3d-world-with-something-to-say/) (case study) | Three.js, GSAP |

**The usual recipe:** model in Blender → compressed glTF → React Three Fiber → camera follows scroll
with GSAP ScrollTrigger and Lenis → headings and buttons stay real HTML outside the canvas → a still
image for slow devices and reduced motion.

## E-commerce

| Reference | Platform (as reported) |
| --- | --- |
| Carhartt WIP (North America) | Shopify Hydrogen |
| Manors | Shopify Hydrogen |
| Nour Hammour | Hydrogen on Oxygen, editorial layout |
| Victoria Beckham Beauty | Shopify Hydrogen |
| ILIA Beauty | headless, Nuxt |
| Suitsupply, Blume, Baboon to the Moon, The Folklore | Shopify Hydrogen |

Lists: [commerce-ui.com](https://commerce-ui.com/insights/6-shopify-hydrogen-examples-leveraging-headless-architecture),
[skailama.com](https://skailama.com/blog/10-shopify-hydrogen-examples),
[weaverse.io](https://weaverse.io/blogs/the-best-headless-shopify-examples).

## Branding and studio sites

- Galleries: [BP&O](https://bpando.org), [The Brand Identity](https://the-brandidentity.com),
  [Brand New](https://www.underconsideration.com/brandnew/),
  [Identity Designed](https://identitydesigned.com), Braaands, Rebrand Gallery.
- Type in use: [Typewolf](https://www.typewolf.com), [Fonts In Use](https://fontsinuse.com).
- Studio sites to study: By-Kin, Uncommon Studio, Unseen Studio
  ([review](https://www.hontran.dev/blog/best-award-winning-websites-2026)).

## Events and conferences

- [Web Design Awards, conference category](https://www.webdesignawards.io/categories/conference).
- Iventions (above) for an events company.
- The parts such a site needs: date and place on the first screen, agenda (Schedule-X), speakers,
  tickets, map, countdown.

## Dashboards and SaaS

| Study | For |
| --- | --- |
| Linear | dense, calm, keyboard-first |
| Stripe | data tables, one key number per view |
| Vercel | restraint |
| PostHog | making a lot of data approachable |
| Plausible | everything on one page, few charts |

Patterns that repeat: show the minimum needed for the next decision and reveal detail on request;
different views for different roles.
Screen libraries: [Mobbin](https://mobbin.com), [Refero](https://refero.design),
[Saaspo](https://saaspo.com).
Roundups: [925 Studios](https://925studios.co/blog/saas-dashboard-design-examples-2026),
[Muzli](https://www.muz.li/blog/best-dashboard-design-examples-inspirations-for-2026).

## General galleries

[Awwwards](https://www.awwwards.com), [Recent](https://recent.design) (was Godly),
[Land-book](https://land-book.com), [SiteInspire](https://www.siteinspire.com),
[Codrops hub](https://tympanus.net/codrops/hub/).

## Templates, Hostinger-style

[hostinger.com/templates](https://www.hostinger.com/templates/website) groups templates into
e-commerce, portfolio, business, résumé, blog, marketing and fashion. Good for seeing which sections
a type of business expects.

## Design systems written for agents

[awesome-design-md](https://github.com/VoltAgent/awesome-design-md) (MIT, 138.7k stars): one
`DESIGN.md` per well-known product (colours, type, spacing, components). It is already installed on
your machine as the `design-references` skill.

## Arabic and right-to-left

- Fonts: IBM Plex Sans Arabic, Cairo, Tajawal, Noto Sans Arabic, Rubik.
- Line height 1.6–1.8; Latin spacing looks cramped.
- Set `dir="rtl"` once on `<html>`; use logical CSS (`margin-inline-start`, not `margin-left`).
- Mirror arrows and chevrons only, not every icon.
- Phone numbers, emails, links and codes stay left-to-right.
- Put the language switch in the top bar.

## How Studio records a reference

Before any building tokens are spent, each candidate is saved with: link, screenshot, which of the
client's needs it answers, the stack we could observe, **why it beats the alternatives**, and what
must not be copied. The client picks from those cards.
