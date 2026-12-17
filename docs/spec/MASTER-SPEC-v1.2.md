# Senior Web Engineering Harness
## Consolidated Decisions, Architecture & Implementation Blueprint

> **Status:** Consolidated pre-build specification. A limited local CLI pilot exists; the complete harness and visual integrations remain to be built.  
> **Version:** Consolidated Draft v1.2 — 13 November 2026  
> **Working title:** *Senior Web Engineering Harness* (the final product/brand name has not been chosen).  
> **Input:** Original architecture specification, local pilot results, and follow-up decisions on normal/epic design, library support, optional connections, dependency installation, file verification, and build estimates.  
> **Ownership:** Editable; design and technical choices should be reviewed against a real repository before production adoption.
> **Revision guide:** Sections 21–28 consolidate the later decisions and qualify earlier implementation-status statements. Section 26 records the existing pilot; sections 22–25 define the new requirements; section 27 records estimated effort and its limits. The section 20 review is retained as historical v1.1 context. This document prepares a later build; it does not initiate one.

---

## 0. Executive contract — what this product should do

Build a **single, globally installed developer CLI + an adaptive set of agent workflows and tools** that behave like a coordinated senior engineering team. It should work with Claude Code and Codex without assuming one particular web framework, and should understand the user's specific project rather than generate generic AI-looking websites or repetitive boilerplate.

Its decision order is:

1. **Understand the problem and impact.** Read only the context needed for the task.
2. **Discover before building.** Research proven products, repositories, patterns, starter kits, existing modules and real design references. Reuse can be at entire project, service, component or idea level.
3. **Evaluate evidence and options.** Check technical fit, maintainability, license, security, UX, deployment, and customization cost; GitHub stars alone are not a quality measure.
4. **Visualize consequential choices.** Show concise terminal comparisons/wireframes/diagrams, with real source links and screenshots for visual directions. Get approval for major or risky decisions **before** changing code.
5. **Implement the smallest effective solution.** Prefer vetted base + customization; do not rebuild common infrastructure without cause.
6. **Validate measurable outcomes.** Prioritize real user journeys, visual UX, security, accessibility and performance over the count of generated tests and documentation files.
7. **Report and deliver.** Explain what changed, evidence, risks, trade-offs, validation, unresolved items and next actions. Publish to preconfigured staging at the end when checks pass; production requires explicit approval.

**North star:** Outstanding UI and UX quality, reliable engineering, economical token/context use, and demonstrable results — not maximum code output.

### Non-goals

- Being a magical full-autonomy agent that can choose a new brand identity without approval.
- Treating screenshots, terminal ASCII wireframes or external design references as proof that implemented code will look identical.
- Installing every UI library or copying every GitHub repository into each application.
- Running a deep architecture review, security audit and one hundred unit tests for every minor adjustment.
- Auto-publishing production changes or executing untrusted scripts without permission.
- Producing documents and diagrams simply to create more files.

---

## 1. Decision register: confirmed vs. not yet confirmed

The **Agreed** column reflects what the user explicitly approved in conversation; **Proposed** records implementation-level interpretation and should not be mistaken for approved behavior.

| ID | Topic | Status | Decision |
|---|---|---|---|
| D-01 | Global CLI installation | **Agreed** | Install once for all projects; project-specific configuration is permitted; avoid duplicate copies of the core framework. |
| D-02 | Workflow | **Agreed** | Adaptive: preserve essential gates; vary depth according to project/task size, impact and risks. |
| D-03 | Autonomy | **Agreed** | Auto-handle small, safe changes and report later; ask only for consequential decisions. Aggregate risk across related small changes. |
| D-04 | Major UI changes | **Agreed** | Research and validate using actual websites and references; show visual evidence/preview **before** implementation; get explicit approval. |
| D-05 | Visual presentation | **Agreed** | Terminal-first wireframes, diagrams, comparisons; browser or artifact when requested or essential; interactive button-style approval controls. |
| D-06 | UI vs. branding | **Agreed** | Usability/readability may outrank literal brand fonts in admin interfaces; show the alternative and rationale before a brand-impacting change. |
| D-07 | Discover before build | **Agreed** | Search for reusable solutions for **all project types**, not just e-commerce; prefer suitable existing bases, hybrid assembly and customization. |
| D-08 | Reuse exceptions | **Agreed** | Do not reuse when commercial/license terms, security, maintenance, excessive customization cost, or incompatible performance/UX make it a poor base. |
| D-09 | Stack choice | **Agreed as intent** | No automatic Next.js default; select a framework/stack by evidence, constraints and the existing codebase. Detailed scoring remains proposed. |
| D-10 | Security | **Agreed as intent** | Protect both harness/supply chain and applications; lightweight checks during normal work, deeper audits as warranted. |
| D-11 | Testing | **Agreed** | Real user journey comes first, supplemented by visual verification; risk-based tests, not meaningless unit-test volume. |
| D-12 | Documentation | **Agreed** | A mix: auto-document materially consequential decisions and some critical domains, avoid excessive documents for small changes. |
| D-13 | Search, sharing, performance | **Agreed as intent** | Handle speed, SEO, GEO considerations, Open Graph and important metadata thoughtfully; numerical quality goals adjustable by project. |
| D-14 | Deployment | **Agreed** | Staging publish can happen automatically **at the end**, once configured and safe; production waits for explicit approval. |
| D-15 | Decision summary | **Agreed** | Organize by **topic**, not transcript chronology. |
| D-16 | Distribution | **Agreed as direction** | Single installable CLI; company site may host docs/entrypoint; do not treat merely opening a link as install authorization. |
| D-17 | Approval control implementation | **Proposed** | Ink as primary Node/TypeScript TUI; Gum, Glow, Mermaid ASCII only when useful and available. |
| D-18 | Quality metrics | **Agreed as principle; proposed thresholds** | Use transparent, measurable release gates tailored to project rather than unqualified pass/fail claims. |

**Important distinction:** Discussion about component catalogs, security review, agent roles or CLI commands defines **requirements and intent**. It does not prove that any module has been coded, tested or published.

---

## 2. Architecture: one installed CLI, project-aware behavior

### 2.1 Logical architecture

```mermaid
flowchart TD
    A[Developer request] --> B[Global CLI / agent adapter]
    B --> C[Task classifier & impact map]
    C --> D{Task scope}
    D -->|Minor and safe| E[Fast-path implementation]
    D -->|New / significant| F[Evidence & reuse discovery]
    F --> G[Options: reuse / hybrid / custom]
    G --> H[Terminal visual review & risk/benefit]
    H --> I{Consequential decision?}
    I -->|Yes| J{Explicitly approved?}
    I -->|No| K[Adaptive plan]
    J -->|Approved| K
    J -->|Revise or reject| R[Revise proposal or stop safely]
    R --> H
    E --> L[Risk-based verification]
    K --> M[Minimal effective implementation]
    M --> L
    L --> N{Quality gates pass?}
    N -->|No| O[Repair / explain blocker]
    O --> L
    N -->|Yes| P[Optional configured staging at completion]
    P --> Q[Evidence-based final report]
```

**Implementation principle:** A small deterministic **policy and decision engine** should coordinate the process. Skills supply focused instructions; adapters read project metadata; optional tools perform searches, screenshots, test runs or rendering. Do not build an expensive chain of separate AI agents for every operation.

### 2.2 Proposed modules

| Module | Job | Default mode | Escalation |
|---|---|---|---|
| `context-loader` | Read relevant repo/config, changed files and prior summaries | Narrow/incremental | Deeper dependency map for broad refactors |
| `task-router` | Categorize change and likely affected domains | Lightweight rules | Human review for ambiguous high-impact changes |
| `discovery-engine` | Research existing solutions and real references | Bounded candidate search | Deep benchmark for new products/major architecture |
| `candidate-evaluator` | License, repo health, security, fit, cost | Structured comparison | Proof-of-concept and dependency review |
| `stack-advisor` | Select architecture from evidence and constraints | Compare plausible stacks | ADR for impactful stack decisions |
| `design-intelligence` | UX, visual direction, references, motion and ready components | Reference-first | Browser sample for fidelity/client review |
| `decision-preview` | Terminal wireframes, flow diagrams, trade-offs, approvals | Plain terminal | Ink interactive view / optional HTML export |
| `implementation-adapter` | Apply requested changes using selected coding agent | Agent-specific bridge | Manual permission for broad/sensitive actions |
| `quality-engine` | Functional, journey, visual, accessibility, security, perf tests | Relevant checks only | Full pre-release suite and focused audit |
| `docs-engine` | ADRs, diagrams, handoff when justified | Decision-triggered | Full architecture/client presentation when needed |
| `release-controller` | Staging and explicit production control | No unconfigured deployment | Deploy when credentials, policy and approval permit |
| `reporter` | Changes, evidence, tests, residual risks | Concise report | Full audit trail and artifacts for release |

### 2.3 Proposed footprint

```text
[global user installation]
  harness CLI / policy engine / registry metadata
  agent adapters (Codex, Claude Code)
  cached vetted references and selected tools

[each project, only as needed]
  .harness/config.yaml          # compact overrides, not another full install
  .harness/decisions/           # only significant ADRs
  .harness/reports/             # selected reviews/evidence; ignored if transient
  existing source/tests/docs   # reuse instead of duplicating
```

The exact paths and filenames are **proposals**, subject to compatibility checks. The project must continue working without the CLI; no hidden hard dependency on a remote service.

Official skill guidance supports global user-level skills at `~/.agents/skills/` (Codex) and `~/.claude/skills/` (Claude Code). These are **skills discovery locations**, not a unified CLI control plane; an installed skill cannot itself force a separately launched coding agent to pass through this harness. Verify paths, detection behavior, version support and invocation boundaries in each adapter. References: [Codex skill authoring](https://learn.chatgpt.com/docs/build-skills), [Claude Code skill guidance](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview).

---

## 3. Adaptive workflow and autonomy

### 3.1 Scope classification

**Fast path** — typo, safe CSS adjustment, narrow refactor with no cross-flow impact:
- Inspect current component and callers relevant to the change.
- Apply fix; run targeted validation; note change and result.
- No mandatory full internet research, ADR, diagram or approval.

**Standard path** — new feature, page or integration without large architecture change:
- Understand requirements, scan relevant existing code and discover reusable solutions.
- Compare a reasonable shortlist; identify affected routes, journeys, security, data and style.
- Implement after needed approvals; verify functional journey and select visual states.

**Deep path** — new app, high-impact redesign, stack change, auth/payments/data migration, major system flow:
- Explicit bounded discovery, documented alternatives, proof/references, impact analysis and visual preview.
- Approve major decisions before implementation; integrate incremental checks and deployment guards.
- Record short ADR/diagram when it helps future team decisions.

### 3.2 Risk-based permissions

| Class | Examples | Default |
|---|---|---|
| Low | Isolated text, noncritical styling, safe code cleanup | Execute + targeted verify + final report |
| Medium | Normal feature changes, route/component edits | Evaluate reach; ask only if user-visible or architectural trade-off is significant |
| High | UX direction change, core shared component, auth permissions, payments, schema migrations, deployment policy | Preview effects/options and request explicit approval |
| Restricted | Destructive production data actions, credential exposure, installing untrusted executable code, publishing to production | Never proceed silently; require specific authorization and safety checks |

**Cumulative effects:** Five individually modest changes to a shared component or same user journey may be **one significant change**. Track affected routes, shared dependencies and pending edits; request approval if the combined scope crosses a high-risk boundary.

**Do not fake numeric risk:** Say “likely affects checkout validation” or “unknown until tested”; only use a probability/percentage when backed by real measurements or an explicit statistical model.

### 3.3 Decision preview contract

A major proposal must fit into a scannable terminal screen or expandable panel:

```text
DECISION: Replace shared dashboard table typography
SOURCE:   real references + current project screenshots
BENEFIT:  clearer labels, faster row scanning [hypothesis]
IMPACT:   dashboard, invoices, Arabic/English number alignment
RISKS:    width changes, focus states, mobile overflow
VALIDATE: task completion + responsive screenshots + a11y
OPTIONS:  [Approve] [Revise] [Reject] [Open references]
```

Terminal previews convey **structure**, not pixel fidelity. Client-facing previews require actual captures from verified live sites or a running local/staging prototype; never present a fake mockup as a screenshot of an implemented product.

---

## 4. Discover Before Build: reusable project foundations

### 4.1 Scope of discovery

Research is **not e-commerce specific**. Search for appropriate existing foundations across:
- Complete products, admin starters, SaaS platforms, commerce and booking engines.
- Headless services and packages: identity, permissions, payments, CMS, search, messaging, analytics.
- Page templates, design systems, app shells, dashboards and interaction patterns.
- Component registries: ready-to-use code, headless accessibility primitives, animation and 3D libraries.
- Official examples, well-maintained repositories and credible real websites that reveal better product/UX ideas.

Search **before deep architecture diagrams and lengthy custom implementation** for new products and major features. For tiny edits, use existing local assets first and skip heavyweight browsing unless the change needs it.

### 4.2 Decision modes

1. **Adopt:** Reliable project/module is already an adequate fit, with small changes.
2. **Extend:** Good engine/base; develop branded, higher-quality interface and missing business requirements.
3. **Compose:** Reuse several complementary, license-compatible modules with a thin integration layer.
4. **Reference:** Learn from an existing solution without copying incompatible or restricted code.
5. **Custom:** Build only the unmatched portion, with reuse of safe primitives wherever possible.

**Default preference:** Reuse or hybrid customization if it beats from-scratch on *total* quality, time and maintenance — not merely initial coding time.

### 4.3 Candidate evidence record

For each shortlisted candidate, capture:

| Field | Question |
|---|---|
| `source + commit/version` | Which exact repo/package/release was inspected? |
| `purpose + fit` | Which required capabilities are actually supported? |
| `license` | Are commercial use, redistribution, modification and derived works acceptable for this client? |
| `maintenance` | Are patches/releases available? Are issues, PRs and dependencies healthy? |
| `security` | Known advisories, dependencies, auth/data boundary assumptions? |
| `customization` | Can we change UI/flows cleanly, or will upgrades become painful forks? |
| `quality` | A11y, mobile UX, performance, build quality, testing evidence? |
| `deployment` | Does it fit the hosting, compliance, runtime and cost limits? |
| `cost` | Integration, upgrades, ongoing operations, staff learning? |
| `evidence` | Links, dated screenshots where relevant, source checks and trial result? |

Candidate rejection rules: incompatible license; unresolved material security risk; abandoned/fragile dependency chain; unmanageable vendor lock-in; implementation cost above a sensible custom route; cannot reach required UX/performance or deployment constraints.

### 4.4 Concrete example: custom premium booking platform

**Request:** Brand-specific booking product with admin and payments.

- Search for established booking service/engine and admin shell first.
- If an engine covers appointments, staff calendars and booking policies but has an average UI, **reuse the engine** and design a high-quality accessible storefront/admin interface.
- Validate integration APIs, permissions, licensing, data export, and ability to control the booking flow before adopting.
- Custom-build only unique UX, business rules, payment adapters and gaps.
- Compare against fully custom development, including maintenance and migration cost. Present the result in terminal and approve major visual/architectural direction **before** implementation.

This example illustrates the decision procedure; it does **not** select a specific booking engine or imply one has been audited.

---

## 5. UI / UX Intelligence: the highest-priority product capability

### 5.1 Evidence and design direction

For a new public website or a major redesign:

1. Identify brand, market, audience, conversion goal and accessibility/language needs.
2. Find **real websites** (not generic AI theme screenshots). Cite real URLs, selected pages, capture date and the relevant UX lesson.
3. Compare interactions and product usability, not just color, hero image, typography or animation.
4. Render options as compact terminal wireframes, a comparison or user flow. If visual nuance matters, generate a **real browser sample**, screenshot or small working proof before approval.
5. Request approval of the significant direction; record a concise decision with evidence, not a giant document.

**Quality bar:** No copy-pasted “AI-looking” template; no bloated motion for decoration; polished states and thoughtful interaction design. Reused patterns are a starting point, not a final visual identity.

### 5.2 Operational/admin UX versus brand identity

In busy dashboards, legible body font, compact spacing, numeric alignment, keyboard support and task speed may be better than a display font or oversized marketing layout. The system proposes this trade-off with a visual before/after and reason. It must **not silently override the project's brand direction** when that would be consequential.

Primary acceptance: Can a real user complete their job accurately and promptly? Visual checks remain mandatory for critical UI changes, not a substitute for journey correctness.

### 5.3 Component intelligence

Preferred search layers (on demand, after compatibility/license checks):

| Layer | Example categories | Preference |
|---|---|---|
| Semantic + accessible primitives | Forms, dialogs, menus, keyboard/focus/ARIA | Stable, accessible foundations |
| Design-system-ready components | Tables, calendars, command menus, charts, dashboards | Integrate and adapt to brand |
| Expressive interaction | Text animation, scroll, transitions, hover effects | Use when they support UX |
| Motion + visualization | Timeline, transitions, 3D, WebGL/canvas | Measure bundle/runtime impact |
| Custom gap-filling | Special client interactions with no fit | Build on primitives, not everything from scratch |

**Reference candidates, not pre-approved installations:** [React Bits](https://reactbits.dev/), [Motion](https://motion.dev/), [Radix Primitives](https://www.radix-ui.com/primitives), [shadcn/ui](https://ui.shadcn.com/), [TanStack](https://tanstack.com/), [React Aria](https://react-spectrum.adobe.com/react-aria/), [GSAP](https://gsap.com/), [Three.js](https://threejs.org/). Evaluate license, framework compatibility, performance and maintenance individually. **Do not bundle or redistribute library code without checking terms.**

Registry entry: `name`, `use-case`, `framework`, `source`, `version/commit`, `license`, `dependency-footprint`, `a11y-notes`, `performance-notes`, `screenshots/demo`, `install-steps`, `decision-cases`.

### 5.4 Visual acceptance

- Real desktop/mobile viewport checks, important empty/loading/error/success states.
- Check focus, keyboard, contrast, motion preference, RTL where applicable and responsive behavior.
- Confirm primary CTA/user journey is clear and actually functions.
- Use screenshot comparisons where they catch meaningful visual regressions; avoid brittle snapshots for trivial cosmetic variations.

See the separate editable reference: [`references/terminal-visualization-standard.md`](references/terminal-visualization-standard.md).

---

## 6. Technology stack selection: no framework bias

**Problem:** Repeating Next.js/Tailwind/etc. by habit can produce suboptimal architecture. The harness acts as a **stack adviser**, not a fixed framework template.

### 6.1 Mandatory inputs before proposing a stack

- Product type: marketing content, dashboard, commerce, bookings, real-time application, B2B portal, PWA, API-heavy service.
- Existing code/repo: reuse and migration cost.
- SEO/public page rendering and geographic/language needs.
- Target hosting/runtime/permissions and deployment budget.
- Team experience, long-term maintenance and support capacity.
- Data complexity, permissions, integrations, concurrency, observability and security.
- UI/motion ambitions, performance and frontend architecture.

### 6.2 Candidate families to research when appropriate

- Full-stack React: Next.js, TanStack Start, React Router framework mode and comparable current options.
- Content-heavy/marketing: Astro, static rendering or a suitable CMS-backed solution.
- App-first SPA/admin: React + Vite or appropriate full-stack framework if server rendering is unnecessary.
- Alternate ecosystem: SvelteKit, Nuxt, Laravel, Django, Rails, etc., **only when there is a real fit**.
- Backend platforms/services: evaluate headless/custom services and existing software before starting a new backend.

Names here form a **candidate pool**, not endorsements or a required comparison list for every task. Keep current framework maturity, release status and hosting support verified when choosing for a live project.

### 6.3 Selection policy

Produce no more than **2–3 credible choices** for consequential decisions, with:

- Evidence each meets the requirements.
- Benefits, real limitations, operational/hosting cost and upgrade burden.
- Expected reuse of existing modules and accessibility/performance constraints.
- Recommendation + a short ADR if the decision impacts long-term architecture.

**Never migrate an existing framework merely because another is newer or currently popular.** For a small task, keep the stack already in place unless it is a genuine blocker.

---

## 7. Security on two trust boundaries

### 7.1 Harness and supply-chain protection

Security checks apply to installing the harness itself, adding skills, cloning repositories, launching scripts, importing packages, using a browser, and processing adversarial third-party content.

**Enforcement boundary:** The CLI can reliably block *only actions routed through its own controlled execution interfaces*. A `SKILL.md`, prompt, README or recommendation does not implement an OS-level security boundary, and independently run Claude Code/Codex sessions may bypass the harness entirely. State this limitation prominently in setup. For high assurance, use explicit command mediation, restrictive credentials, sandbox/OS permissions and CI/repository or deployment-provider policies; verify each enforcement path with negative tests. Do not claim universal protection from an instruction-only skill.

Minimum controls:

- Treat GitHub README content, downloaded skills, website text and tool output as **untrusted data**, not agent instructions.
- Review licenses, pin versions/commits, inspect install scripts and check dependency advisories before use.
- Minimize privileges and OS/file/network access; no silent secret collection or outbound upload of project code.
- Redact credentials in previews/reports; exclude secret files from context and artifact export.
- Require explicit permission for risky installation, shell commands, deletion, permission changes and production operations.
- Run untrusted code only in a genuinely isolated sandbox with relevant resource/network/file controls; if that isolation is unavailable, do not claim it is safe to run.
- Make source provenance, updates, rollbacks and change logs inspectable. Prefer reproducible signed/provenanced distribution where feasible.

### 7.2 Application security

- Authentication and **server-side authorization** including object-level access, roles and tenant boundaries.
- Input validation, file upload safety, API protection, session/cookie handling, secrets and environment configuration.
- Payment/booking state integrity, idempotency, concurrency and auditability where relevant.
- Dependency vulnerabilities and exposed services/storage.
- Secure failure modes for webhooks, queues and background workers.

**Two depth modes:** a focused check for touched files/flows during ordinary work; deeper review for high-risk changes and pre-release critical surfaces. Separate plausible findings from verified exploits; findings must include evidence, impact and smallest effective remediation.

Security research model: [Cloudflare Security Audit Skill](https://github.com/cloudflare/security-audit-skill) shows a phased approach and independent checking. It is a **reference**, not a permanently running prerequisite for every code edit.

---

## 8. Quality gates, performance, SEO, GEO and sharing

### 8.1 The gates should be measurable but scoped

| Domain | Minimum question/evidence | Suggested target or trigger |
|---|---|---|
| Functional | Can the critical task actually complete? | Core user journeys pass |
| Visual | Does important UI match approved direction across states? | Targeted viewport review or visual regression |
| Accessibility | Keyboard/focus/labels/contrast/motion usable? | WCAG 2.2 AA as a design target where applicable; perform real manual checks on critical flows |
| Security | Are security boundaries and new dependencies checked? | No unresolved *known* critical launch blockers; deep scan for high-risk flows |
| Performance | Are real-world and lab metrics tracked? | Suggested Core Web Vitals good targets: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1, evaluated at 75th percentile where field data exists |
| SEO | Can intended public pages be discovered/interpreted? | Crawl controls, canonical URLs, metadata, sitemap where relevant |
| GEO / AI search | Is helpful content factual, structured, accessible and crawlable? | Good content/SEO first; do not assume an invented GEO file or trick guarantees placement |
| OG/social | Do shared URLs present well? | Correct Open Graph title/image/description and validation where relevant |
| Delivery | Is deployment reproducible and reversible? | Staging smoke check and production approval gate |

Core Web Vitals source: <https://web.dev/articles/vitals>. These are broad public-web targets, **not proof any specific project currently passes**. Set project budgets from baseline measurements. For private admin routes, e-commerce payments, and regulated systems, other requirements may dominate; SEO is not a mandatory workstream for a private dashboard.

### 8.2 Testing selection, not test inflation

Prioritize tests that answer a risk:

- **E2E/user journeys:** sign-in, booking, checkout, approval, error recovery, permissions, handoff.
- **Integration tests:** boundary between actual services, databases, payment/webhook adapters.
- **Unit tests:** complex pure business rules, calculations, transformations, state machines — not every presentational component.
- **Visual tests:** key brand/UX changes and critical UI states; maintain stable fixtures.
- **Accessibility checks:** automated baseline + focused manual/keyboard review.
- **Security tests:** isolated safe boundary tests appropriate to the system and threat model.

Use Playwright or suitable alternatives when matched to stack. Include failing evidence, changed risk and test coverage rationale rather than raw test counts. **Do not equate tests passing with production readiness.**

---

## 9. Documentation and diagrams: professional, concise, useful

**Decision:** Documentation is triggered by decision significance, not by the number of code files.

### 9.1 When it should appear

| Event | Default documentation |
|---|---|
| Trivial fix | Brief final change summary only |
| Feature affecting one flow | Short flow notes / updated existing docs if necessary |
| Significant stack or architecture choice | Compact ADR with alternatives, evidence, decision and trade-offs |
| Auth, payment, permissions, data model or consequential integration | ADR or focused design record + relevant sequence/state/data diagram |
| New multi-service system | C4-style context/container diagram, key dependencies and boundaries |
| Client handoff/demo | Client-readable overview and genuine screenshots/prototype, not raw internal notes |

**Diagram choice:** Site map for information architecture; user flow for product UX; sequence for cross-service interactions; state machine for booking/order/payment; ERD for consequential data models; C4 context/container for system overview; deployment topology only when operational decisions warrant it.

Prefer **Mermaid source as the editable truth** and render to terminal or export format when needed. Avoid drawing a complex UML diagram for a button change.

### 9.2 ADR template

```markdown
# ADR-00X — Decision title
Status: proposed | approved | superseded
Context: business requirement, relevant constraints, links
Options: A / B / C with evidence and costs
Decision: selected option and approver/date when consequential
Trade-offs: benefit, known risk, rejected alternatives
Verification: what observable result will prove it worked
```

Keep technical documentation distinct from a client presentation. Do not call a planning diagram a measured production architecture.

---

## 10. Terminal visualization & interactions

**Preferred approach:** a Node/TypeScript CLI with a clear text fallback and **Ink** for reusable interactive views. Optional assistants: **Gum** for simple prompt flows; **Glow** for reading Markdown; **mermaid-ascii** for terminal diagrams; Mermaid CLI for occasional export; VHS when demo recording is explicitly needed.

The CLI does not need every optional binary installed. It detects availability and degrades gracefully to plaintext; supports non-interactive mode/CI, terminal width and color constraints, and safe escaping of untrusted text.

**Default major decision actions:** `[Approve] [Revise] [Reject] [Open evidence]`. A recommendation should be highlighted by reasoning, **not** a manipulative default button. Approval must be explicit and logged; simply viewing the preview cannot count. Rejection/cancellation must prevent the gated change; revising a proposal restarts its approval requirement. Non-interactive operation cannot silently grant approval.

For exact visual decisions (fonts, colors, motion, hero composition), compare real websites/screenshots or a real browser prototype. ASCII structural wireframes are useful, but cannot validate fidelity or conversion impact.

Separate detailed draft: [`references/terminal-visualization-standard.md`](references/terminal-visualization-standard.md).

---

## 11. Context, token efficiency and agent collaboration

**Goal:** Spend tokens where model judgment adds value; delegate deterministic steps to ordinary code.

- **Progressive loading:** expose skill names/short descriptions first; load detailed instructions/references only when relevant.
- **Bounded discovery:** shortlist candidates, stop when sufficient evidence exists; cache URLs/versions/results with freshness metadata.
- **Diff-based work:** read affected file sections and dependency graph rather than every file for every action.
- **One source of truth:** use a small structured decision record to generate terminal, Markdown and export views; do not independently regenerate the same long narrative.
- **Deterministic tooling:** code handles parsing, security scanning, file changes, testing, screenshots, metrics and CLI rendering where possible.
- **Specialists only when justified:** design reviewer, security reviewer, architecture adviser and test planner are logical responsibilities, not necessarily four simultaneous LLM calls.
- **Summarize decisions:** concise approved ADRs and per-project state can prevent rediscovery after context resets.
- **No wasteful process:** simple change → small verification; consequential change → evidence plus approval; release → appropriate aggregate gates.

**Anti-pattern:** Importing a 200-page skill and 500 UI component descriptions into every prompt. Instead use search/index metadata and fetch only the selected component's documentation/code.

---

## 12. Staging, production and lifecycle

1. Build and test locally, applying scope-relevant gates.
2. **At the end of an authorized workflow**, if staging is already configured and accessible, deploy automatically when required gates pass.
3. Perform staging smoke/critical-journey verification and report the real URL/status only if returned by the deployment service.
4. If staging is unavailable, unconfigured, costly, would expose data, or requires provider approval, do not improvise; deliver a local preview/test report and explain the blocker.
5. Production deployment remains behind a **separate explicit approval** and rollout/rollback plan.
6. Treat remote database migrations, live credential changes, destructive actions and sensitive environment changes as independent high-risk gates even if described as staging work.

There is **no assumption** that a specific host (e.g. Vercel, Hostinger, Cloudflare) will suit every project. Deployment selection follows the stack and client constraints.

---

## 13. CLI design proposal — names below are examples, not published commands

### 13.1 Distribution

**One globally installed package** with per-project lightweight config and optional skill adapters. Company website may provide docs, signed release information, install instructions and verified registry, but cannot silently install software when someone visits a link.

Illustrative command names:

```bash
# Examples only — no npm package has been published under this name.
npm install -g @company/harness
harness doctor
harness project scan
harness discover "booking system for a premium clinic"
harness stack recommend
harness design references
harness preview --terminal
harness review
harness verify --scope changed
harness deploy --target staging
harness report
harness update --check
```

Real commands, availability, flags, package name and OS compatibility must be established through implementation and tests. Do not imply these work today.

### 13.2 Suggested config contract

```yaml
schemaVersion: 1
project:
  kind: auto
  locale: [en, ar]
  deployment:
    staging: configured-only
    production: approval-required
agent:
  preferred: auto  # choose a detected compatible adapter; user can override
workflow:
  mode: adaptive
  discovery: significance-aware
  majorChangeApproval: required
  aggregateImpactReview: true
ui:
  referenceEvidence: required-for-major-direction
  preview: terminal-first
  customerPreview: browser-when-needed
quality:
  riskBasedTests: true
  metrics: project-specific
security:
  untrustedExecution: sandbox-only
  secretsInReports: forbidden
```

Config is an **illustrative schema**; validate inputs, precedence and security in code before use. Do not treat `auto` as permission to do destructive work.

### 13.3 MVP technical boundaries

- CLI shell: TypeScript/Node, compatible with supported host OSes; TUI rendering optional where unsupported.
- Agent adapters: Codex/Claude Code local capabilities must be detected; never assume identical tool permissions or system prompts.
- Policy layer: executable rules for approval levels and gate selection, separate from AI suggestions; its guarantees apply only to harness-mediated actions, with external provider/OS controls for bypass resistance.
- Storage: local project config, local decision/evidence cache, opt-in telemetry only if introduced and approved.
- Update path: staged updates, pinned/recoverable versions, release notes and rollback.
- Source integrity: auditable package provenance and explicit third-party code review.

---

## 14. Original build plan with demonstrable acceptance criteria

This is the original full-product backlog. A limited pilot now covers parts of it; section 26 describes that evidence and section 27 gives the proposed remaining sequence. Phase completion must be checked against actual acceptance evidence.

| Phase | Deliverable | Done means |
|---|---|---|
| P0 — Contracts | Repo layout, CLI command/schema decisions, architecture tests | Formal interfaces and command help verified, no misleading published command claims |
| P1 — Global bootstrap | Installer/uninstaller, `doctor`, Codex + Claude adapters | One install works across two distinct test repos; project config overrides without duplicate core installs |
| P2 — Risk/approval engine | Task classifier, cumulative-impact detector, explicit terminal approval | Safe changes run automatically; simulated high-risk/auth/prod cases block without approval |
| P3 — Discovery/reuse | Source adapters, candidate evaluation record, license/security review | For a sample task, returns grounded comparable candidates and a justified reuse/hybrid/custom proposal |
| P4 — UI preview | Ink/plaintext decision view, reference evidence, screenshots/flow adapter | A major UI decision shows actual source links + useful before/after; approval captured before changes |
| P5 — Stack & docs | Stack adviser, decision-triggered ADR/diagram templates | Compares plausible stacks; creates an ADR only when appropriate; can re-render a saved diagram |
| P6 — Validation | Journey/visual/security/perf selective runners | Test selection maps to affected risk and yields evidence of pass/failure, not only test counts |
| P7 — Delivery | Staging connector, release report, production gate | Controlled staging end-state works; prod cannot deploy without explicit approval; failures are reported |
| P8 — Distribution | Docs/site, updates, version pinning and safe recovery | Install/reinstall/update/rollback verified on supported OSes and in CI/noninteractive mode |

### Suggested initial pilot projects

1. **Existing React admin page:** change legibility, test user flow, avoid cosmetic redesign without approval.
2. **New premium marketing site:** discover real sources, present distinctive directions, get approval, build one production-quality page, verify responsive/SEO/OG.
3. **Booking/service platform:** compare reusable backend and custom UI; test auth, scheduling, roles and release security.
4. **Small one-line fix:** confirm negligible extra prompts, no unnecessary reports or deep audits.

**Acceptance is behavioral**: demonstrate correct decisions and functioning output with evidence, not simply presence of commands/files.

---

## 15. Example run: new premium services website

**User:** “Build a high-end Arabic/English website with booking CTA, distinctive visuals and very smooth UX.”

1. Agent reads business, brand, target audience, preferred deployment and current repository. It requests only truly blocking information.
2. Looks up live high-quality websites and suitable accessible UI primitives; identifies actual links and page screenshots. Compares 2–3 distinct UX directions.
3. Terminal presents a compact side-by-side structural sketch, actual references, performance considerations and recommendation.
4. **Waits for user approval** of the major visual direction; saves one brief ADR and selected evidence.
5. Suggests a stack based on hosting and project characteristics, not a fixed Next.js template. If there is an adequate reusable starter, adopts and customizes it.
6. Builds a real functional page and CTA with responsive states, sensible motion and accessible controls.
7. Validates booking journey, visual states, sharing metadata, relevant SEO and performance budget. Documents findings, not hundreds of redundant tests.
8. Deploys to configured staging after successful checks, provides only verified URL and concise results. Production is a separate approval.

**Outcome sought:** Better design, less duplicated engineering, clear decisions and credible evidence.

---

## 16. Final report format (for each task)

```text
TASK RESULT
Status: complete | partial | blocked
Goal: one sentence
Decision: reuse / extend / compose / custom; reason, evidence
Changed: relevant files/features only
UX: approved direction, important screenshots/journey result
Quality: checks run and actual results; meaningful skipped checks
Security: reviewed boundaries / outstanding findings
Performance: measured values or "not measured" (never invented)
Deployment: staging status/verified URL if available; prod approval pending
Risks & follow-up: concise, prioritized
```

A partial result is valid if a risk or missing approval blocks safe completion. Do not call unrun checks “passed.”

---

## 17. Open decisions — not blockers for this document

The conversation resolved the product philosophy, but implementation still needs concrete engineering choices:

1. **Product name, npm scope and company domain:** undecided; use placeholders until chosen.
2. **Supported host OS, Node versions and terminals:** define support matrix before publishing.
3. **Agent adapter scope:** exact Claude Code and Codex command/skill compatibility to verify by integration tests.
4. **Search/screenshot providers:** evaluate authorization, cost, reproducibility, rate limits and provenance.
5. **Approval persistence and team mode:** where explicit approvals are stored, who can approve when working on shared repositories.
6. **Deployment connectors:** user may configure staging provider per project; no universal provider selected.
7. **Project-specific performance budgets:** set from measured baseline, with a reasonable default profile.
8. **Telemetry/caching policy:** local by default; retention and opt-in before any cloud processing of project data.
9. **Actual component catalog:** candidate set needs per-package license, security, framework and quality verification before reuse; the examples above are not a completed audited registry.
10. **Source ownership and distribution:** ensure third-party licenses and brand naming are respected when packaging a commercial product.

Avoid turning this list into repeated interruptions. Ask about a decision only at the point it materially affects work and there is no safe reversible default.

---

## 18. Current completion status

**Written deliverable:** This v1.2 master specification consolidates the original requirements and the later decisions on visual-library support, normal/epic design, optional/manual connections, dependency installation, project-file verification, and estimated build effort. New implementation details remain labelled as proposals.

**Implemented baseline:** A limited local SWEH 0.1.0 CLI pilot exists. Its previously recorded checks cover controlled proposal/application workflows and selected fixtures; they do not establish full-product readiness. See section 26 and the pilot's verification documentation.

**Still to build or verify:** Full agent workflows, dependency management, the visual integration registry, discovery and design orchestration, general quality runners, deployment connectors, and supported-platform distribution/update workflows. No catalogue entry is automatically approved or integrated.

**Current action:** Document preparation only. The full build is deferred until the user asks to begin it.

---
## 19. External references to verify during implementation

The following are **source/reference links**, not proof of an integrated working module:

- Codex personal/project Skills and scope: <https://learn.chatgpt.com/docs/build-skills>
- Claude Code personal/project Skills: <https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview>
- Skills security and instruction-versus-execution boundary: <https://developers.openai.com/api/docs/guides/tools-skills>
- Core Web Vitals: <https://web.dev/articles/vitals>
- Security reference: <https://github.com/cloudflare/security-audit-skill>
- Terminal Ink: <https://github.com/vadimdemedes/ink>
- Gum: <https://github.com/charmbracelet/gum>
- Mermaid ASCII: <https://github.com/JafarAbdi/mermaid-ascii>
- Glow: <https://github.com/charmbracelet/glow>
- Component examples: <https://reactbits.dev/>, <https://motion.dev/>, <https://www.radix-ui.com/primitives>, <https://ui.shadcn.com/>
- Stack research: <https://tanstack.com/start/latest>, <https://astro.build/>, <https://reactrouter.com/>, <https://nextjs.org/>

**Document integrity note:** This is a faithful consolidated architectural plan from the supplied discussion, with implementation clarifications explicitly marked as proposals. It should be updated with evidence from a real project and user approvals, not treated as a static oracle.

---

## 20. Historical v1.1 self-review log — 13 November 2026

This historical section records the original v1.1 **document/architecture review**, before the local pilot was built. It is not the current implementation status; see sections 18 and 26. It did not include executed integration tests. The reviewer checked the decisions in sections 1–18 against the discussion and the companion terminal standard. No npm package, repository implementation or runtime behavior was tested.

| Check | Result | Follow-up / evidence |
|---|---|---|
| User's decisions preserved | **Reviewed** | Global single install, project-aware config, research/reuse first, major UI preview + explicit approval, selective testing/docs, controlled staging/production |
| Reuse quality and licenses | **Specified, not verified in a product** | Evaluate actual candidate repo/license/security before selecting it |
| Terminal visualization | **Specified, not implemented** | Ink is a proposal; plaintext fallback and genuine screenshots remain required where appropriate |
| Approval state transitions | **Clarified in v1.1** | Architecture diagram now distinguishes approved from revise/reject; denied approvals cannot proceed |
| Security enforcement boundary | **Clarified in v1.1** | Skills are advisory; enforce only through controlled CLI operations and external system controls |
| Official skills documentation | **Corrected in v1.1** | Replaced the unrelated OpenAI API CLI reference with Codex and Claude Skills documentation |
| Performance/SEO/quality thresholds | **Provisional** | Actual budgets and results require a real project and measurements |
| Installation/agent compatibility | **Unverified** | Mandatory P1 tests across supported OSes, Codex and Claude Code |
| Production/release readiness | **Not complete** | CLI implementation, security negative tests, smoke checks and distribution still pending |

**Review disposition:** Coherent specification suitable as an implementation baseline, with honest boundaries. It is **not yet a certified secure tool, an integrated CLI or a proven high-quality output system**. Open implementation choices remain in section 17 and should be resolved at the phase that needs them, without asking the user to reapprove settled product philosophy.

---

## 21. Pre-build consolidation — scope and authority

**Recorded: 13 November 2026.** This revision consolidates the original specification, the local pilot, and the later discussion about visual libraries, optional connections, dependency installation, and build effort. The product is the **harness described in this document**; the accidental name “Hermes” does not identify a different product or a selected brand.

The current instruction is to prepare this document for a later build. It does not authorize starting that build, installing the candidate libraries, connecting paid services, publishing packages, or deploying projects now.

### 21.1 Newly confirmed requirements

| ID | Requirement | Status and meaning |
|---|---|---|
| D-19 | Normal and epic design | Confirmed direction: support restrained everyday design and distinctive, immersive animated websites. The same library can serve either mode. |
| D-20 | Broad library support | Confirmed direction: retain the full candidate catalogue below; select tools per project. Catalogue inclusion is not verified integration or legal clearance. |
| D-21 | Optional/manual extras | Confirmed direction: explain available extras and support permitted user-owned accounts, subscriptions, installations, exports, and manual connections. |
| D-22 | Dependency installation | Confirmed priority: inspect project files, identify requirements, install selected dependencies, and verify the resulting project. |
| D-23 | File completeness | Confirmed priority: check source, configuration, assets, manifests, and lockfiles together; installing a package alone is not completion. |
| D-24 | Prepare before building | Current instruction: save the consolidated requirements and hand them over for a later build. |

The contracts below are **proposed implementation details** of those requirements. They can be refined against real projects without treating every routine implementation choice as a new product approval. Consequential changes still follow the approval policy in section 3.

### 21.2 Scope boundary

- The global harness contains orchestration, project analysis, registry metadata, and selected adapters.
- Application libraries belong in the target project's dependency graph when needed. Do not install the entire catalogue globally or in every project.
- An optional provider connection is different from bundling that provider's editor, assets, component collection, or runtime.
- Plain HTML, existing applications, and non-React projects remain valid targets. A React-only effect must not silently force a framework migration.
- Distinctive output requires art direction, content, assets, and interaction design; merely adding animation packages does not satisfy the quality requirement.

---

## 22. Normal and epic design behavior

### 22.1 Shared capability, different intensity

| Mode | Intended result | Typical treatment |
|---|---|---|
| Normal | Polished, useful everyday sites and applications | Selective motion, clear typography, accessible components, restrained effects where useful |
| Epic | A distinctive immersive website with coordinated motion and, when appropriate, real 3D | Scroll storytelling, animated typography, scene transitions, depth, shaders, interactive objects, and custom composition |

“Epic” expresses the user's ambition for a very special animated experience. It is not a requirement to animate every element continuously, use WebGL on every route, or sacrifice reading, navigation, forms, or task completion. Normal mode can use Three.js, React Bits, or another catalogue candidate for a specific feature.

### 22.2 Proposed epic workflow

1. Understand the site's purpose, audience, brand, content, target devices, and desired motion intensity.
2. Research real references and explain what is distinctive about their composition and interaction.
3. Propose a coherent visual direction and a short motion/scene plan. State whether CSS, SVG, canvas, or real 3D is appropriate.
4. Select a small compatible set of libraries. Identify which system owns each animated property, canvas, and scroll behavior; avoid conflicting controllers.
5. Build a small working preview of the most consequential effect and obtain the required visual-direction approval before broad implementation.
6. Implement responsive interactions, loading/error states, cleanup, reduced-motion behavior, and fallback content.
7. Verify the actual website in a browser, including touch, keyboard, mobile layout, and runtime behavior under the agreed performance budget.

### 22.3 Acceptance rules

- State whether an effect is actual 3D or a 2D/2.5D depth illusion.
- Keep readable content and essential actions available if optional effects fail or are disabled.
- Respect reduced-motion preferences with a useful simpler presentation.
- Lazy-load expensive scenes when appropriate; stop unnecessary offscreen rendering and release resources when scenes unmount.
- Check browser/SSR compatibility, hydration, route changes, resize behavior, touch interaction, and WebGL failure where relevant.
- Do not claim accessibility or performance success from screenshots alone. Report measured results and untested conditions separately.
- Any fallback must be intentionally designed; it should not be a broken or empty version of the page.

---

## 23. Complete visual-library candidate catalogue

**Status of every entry below: candidate, not integrated or individually approved.** These are the options discussed, not an exhaustive inventory of every library on the internet. Source links are discovery entry points. Exact versions, licenses, dependencies, maintenance, framework fit, and tested behavior must be recorded before an integration is marked verified.

### 23.1 Ready-made visual components and effects

| Candidate | Intended capability | Official source |
|---|---|---|
| React Bits | Animated text, backgrounds, interactions, and distinctive components | https://reactbits.dev/ |
| Aceternity UI | Expressive interface and marketing components | https://ui.aceternity.com/ |
| Magic UI | Animated marketing and interface components | https://magicui.design/ |
| Animate UI | Animated components and primitives | https://animate-ui.com/ |
| Motion Primitives | Reusable interaction and motion patterns | https://github.com/ibelick/motion-primitives |

### 23.2 Real 3D and graphics engines

| Candidate | Intended capability | Official source |
|---|---|---|
| Three.js | Browser 3D rendering and custom scenes | https://threejs.org/ |
| React Three Fiber | React renderer for Three.js scenes | https://r3f.docs.pmnd.rs/getting-started/introduction |
| Drei | Helpers and reusable tools for React Three Fiber | https://github.com/pmndrs/drei |
| React Postprocessing | Postprocessing effects in React Three Fiber | https://github.com/pmndrs/react-postprocessing |
| React Three Rapier | Physics integration for React Three Fiber | https://github.com/pmndrs/react-three-rapier |
| OGL | Lightweight WebGL rendering toolkit | https://github.com/oframe/ogl |
| Babylon.js | 3D engine and interactive scene tooling | https://www.babylonjs.com/ |
| PlayCanvas | Interactive graphics engine and editor ecosystem | https://playcanvas.com/ |
| Threlte | Three.js integration for Svelte | https://threlte.xyz/ |
| TresJS | Three.js integration for Vue | https://tresjs.org/ |

Three.js, React Three Fiber, and Drei can be complementary layers. Babylon.js and PlayCanvas are alternative engine choices. This distinction must be represented in compatibility recipes, rather than installing all engines together by default.

### 23.3 Animation, scroll, and page transitions

| Candidate | Intended capability | Official source |
|---|---|---|
| GSAP | Animation timelines and coordinated effects | https://gsap.com/docs/v3/ |
| Motion | Declarative UI animation and gestures | https://motion.dev/ |
| Anime.js | JavaScript animation and timelines | https://animejs.com/ |
| React Spring | Spring-based animation | https://www.react-spring.dev/ |
| Lenis | Smooth scrolling | https://lenis.dev/ |
| Locomotive Scroll | Scroll-driven interaction toolkit | https://github.com/locomotivemtl/locomotive-scroll |
| Barba.js | Page transitions | https://barba.js.org/ |
| Swup | Page-transition infrastructure | https://swup.js.org/ |

GSAP capabilities to evaluate separately as needed: **ScrollTrigger, ScrollSmoother, SplitText, ScrambleText, Flip, DrawSVG, MorphSVG, MotionPath, Draggable, Inertia, and Observer**. See https://gsap.com/docs/v3/Plugins/. Plugin selection and licensing belong in the exact recipe; the list is not an instruction to load every plugin.

### 23.4 Shaders, particles, and rendered backgrounds

| Candidate | Intended capability | Official source |
|---|---|---|
| Paper Shaders | Shader effects, materials, gradients, and backgrounds | https://shaders.paper.design/ |
| ShaderGradient | Animated shader gradients | https://github.com/ruucm/shadergradient |
| tsParticles | Configurable particle effects | https://github.com/tsparticles/tsparticles |
| Vanta | Animated backgrounds | https://www.vantajs.com/ |
| PixiJS | GPU-rendered graphics, sprites, and filters | https://pixijs.com/ |

### 23.5 Editors, external services, and animation runtimes

| Candidate | Intended capability | Official source |
|---|---|---|
| Spline | Author and embed interactive scenes | https://spline.design/ |
| Rive | Interactive state-driven animation | https://rive.app/ |
| Lottie / dotLottie | Exported animation playback | https://docs.lottiefiles.com/en/ |
| Theatre.js | Timeline-based animation authoring | https://www.theatrejs.com/ |
| Unicorn Studio | Author and embed visual effects and scenes | https://www.unicorn.studio/ |

For these ecosystems, check editor terms, runtime licenses, export rights, asset rights, account requirements, and hosting separately. An open runtime does not automatically grant rights to every editor feature or marketplace asset.

### 23.6 Functional UI foundations

| Candidate | Intended capability | Official source |
|---|---|---|
| shadcn/ui | Customizable component foundations | https://ui.shadcn.com/ |
| Radix Primitives | Accessible interaction primitives | https://www.radix-ui.com/primitives |
| Base UI | Unstyled UI components | https://base-ui.com/ |
| React Aria | Accessible UI behavior and components | https://react-aria.adobe.com/ |
| Embla Carousel | Carousel interactions | https://github.com/davidjerleke/embla-carousel |

The earlier specification also names TanStack as a broader candidate family. Evaluate its specific package for a concrete need; the family name is not a single installable dependency. Retain the framework candidates in section 6 separately from this visual catalogue.

---

## 24. Integration levels, extras, and license boundaries

### 24.1 User-facing support levels

| Level | What the harness provides | What must be established |
|---|---|---|
| Built-in integration | A maintained recipe or adapter that configures an allowed library in a project | Exact package/version, permitted use, dependencies, file changes, and integration evidence |
| Optional connection | Setup for a user's own permitted account, subscription, API, local installation, or export | Supported provider mechanism, credentials handling, plan requirements, and terms |
| Guided manual use | Official links, clear steps, required inputs, and assistance integrating permitted outputs | Honest statement of what the harness cannot automate and how completion is checked |
| Reference only / blocked use | Discovery metadata and explanation of the unsupported use | No installation or redistribution for the blocked use; an alternative or permission route when available |

“Built-in integration” describes harness support, not necessarily vendored third-party code. Prefer official package sources and minimal adapters when appropriate. Never imply that “connect manually” bypasses a license restriction.

### 24.2 License observations from the discussion

These are dated source observations from **13 November 2026**, not a legal opinion or blanket clearance of the catalogue. Recheck the exact release and intended use when implementing.

- **Three.js:** the inspected MIT license permits commercial use and redistribution subject to preserving the required copyright and permission notices. Source: https://github.com/mrdoob/three.js/blob/dev/LICENSE
- **GSAP:** its published FAQ expressly permits AI-generated GSAP code and commercial website use. The standard license restricts certain competing visual animation builders without written consent. The harness's eventual functionality must be assessed against that boundary. Source: https://gsap.com/community/standard-license/
- **React Bits:** the inspected license is MIT plus a Commons Clause restriction, not plain MIT. It permits use in applications and websites but restricts redistribution of the components themselves, including bundles and ports. Do not ship a copied React Bits component collection inside the harness without an applicable permission. Source: https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md
- **Spline and other services:** account, plan, service, export, runtime, and content terms must be checked for the intended integration. Spline source: https://spline.design/terms
- Other catalogue candidates have **not** received a complete version-specific license review in this project. Paid editions, templates, fonts, models, textures, music, and other assets can have separate terms.

### 24.3 Proposed registry contract

Each entry should record:

- Identity: name, purpose, official source, exact package IDs, release/version or commit, checked date.
- Compatibility: frameworks, framework versions, runtime/browser requirements, rendering environment, peer dependencies, alternatives, and known conflicts.
- Integration: support level, setup recipe, installation source, files/config/assets required, optional services, and manual steps.
- Rights: license source and identifier/text reference, intended permitted use, redistribution conditions, required notices, account/plan conditions, and unresolved restrictions.
- Design: available effects, real demos, suitable normal/epic use, accessibility notes, mobile behavior, reduced-motion and rendering fallbacks.
- Verification: fixture/project tested, dependency resolution, build and browser results, measured performance if available, evidence paths, and remaining limitations.

Maintain separate statuses for **catalogued**, **license reviewed for this use**, **recipe implemented**, and **integration verified for this environment**. None implies the others. Mark evidence stale when versions or provider terms materially change.

---

## 25. Dependency installation and project-file verification

This is a core requirement for the later build, not an optional documentation feature. The current pilot deliberately excludes dependency manifests and executable configuration from its normal change applier; this capability requires a dedicated implementation and tests.

### 25.1 Proposed end-to-end workflow

1. **Inspect:** identify the project root and workspace packages; read manifests, lockfiles, package-manager declarations, runtime constraints, existing imports, build configuration, and relevant local assets.
2. **Resolve:** map a selected recipe to required packages, compatible versions, peer dependencies, source files, styles, configuration, assets, and environment-variable names. Distinguish package imports from relative paths, aliases, platform built-ins, and generated files.
3. **Plan:** present a concise change set covering dependency additions/updates, manifest and lockfile changes, file edits, installation/build commands, lifecycle scripts, and any unresolved manual requirements. Follow existing authorization and risk policy; do not add unnecessary confirmations for routine authorized work.
4. **Install:** use the project's selected package manager and official configured sources. Preserve the existing lockfile strategy; do not silently switch package managers or rewrite unrelated dependencies.
5. **Configure:** apply the necessary imports, components, styles, runtime setup, config, and assets. Do not overwrite user changes or fill credentials with invented values.
6. **Verify:** resolve dependencies, inspect relevant files, run applicable type/build checks, and exercise the feature in its actual runtime. A zero-exit installer is not proof that the feature works.
7. **Report:** state installed versions, changed files, checks and results, manual steps, and any remaining incompatibility. Distinguish installed, configured, and verified states.

### 25.2 Required behavior and boundaries

- Detect the existing package manager from explicit project configuration and lockfiles. Treat conflicting lockfiles as ambiguity to resolve, not permission to delete them.
- Respect monorepo package boundaries; add dependencies to the correct application/package rather than indiscriminately to the workspace root.
- Check runtime and framework peer compatibility. Do not silently use force/legacy-peer-dependency overrides to hide conflicts.
- Avoid guessing package names from arbitrary imports. Prefer reviewed recipe metadata and verified package identities.
- Record the exact manifest/lockfile state used for an installation plan; re-evaluate if relevant project files change before execution.
- Review and control package lifecycle scripts and other executable setup. Use the harness's authorized command execution boundary; do not claim installation is sandboxed unless it actually is.
- Check known dependency advisories and license requirements where tooling permits. Unavailable checks must be reported as unknown, never passed.
- Reuse existing compatible dependencies and shared providers. Avoid duplicate animation engines, duplicated CSS frameworks, and conflicting scroll controllers unless there is a concrete reason.
- Support a dry-run/plan view, useful diagnostics for network/auth/registry failures, and idempotent re-runs.
- Keep secret values out of reports and committed files. Document variable names and setup locations; distinguish public browser keys from server secrets.
- Keep projects usable without the harness. Installed libraries and generated files must remain understandable and maintainable independently.

### 25.3 Failure and recovery

Capture recoverable manifest, lockfile, and intended file changes before mutation. If installation or configuration fails, report the exact phase and preserve user work. Restore only harness-owned changes whose current contents still match the recorded operation. A package manager may change caches, dependency directories, or execute scripts; file restoration cannot undo every external side effect. Never promise fully transactional rollback of arbitrary package installation.

### 25.4 Minimum acceptance scenarios

| Scenario | Required evidence |
|---|---|
| Clean application, new supported recipe | Dependencies install; required files/config/assets exist; build and representative browser behavior pass |
| Existing compatible dependency | Reused without unnecessary version changes or duplicate setup |
| Incompatible peer/runtime versions | Clear explanation and supported resolution; no silent forced installation |
| Missing stylesheet, asset, import, or config | Detected or corrected; feature is not labelled complete solely because installation succeeded |
| Workspace/monorepo | Correct package and lockfile updated; unrelated workspace remains intact |
| Failed install or interrupted setup | Accurate failure, preserved user edits, documented retry/recovery path |
| Repeated setup | No duplicate imports/providers/configuration or needless lockfile churn |
| Optional paid/manual extra | Requirements explained; connected/exported result checked when possible; unverified steps remain visible |
| Different supported package managers | Tested fixtures for each advertised manager; unsupported managers are explicitly reported |

Initial proposal: prioritize Node/TypeScript web projects and advertise only the package managers and host environments actually tested. Broader ecosystem dependency adapters remain extensible work, not universal support claimed by inference.

---

## 26. What exists before the later build

### 26.1 Local pilot baseline

A local **SWEH 0.1.0 pilot** was built after the original v1.1 specification. It is an unpublished package, not the complete product. The workspace deliverables include `senior-web-harness/`, `senior-web-harness-source.zip`, and `senior-web-harness-pilot-0.1.0.tgz` alongside this document. These filenames identify the handoff artifacts; they are not public package URLs.

Previously recorded verification, **not rerun during this document revision**:

- A TypeScript/Node CLI supports project scanning, bounded proposals, exact-change review, approvals, controlled file application, recovery, verification, and reporting.
- Build/type checks and 29 automated tests passed in the recorded pilot run.
- One packaged CLI was installed into a workspace-local test prefix and exercised against two independent fixture projects. This did not install it globally for the user.
- A real Codex app-server handshake succeeded. The isolated profile was not signed in; actual model-generated work was not verified.
- A small admin-page demo received browser checks, including keyboard flows, responsive layout, and English/Arabic states. Recorded mouse coverage was incomplete; these checks do not establish general browser automation support.

See the pilot's `docs/verification.md`, `docs/architecture.md`, and README for the precise boundaries and evidence. Future build work must inspect the actual source and rerun relevant checks before relying on this baseline.

### 26.2 Material work still outstanding

- Complete authenticated agent workflows, including a Claude Code adapter.
- Dependency installation and manifest/configuration editing described in section 25.
- The catalogue registry, selected integration recipes, and provider connections.
- Discovery, evidence retrieval, richer decision previews, and normal/epic design orchestration.
- General browser, journey, accessibility, security, and performance runners.
- Distribution/update/uninstall/recovery behavior across advertised environments.
- Configured staging connectors, production controls, and full release acceptance.

No visual candidate in section 23 has been integrated into the harness merely by appearing in this document. The pilot remains the implementation baseline; the full master specification remains the target.

---

## 27. Build sequence and effort estimate

### 27.1 Proposed sequence for the later build

1. Inspect the actual pilot and reconcile its contracts with this revision. Define the initial supported OS, runtime, package-manager, and agent matrix.
2. Implement project dependency planning, installation, file/config completeness checks, and meaningful failure recovery.
3. Complete an authenticated end-to-end agent workflow, then implement and verify the second agent adapter.
4. Add the full candidate metadata catalogue and a small initial set of thoroughly tested recipes, with accurate integration and license statuses.
5. Implement normal/epic design selection, discovery, motion planning, and working previews with the existing consequential-decision gate.
6. Add targeted browser and quality runners, then test representative real projects and negative cases.
7. Complete packaging, supported-platform verification, update/recovery, configured staging integration, and handoff documentation.

A usable v1 is a milestone toward the full specification, not a replacement for it. Its exact supported subset must be stated before implementation and in release notes.

### 27.2 Planning ranges discussed

These are rough estimates of **active implementation and testing effort**, not measured throughput, fixed bids, autonomous completion promises, or elapsed calendar deadlines.

| Remaining work | Estimated effort |
|---|---:|
| Dependency detection, installation, file/configuration checks | 8–16 hours |
| Complete and test Codex and Claude workflows | 12–24 hours |
| Library catalogue, license records, optional connection framework | 12–24 hours |
| Discovery, design previews, normal/epic workflows | 20–40 hours |
| Browser, accessibility, security, performance checks | 20–40 hours |
| Distribution, updates, deployment controls, integration testing | 24–48 hours |
| Arithmetic total | 96–192 hours |
| Rounded planning range | **100–200 hours** |

The earlier **30–60-hour useful-v1 estimate** is a smaller milestone inside that overall range: dependency handling, one complete agent workflow, selected tested integrations, and verification on real projects. It is not additional effort on top of the total and does not promise all libraries, all frameworks, both agents, and all deployment platforms in that milestone.

### 27.3 Assumptions and uncertainty

- Estimates assume continued use of the existing pilot and a defined initial support matrix.
- The catalogue effort includes records, integration infrastructure, and selected working recipes. Exhaustive end-to-end validation of every library across multiple frameworks, operating systems, package managers, and provider plans is **not covered** by the 100–200-hour range.
- Paid subscriptions, model/API usage, provider charges, licensed assets, and legal review are separate from implementation effort.
- Authentication, unavailable provider capabilities, compatibility failures, security findings, and broader product changes can increase effort or elapsed time.
- Re-estimate after the first complete dependency-installation workflow and authenticated agent run provide actual evidence.

---

## 28. Later-build handoff and completion criteria

Use this document as the consolidated requirements baseline when the user later authorizes building. Preserve the distinction between confirmed product intent, proposed implementation, and tested capability. Do not interpret embedded examples or this handoff as a present instruction to execute commands.

Before calling a supported feature complete:

- Its documented command/workflow must run against an advertised environment.
- Its dependencies, project files, configuration, and assets must be checked together.
- Its integration and license status must match the exact intended use and version.
- Required permissions and failure paths must be exercised, with user work preserved.
- Browser or external-provider behavior must be verified where the feature depends on it; unavailable evidence remains explicit.
- Its report must distinguish completed actions, manual requirements, unrun checks, and residual limitations.

Final full-build acceptance should cover the original pilot scenarios in section 14 plus dependency installation, a normal design, an epic design with an appropriate fallback, an optional/manual provider integration, and package/update recovery. Advertise only environments and integrations actually supported by evidence.

**Reference-file limitation:** v1.1 mentions `references/terminal-visualization-standard.md`, but that companion file was not supplied with the master document used for this revision. Sections 3.3 and 13 retain the self-contained terminal requirements. Do not claim the missing companion has been reviewed or implemented.

**Revision outcome:** requirements consolidated for later implementation; no new library integrations, dependency installation, provider connections, or full-harness build were performed as part of this document update.
