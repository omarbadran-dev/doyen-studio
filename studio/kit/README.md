# Doyen site kit: every library in one install

```powershell
node studio/kit/new-site.mjs D:\Work\my-site
```

That creates a Vite + React + TypeScript + Tailwind site, RTL and Arabic font set up, and runs one
`npm install` for everything below. Libraries a page never imports are left out of its built bundle.

| Group | Packages |
| --- | --- |
| UI foundation | `radix-ui`, `@base-ui/react`, `embla-carousel-react`, `class-variance-authority`, `clsx`, `tailwind-merge` |
| Icons and fonts | `lucide-react`, `@tabler/icons-react`, IBM Plex Sans Arabic, Cairo, Inter |
| Motion | `motion`, `gsap`, `@gsap/react`, `lenis`, `@number-flow/react`, `@formkit/auto-animate` |
| 3D and shaders | `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `ogl`, `@paper-design/shaders-react` |
| Dashboards | `recharts`, `@tanstack/react-table`, `@xyflow/react`, `@dnd-kit/core`, `@dnd-kit/sortable` |
| Interaction | `sonner`, `vaul`, `cmdk`, `swiper` |
| Forms | `react-hook-form`, `zod`, `@hookform/resolvers` |
| Dev only | `vite`, `typescript`, `agentation` |

## Not in the kit, on purpose

Copy-in component sets (React Bits, Magic UI, Aceternity, Kokonut, Cult UI, beUI, Arc UI, BoardUI,
Bencho, EvilCharts, Transitions.dev and the rest of the catalogue) are added one component at a
time, into the site that uses it:

```powershell
npx shadcn@latest add <component-or-registry-url>
```

React Bits' licence (MIT + Commons Clause) does not allow shipping its components inside a kit or a
harness, so they are never bundled here. The Transitions.dev licence forbids the same thing for its
transitions, and the Pro tiers of the other sets are licensed to the person who pays for them.

## Licences to know about

- **GSAP**: its own free "standard" licence, not an open-source one.
- **Agentation**: PolyForm Shield. Fine as a development tool; do not build a competing product on it.
- **Fonts**: SIL Open Font License.

## What has been checked

On 2026-12-10: all 47 packages exist on npm, resolve together with no peer conflicts, and
`npm audit` reported 0 vulnerabilities (lockfile resolution only).

On 2026-12-16, on Linux with Node 22.23 and npm 10.9 (#74):

- `node studio/kit/new-site.mjs` made the site and ran one `npm install`: 273 packages in 41 s, 0
  vulnerabilities.
- `npm run build` (`tsc --noEmit && vite build`) passed. The template's own bundle is 219 kB of
  JavaScript (69 kB gzipped), because libraries a page never imports are left out.
- A throwaway page that imported all 34 JavaScript libraries also type-checked and built. In headless
  Chrome, every one of them loaded with exports, the page drew, and there were no console errors or
  exceptions. That page was not kept.
- The template itself opened in headless Chrome with no errors.

**Not yet checked:** the install on Windows and macOS (the device checks), and `npm run dev`.
