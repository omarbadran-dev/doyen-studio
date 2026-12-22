# Libraries and components

Checked 2026-12-10. Part of the [research index](README.md).

The catalogue in [`plugin/catalog/entries.json`](../../plugin/catalog/entries.json) grew from 38
entries to 81. Agents search it with `doyen catalog search <words>`. Everything in it installs
together through the [site kit](../../studio/kit/README.md), except copy-in components.

## First pick for each need

| Need | First pick | Also good |
| --- | --- | --- |
| Accessible base | shadcn/ui on Radix | Base UI, React Aria, HeroUI, Mantine |
| Animated sections | Magic UI, React Bits | Kokonut UI, Cult UI, Eldora UI, SmoothUI, Fancy Components, beUI, Arc UI |
| Interface transitions | CSS view transitions, Transitions.dev | AutoAnimate, Bencho for gestures |
| AI and agent screens | BoardUI | Libraries.dev effects |
| Motion | Motion, GSAP | Anime.js, React Spring, AutoAnimate |
| Smooth scrolling | Lenis | Locomotive Scroll |
| 3D | Three.js + React Three Fiber + Drei | OGL, model-viewer, Spline |
| Dashboards | Recharts + TanStack Table | ECharts for big data, Nivo, visx, React Flow |
| Shops | Shopify Hydrogen if the client is on Shopify, otherwise Medusa | Saleor, Next.js Commerce |
| Content editing | Payload | |
| Icons | Lucide | Tabler, Phosphor, Iconify, SVGL for brand logos |
| Arabic fonts | IBM Plex Sans Arabic | Cairo, Tajawal |
| Forms and email | React Hook Form + Zod | React Email |
| Video | HyperFrames | Remotion |

## Licence traps

- **React Bits** (MIT + Commons Clause): use in a site, never ship inside a kit or harness.
- **Transitions.dev** (own licence): the same rule; the collection may not be passed on as a kit.
- **Free sets with a Pro tier** (beUI, Arc UI, BoardUI, Bencho, Libraries.dev models): only the
  free part is MIT. Pro items need the user's own plan.
- **Agentation** (PolyForm Shield): development tool only.
- **GSAP**: free under its own licence, which is not open source.
- **Remotion**: paid above a small team size.
- **Aceternity Pro**: separate terms.

## Maintenance warnings

Little recent activity when checked: AOS (last push 2024), Rough Notation (2024), cmdk (October
2025), Tremor (October 2025), Headless UI (April 2026). Prefer the alternatives for new work.

## Places to find more components

[shadcn registry directory](https://ui.shadcn.com/docs/directory),
[registry.directory](https://registry.directory), [21st.dev](https://21st.dev),
[Codrops hub](https://tympanus.net/codrops/hub/).

## Added on 2026-12-10

Licence is what npm declares, or what GitHub reports for libraries with no package. None of these
licence texts has been reviewed yet.

| Library | Kind | What for | Licence | Stars |
| --- | --- | --- | --- | --- |
| [Kokonut UI](https://github.com/kokonut-labs/kokonutui) | ready-made components | animated sections and interface components copied into a project | MIT | 2.5k |
| [Cult UI](https://github.com/nolly-studio/cult-ui) | ready-made components | polished marketing components and blocks copied into a project | MIT | 8k |
| [Eldora UI](https://github.com/karthikmudunuri/eldoraui) | ready-made components | animated landing page components | MIT | 2k |
| [SmoothUI](https://github.com/educlopez/smoothui) | ready-made components | small animated interface details | MIT | 1.1k |
| [Fancy Components](https://github.com/danielpetho/fancy) | ready-made components | playful typography and pointer effects for hero sections | MIT | 3.3k |
| [HeroUI](https://github.com/heroui-inc/heroui) | UI foundation | styled accessible component library | Apache-2.0 | 31.4k |
| [Mantine](https://github.com/mantinedev/mantine) | UI foundation | full component library with hooks, good for dashboards | MIT | 32.1k |
| [daisyUI](https://github.com/saadeghi/daisyui) | UI foundation | class-name components and themes on Tailwind | MIT | 43.2k |
| [Ark UI](https://github.com/chakra-ui/ark) | UI foundation | unstyled accessible components | MIT | 5.5k |
| [Headless UI](https://github.com/tailwindlabs/headlessui) | UI foundation | unstyled accessible menus, dialogs and listboxes | MIT | 28.9k |
| [Sonner](https://github.com/emilkowalski/sonner) | interaction components | toast notifications | MIT | 13.5k |
| [Vaul](https://github.com/emilkowalski/vaul) | interaction components | bottom drawer for mobile | MIT | 8.9k |
| [cmdk](https://github.com/dip/cmdk) | interaction components | command menu and quick search | MIT | 13.3k |
| [NumberFlow](https://github.com/barvian/number-flow) | interaction components | animated numbers for prices and statistics | MIT | 7.9k |
| [AutoAnimate](https://github.com/formkit/auto-animate) | interaction components | one-line transitions when a list changes | MIT | 14k |
| [Swiper](https://github.com/nolimits4web/swiper) | interaction components | touch carousels and sliders | MIT | 41.9k |
| [Recharts](https://github.com/recharts/recharts) | charts and data | common dashboard charts as React components | MIT | 27.9k |
| [Nivo](https://github.com/plouc/nivo) | charts and data | themed charts with motion | MIT | 14.1k |
| [Apache ECharts](https://github.com/apache/echarts) | charts and data | large datasets, maps and many chart types | Apache-2.0 | 67.9k |
| [visx](https://github.com/airbnb/visx) | charts and data | low-level chart primitives for custom visuals | MIT | 21.1k |
| [TanStack Table](https://github.com/TanStack/table) | charts and data | headless data tables with sorting and filtering | MIT | 28.8k |
| [React Flow](https://github.com/xyflow/xyflow) | charts and data | node diagrams and pipeline views | MIT | 39.4k |
| [dnd-kit](https://github.com/clauderic/dnd-kit) | interaction components | drag and drop for boards and sortable lists | MIT | 17.9k |
| [React Grid Layout](https://github.com/react-grid-layout/react-grid-layout) | charts and data | draggable, resizable dashboard grid | MIT | 22.5k |
| [Schedule-X](https://github.com/schedule-x/schedule-x) | charts and data | event calendar for booking and event sites | MIT | 2.6k |
| [Lucide](https://github.com/lucide-icons/lucide) | icons | clean line icon set | ISC | 26.4k |
| [Tabler Icons](https://github.com/tabler/tabler-icons) | icons | large outline icon set | MIT | 23k |
| [Phosphor Icons](https://github.com/phosphor-icons/core) | icons | icon family in six weights | MIT | 0.4k (core repository) |
| [Iconify](https://github.com/iconify/iconify) | icons | one component for many icon sets | MIT | 6.4k |
| [SVGL](https://github.com/pheralb/svgl) | icons | brand logos as SVG files | MIT | 6.4k |
| [Simple Icons](https://github.com/simple-icons/simple-icons) | icons | monochrome brand icons | CC0-1.0 | 26.4k |
| [Fontsource](https://github.com/fontsource/fontsource) | fonts | self-hosted web fonts, including Arabic faces such as IBM Plex Sans Arabic, Cairo and Tajawal | OFL-1.1 | 6.3k |
| [model-viewer](https://github.com/google/model-viewer) | 3D viewer | show a 3D product model with AR on a product page | Apache-2.0 | 8.4k |
| [Medusa](https://github.com/medusajs/medusa) | commerce | self-hosted commerce backend | MIT | 37.7k |
| [Saleor](https://github.com/saleor/saleor) | commerce | self-hosted GraphQL commerce backend | BSD-3-Clause | 23.6k |
| [Shopify Hydrogen](https://github.com/Shopify/hydrogen) | commerce | custom React storefront on Shopify | MIT | 2.2k |
| [Next.js Commerce](https://github.com/vercel/commerce) | commerce | reference storefront to study | MIT | 14.3k |
| [Payload](https://github.com/payloadcms/payload) | content management | self-hosted CMS inside a Next.js app | MIT | 46.2k |
| [React Email](https://github.com/resend/react-email) | email | transactional emails written as components | MIT | 20.1k |
| [React Hook Form](https://github.com/react-hook-form/react-hook-form) | forms | form state and validation | MIT | 44.9k |
| [HyperFrames](https://github.com/heygen-com/hyperframes) | video | render promo videos from HTML and GSAP | Apache-2.0 | 98.4k |
| [Remotion](https://github.com/remotion-dev/remotion) | video | render videos from React components | own licence | 78.8k |
| [Agentation](https://github.com/benjitaylor/agentation) | visual feedback | click an element in the running page and send the note to the coding agent | PolyForm-Shield-1.0.0 | 5.6k |

## Added on 2026-12-20

Ten libraries from a list of tools "to kill AI slop", each checked on its own site and repository.
The catalogue now holds 91 entries. Licence is the repository's LICENSE file, read on that date,
except where it says otherwise.

| Library | Kind | What for | Licence | Paid tier |
| --- | --- | --- | --- | --- |
| [MotionSites](https://motionsites.ai/) | templates and prompts | landing page templates written as prompts for an AI coding tool | terms not reviewed | yes, most of it |
| [HorizonX](https://horizonx.so/) | ready-made components | React and Tailwind components matching Figma UI kits | commercial licence with a plan | subscription only |
| [Libraries.dev](https://libraries.dev/) | interface effects | border beams, thinking orbs, voice glow, metal and gooey effects | MIT (libraries); models under their own licence | Pro for the Studio and commercial model use |
| [Bencho](https://bencho.dev/) | interaction components | gesture-driven blocks and interface sounds | MIT (free set; name, logo and photos excluded) | Bencho Pro |
| [BoardUI](https://www.boardui.com/) | ready-made components | agent chat, data tables and dashboard charts | MIT (free set) | Pro, one-off |
| [beUI](https://beui.dev/) | ready-made components | animated components, plus a React Native set | MIT (free web set) | beUI Pro |
| [Transitions.dev](https://transitions.dev/) | UI transitions | copy-ready CSS and React transitions with an agent skill | own licence: use freely, no redistribution as a kit; tooling MIT | Pro and Business |
| [Arc UI](https://uiarc.dev/) (UIArc) | ready-made components | animated components and blocks on CSS modules | MIT (free set) | Arc Pro |
| [Kobra](https://kobra.systems/) | ready-made components | motion components for shadcn/ui on Base UI | not stated on its site | Pro |
| [EvilCharts](https://evilcharts.com/) | charts and data | animated chart components on Recharts or ECharts | MIT | none seen |

MotionSites and HorizonX are listed as references only, because their content needs the user's own
paid plan.
