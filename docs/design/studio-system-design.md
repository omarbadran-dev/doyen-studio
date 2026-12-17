# Doyen Studio: system design

Draft 0.6, 2026-12-11. **The app is not usable yet.** Evidence behind the choices is in the
[research](../research/README.md). [The look](#the-look) is built.

## What it is

An AI harness for design and web development: for web developers first, and useful to designers,
agencies and anyone who needs a website. It feels like Claude Code, with more around it. It runs the
AI you choose, uses Doyen to check the work, and finishes the job, from the first conversation to a
live site. It asks before anything costs money, leaves your computer or cannot be undone.

Mainly a desktop app for Windows, macOS and Linux. The same app also runs in a browser.

## Decided

- **Studio will be open source** (2026-12-10). The repository stays private until the first version
  is finished. Before it goes public, check its whole history for keys and private data.
- **The look** (2026-12-11): the Workshop layout in the logo's own colours, ivory, ink and
  vermilion, instead of the black and gold first picked. See [The look](#the-look).

## Six rules

1. **As simple as any app.** Download, sign in, start. No terminal, no config files.
2. **One next action.** Every screen answers "what do I do now?"
3. **Approve before spending.** No building tokens until the client has picked a direction.
4. **A reason with every choice.** References, libraries and model switches record why.
5. **Cheapest model that passes.** A check decides, not hope.
6. **Files are the truth.** Plain Markdown and JSON in the project folder: Git-friendly, readable in
   Obsidian, usable without the app.

## Getting started

1. Download one installer and open it.
2. Choose what powers it: one button or one pasted key.
3. Choose how to begin:
   - **Open a folder.** Any web project you already have. Ask for what you want, as in Claude Code.
   - **New client project.** The guided journey below.

Anything else the app needs, it installs itself after asking.

## Connecting an AI

| You have | You do | Behind it | The catch |
| --- | --- | --- | --- |
| A ChatGPT plan | press **Sign in with ChatGPT** | Codex app-server | [Offered to open-source, locally run apps](https://developers.openai.com/siwc/token-sharing-open-source); a paid or hosted app applies to OpenAI first. That page does not say whether the repository must be public yet. |
| A Claude plan | sign in to Claude Code, if you have not already | your own Claude Code | Allowed with conditions, with one question still open ([below](#claude-code-on-the-users-own-computer)). |
| A Claude API key | paste it | your own Claude Code, in its bare mode | Max, Ultra and Team plans [include monthly API credits](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan). |
| A Google account with Antigravity | sign in to Antigravity's CLI | your own Antigravity CLI | Its terms [allow another interface over it](https://antigravity.google/terms). |
| A GitHub Copilot plan | sign in with GitHub | your own Copilot CLI, through its [ACP server](https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server) | GitHub calls it a public preview that may change. |
| A model on your computer | nothing: Ollama and LM Studio are found automatically | Studio, over each one's OpenAI-compatible address | It answers, but cannot change files. Speed and quality depend on your hardware. |
| Any other AI | paste its address and key, press **Test** | the same | It answers, but cannot change files. |

In the chat, Claude Code runs in its bare mode: it never reads a Claude plan's login and runs no
hooks. That mode also leaves plugins' skills out of what Claude is told, so Studio adds them itself:
Doyen's session rules and list of skills when Doyen is installed, and
[Ponytail](https://github.com/DietrichGebert/ponytail)'s rules when it is switched on in Settings.

### Claude Code on the user's own computer

May an app we distribute run the Claude Code already installed there, where the user is signed in
with their own Claude account? Checked 2026-12-10 against Anthropic's pages. This is our reading,
not legal advice.

**Yes, with conditions, when it runs as Claude Code itself. Behind Studio's own screens it is not
clearly allowed.**

The [legal page for Claude Code](https://code.claude.com/docs/en/legal-and-compliance) lets a
product run Claude Code ("Can customers offer Claude Code in their products?"), and says its sign-in
limits do not stop a user signing in to the unmodified Claude Code with their own subscription,
including where another company's platform hosts it.

The conditions:

- We agree to Anthropic's [Commercial Terms](https://www.anthropic.com/legal/commercial-terms).
- Claude Code runs as Anthropic publishes it, unmodified, with none of its sign-in methods removed or
  restricted, API keys included.
- No Claude login of our own. We never collect, store or pass on a login or session token; signing in
  happens in Anthropic's own flow.
- We never pay for, resell or sit between the usage. Anthropic bills each user directly.
- We may say in plain text that Studio runs Claude Code. No Claude or Anthropic names or logos in our
  name or logo, and nothing that suggests they endorse us.

Still open:

- The page's examples are hosted platforms. It does not mention an app that drives Claude Code
  (`claude -p`) behind screens of its own. The [Agent SDK page](https://code.claude.com/docs/en/agent-sdk/overview)
  says third-party products may not offer claude.ai login or rate limits without approval, which
  could be read to cover that.
- The Commercial Terms (D.4) forbid using Anthropic's services to build a competing product. A coding
  app with its own interface might be seen as one.
- The [Usage Policy](https://www.anthropic.com/legal/aup) bans services that route requests through
  consumer subscriptions by unauthorised means. So taking the user's token and calling Claude
  ourselves is ruled out.

**Decided (2026-12-15):** no question goes to Anthropic. A Claude plan works only through Claude
Code shown as itself, in a terminal panel inside Studio, the case their wording covers most clearly.
Studio's own screens use an API key. See [Claude: what Studio does](#claude-what-studio-does-decided-2026-12-15).

## How Studio connects to an AI

The setup (asked for 2026-12-10):

- Each provider's own CLI (Claude Code, Codex, Antigravity and others) runs **unmodified in a real
  terminal** inside Studio, signed in by the user with their own account.
- Every session says which CLI it is, and **Show terminal** opens that CLI on the same conversation at
  any time.
- Studio's chat sends what you type to that CLI and shows the replies in our own design, so you can
  drive from either one. It does this through the interface each provider offers to apps, where
  there is one, and not by reading the terminal screen.
- The chat is our own design, not a copy of Claude's: **Run** and **Pause**, a microphone, and files
  attached by their path, as Claude Code does.
- The whole project is run from this one window.

### What each provider allows

Checked 2026-12-10 and 2026-12-11, read again 2026-12-17 with nothing changed (Copilot's ACP server is still a public preview; OpenAI's plan sign-in for open-source apps asks for a per-user OAuth client and a stable, opaque host id). This is our reading, not legal advice. Omar decided on 2026-12-15 that no lawyer review is
needed before launch; read the terms again before every release. **A mode is switched on only where the provider's written terms, or their written
reply to us, clearly allow it.**

| Provider | Their CLI in our terminal | Our own chat | What Studio does |
| --- | --- | --- | --- |
| Google (Antigravity) | Allowed, unmodified | **Allowed.** The [terms](https://antigravity.google/terms) permit "wrapping it with a third-party user interface" through its supported interfaces, and headless mode. | Chat through the Agent Client Protocol or headless mode, plus the terminal. |
| OpenAI (Codex) | Open source (Apache-2.0); nothing in the terms forbids it | **Allowed through [app-server](https://learn.chatgpt.com/docs/app-server)**, made for "a deep integration inside your own product". [Plan sign-in](https://developers.openai.com/siwc/token-sharing-open-source) is for open-source, locally run apps. Not by reading the screen: the [terms](https://openai.com/policies/row-terms-of-use/) ban extracting output by program. | Chat through app-server, plus the terminal. |
| GitHub (Copilot) | Allowed: the [licence](https://github.com/github/copilot-cli/blob/main/LICENSE.md) lets an app run and ship it unmodified | **Allowed through the [Copilot SDK](https://github.com/microsoft/copilot-sdk/blob/main/docs/auth/authenticate.md)**, which is made for apps that sign users in and use their own subscription. Copilot CLI also documents an [ACP server](https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server) for other front ends (public preview). | Chat through the ACP server, plus the terminal. |
| Anthropic (Claude Code) | Allowed, with [conditions](#claude-code-on-the-users-own-computer) | **Not clearly allowed** | Claude plan: terminal only. Our chat: API key. |
| Any other | not checked | not checked | Off until checked. |
| Local models (Ollama, LM Studio) | no account involved | no account involved | On. Each model's licence still applies. |

**Fallback order:** the provider's own documented way for apps → their CLI in the terminal only → an
API key → not offered.

**Rules that keep us on the safe side**

- Never modify a CLI, read a login file or token meant for the CLI, or intercept its traffic.
  Google's terms name this: its sign-in is never used outside Antigravity itself.
- Never use a subscription CLI as a bare model behind our own agent.
- Only what the user typed or approved is sent to a subscription account. Studio's own automation
  (model router, queued tasks) uses API keys or local models.
- One account, one person. In a team, nobody's request runs on someone else's AI; all four providers
  forbid sharing.
- Terms change: read them again before every release.

**Technical note (Claude Code).** Its official [hooks](https://code.claude.com/docs/en/hooks) give an
app each final reply (`Stop` → `last_assistant_message`). The official way to push a message into a
running session, [channels](https://code.claude.com/docs/en/channels), is a research preview; an app
of ours could use it only with a development flag, so we do not depend on it.

### Claude: what Studio does (decided 2026-12-15)

Omar decided not to write to Anthropic. Studio stays inside what the
[Claude Code legal page](https://code.claude.com/docs/en/legal-and-compliance) already allows:

- **Terminal:** each user runs their own unmodified Claude Code in a terminal inside Studio and signs
  in with their own Claude account through Anthropic's own flow. Studio never sees their credentials.
- **Studio's own chat:** works with the user's own Anthropic API key only. It never drives the
  terminal's Claude Code or routes anything through a Pro, Max or Ultra plan.
- **Name and logo:** Studio may say, in plain text, that it runs Claude Code. It shows no Anthropic
  or Claude logo, which would need written permission.

## Also in version 1

Added 2026-12-10 and 2026-12-11. All of this ships in version 1, not later.

- **One app.** A chat with a model switcher; no need to open Claude, Codex or anything else.
- **Several sessions at once, across AIs.** An animated map shows which are running and which one you
  are on, and switches between them. Each session works in its own Git worktree so they do not
  overwrite each other.
- **Project dashboard** you can rearrange: tasks finishing live, the progress bar, and a strip of
  connected services (Claude, GitHub, others). A company's logo appears only where its brand rules
  allow it, otherwise its name; Anthropic's needs written permission.
  What each service's own brand page says, read on 2026-12-16 (#174), is under "Service logos" below.
- **No Studio account:** you connect your own. **Usage alerts** for tokens used in Studio, the Claude
  plan's 5-hour and weekly limits (from Claude Code's
  [status line](https://code.claude.com/docs/en/statusline), Pro, Max and Ultra), and ChatGPT limits
  (Codex app-server, `account/rateLimits/read`).
  How it works (#97): Studio opens Claude Code in a terminal with `--settings`, which makes Studio
  its status line. Studio notes `rate_limits` from what Claude Code gives the status line, then
  prints the person's own status line from `~/.claude/settings.json` if they have one, or a short
  line (`5h 42% · week 12%`). A project's own status line is not run. Codex chats ask
  `account/rateLimits/read` once and hear `account/rateLimits/updated`. The side panel shows each
  window, and a note pops up once when a window passes 80% and once when it is used up. No login
  file is read.
- **Design:** Arabic first, English essential, more languages after. Premium and animated: an animated
  logo built on the Knowing Eye, and loading and connecting animations. Motion calms down when the
  system asks for reduced motion.
- **Previews** from open-source parts, working offline: the site in a built-in browser view; the
  project's files; code (Monaco, MIT); PDF (PDF.js, Apache-2.0); Word (docx-preview, Apache-2.0);
  spreadsheets (Univer, Apache-2.0); slides (pptx-preview, ISC); Markdown and diagrams (MIT); 3D
  models (model-viewer, Apache-2.0). The terminal is xterm.js (MIT).
  - **How it works (#98):** two parts changed from this list so that nothing leaves the computer.
    Univer reads `.xlsx` only through its paid server import, so Studio reads the workbook's cells
    itself (`frontend/src/xlsx.ts`, with JSZip) and shows them as a table; CSV and TSV too.
    model-viewer fetches its decoders from a CDN by default, so 3D uses three.js (already in the app)
    with its glTF, STL and OBJ loaders; a `.gltf` file's buffers and pictures are put inside it by
    the Go side, and parts outside the project or on the web are dropped. PDF.js gets its fonts,
    character maps and decoders from `pdfjs/` in the app, and draws letters as shapes because
    WebKitGTK spaced them wrongly. Each viewer loads only when its kind of file opens. Draco and
    KTX2 compressed models are not read yet. The Site view opens only `localhost`, `127.0.0.1` and
    `[::1]`, in a frame that cannot reach the app.
- **Easy 3D components** to drop in: Three.js with React Three Fiber (MIT).
  - **How it works (#99):** Files has a "3D pieces" gallery with three pieces Doyen wrote itself
    (MIT, in `frontend/src/kit3d`): a floating shape, a field of points and a wave. Each preview
    can be shown moving, still or as a picture. "Add to the site" finds the project's React site
    (`site/`, the project folder, or a first-level folder), refuses one without React 18 or newer,
    and copies the piece with its two shared files into `src/components/doyen-3d` as TypeScript, or
    as JavaScript where the site has no `tsconfig.json`. A file the person changed is never
    overwritten. Studio shows the import, the line to paste and the install command for the site's
    own package manager; it does not install anything itself. Each piece turns itself still when
    the system asks for reduced motion and into a picture when there is no WebGL, data saving is
    on, or the device is small. The JavaScript copies come from `npm run kit3d`, and a test checks
    they match.
- **[Team work without a server](#team-work-without-a-server):** invite by link or QR code.
- **[Palestine](#palestine)** ribbon and dua, and **[Made in Egypt](#made-in-egypt)**.
- **[Sonnet first](#model-router):** Opus only for the work that needs it.

## Team work, without a server

Peer-to-peer and local-first: everyone has the whole project on their own computer.

- **Invite by link or QR code.** No account and no GitHub. The owner approves each new device.
- **Sync:** tasks, progress and documents merge by themselves with
  [Yjs](https://github.com/yjs/yjs) (MIT), also after working offline. Other files copy from device to
  device; if two people changed one file offline, both versions are kept.
- **Private:** encrypted from device to device. The key travels inside the invite, never to a server.
- **Roles:** each person gets one or more, such as design, PDFs, meetings or build, and sees their
  tasks. Each person's AI works only on that person's tasks, with their own account, on their own
  computer.
- **Git:** for those who use GitHub, Studio commits underneath and pushes with their OK. Others never
  see Git.

**How devices find each other**, the lightest way found:

| Where they are | How | What has to run |
| --- | --- | --- |
| Same network | they find each other directly (mDNS) | nothing; works without internet |
| Anywhere else | [go-libp2p](https://github.com/libp2p/go-libp2p) (MIT) connects them directly; a [relay](https://libp2p.io/docs/circuit-relay/) introduces them, and carries the encrypted data only if a direct link fails | one small relay of ours; anyone can run their own |
| A team already on Tailscale | over their Tailscale network | nothing new |

Not the default: Tailscale needs an account for every person
([free for up to six](https://tailscale.com/blog/pricing-v4)). [iroh](https://docs.iroh.computer/about/faq)
is very good at this, but has no official Go version and its
[free relays](https://docs.iroh.computer/concepts/relays) are meant for testing.

## Palestine

On by default. **One switch in Settings turns all of this off.**

- A small Palestine flag ribbon in a corner of the app, with a short note: «ادعوا لأهلنا في فلسطين»,
  "Please make dua for Palestine."
- A light line of dua when a task or a project finishes. It sits beside the result and blocks nothing.
- A short dua on the loading screen, a different one each time. For example:
  - «اللهم احفظ أهل فلسطين», "O Allah, protect the people of Palestine."
  - «اللهم أطعم جائعهم وآمن خائفهم», "O Allah, feed their hungry and make their fearful safe."
  - «اللهم اشفِ جرحاهم وارحم شهداءهم», "O Allah, heal their wounded and have mercy on their martyrs."
  - «اللهم كن لهم عونًا ونصيرًا», "O Allah, be their helper and their support."

## Made in Egypt

- On the About page and in Settings: **«صُنع بفخر في مصر», "Proudly made in Egypt"**, by Omar Badran,
  an Egyptian developer.
- Egyptian touches, used lightly: the *mashrabiya* lattice of old Cairo on loading and empty screens,
  a lotus as the "finished" mark, a nod to the Eye of Horus in the animated logo, and Egyptian Arabic
  in the encouragement («تسلم إيدك»).

## The journey of a project

```mermaid
flowchart LR
  A[1 Offer] --> B[2 Meeting]
  B --> C[3 Research]
  C --> D[4 Report PDF]
  D --> E[5 Quotation PDF]
  E -->|accepted and paid| F[6 Design direction]
  F -->|client picks| G[7 System design]
  G --> H[8 Build]
  H --> I[9 Check and launch]
  I --> J[10 Marketing]
```

| Stage | What happens | Your gate | Built from | Leaves behind |
| --- | --- | --- | --- | --- |
| 1 Offer | client and request written down | start | | `offer.md` |
| 2 Meeting | record, transcribe on your machine, extract requirements | confirm the requirement list | whisper.cpp | `meeting/transcript.md`, `requirements.md` |
| 3 Research | references per requirement, each with why it beats the others | keep or drop | `doyen refs`, web search | `references/` |
| 4 Report | findings and where we would start | send it | HTML → PDF | `documents/report.pdf` |
| 5 Quotation | free or priced; totals computed in code | send; later mark accepted and paid | HTML → PDF | `documents/quotation.pdf` |
| 6 Design direction | two or three directions with real components and images | the client's pick | `doyen catalog`, image generation, logo skill | `direction.md` |
| 7 System design | pages, components, data, hosting, in one document | approve it; create a GitHub repo or not | `doyen adr` | `documents/design.md` |
| 8 Build | design system → front end → back end → content, previewed after each | each part | agent runner, site kit, Agentation | `site/` |
| 9 Check and launch | automatic checks, human check issues, deploy, connect the domain, hand over | launch | `doyen check`, `doyen audit`, `doyen release` | live site, release record, handover document |
| 10 Marketing | posts drafted and scheduled | each post | Zernio | `marketing/` |

Built for stage 2 (#65): the Meeting card asks you to tell everyone they are being recorded
before the record button works, records in eight-minute parts (the next starts before the last
stops), turns each part into text on the computer with whisper.cpp, adds it to
`meeting/transcript.md` with its time and drops the sound. A copied prompt asks a session to
write `requirements.md` from the transcript, each requirement with the words it came from.

Built for stage 3 (#66): the References card keeps one card per site: why it beats the others,
and keep or drop. A kept card needs its reason. `doyen refs` takes the screenshots and reads the
fonts, colours and motion into `references/captures/`; the card shows the phone screenshot and
those facts as data. The cards are in `references/cards.json`, and `references/cards.md` lists
them for the person and the AI.

Built for stage 6 (#70): the Directions card shows two or three directions, each a folder under
`directions/` with `direction.json` (name, idea, fonts, colours), `index.html` with real components
and images, and screenshots. A copied prompt asks a session to make them. "The client chose this"
writes `direction.md` with the pick, what the client said and what was not chosen; the stage's
gate needs it, so the build never starts before the client picks.

Built for stage 7 (#71): the System design card starts `documents/design.md` from headings
(pages, components, data, hosting, decisions) and never replaces it, and a copied prompt asks a
session to fill it. The card also asks where the code is kept: on this computer (`git init` in
`site/`) or a private GitHub repository (`gh repo create --private`, nothing pushed). The choice
is saved in `project.json`; the gate needs both.

Built for stage 8 (#72): the Build card runs the site's `npm run dev` on a free port on
127.0.0.1 and shows the page in a frame, with Reload and Stop; the server ends when Studio closes.
It waits for `site/node_modules` and shows the dev server's last lines when it fails. In the frame,
the site kit's Agentation toolbar hands its notes to Studio with `postMessage` (only from that
frame and its address); Studio keeps them in `notes/preview-notes.md` and sends them to the open
chat, or copies them. Outside Studio the toolbar still uses the agentation-mcp endpoint.

Built for stage 9 (#75): the Launch card opens `doyen release staging` or `production` in a
terminal, so the person answers doyen there and sees what the deploy prints; Studio never deploys
by itself. It lists doyen's release records for the site. "Check the domain" saves the domain,
looks it up and opens it over HTTPS, and says what is missing (DNS, certificate, an error page).
`documents/handover.md` starts with the address, where the code is and the last release, under
headings for the accounts the client owns, editing, problems and support, with no passwords. The
stage's gate needs the site live on its domain and the handover document.

Built for #77: the Pictures card (on stage 6) makes four pictures from one description with FLUX.2
klein 4B on Workers AI, on the person's own Cloudflare account (account ID in Studio's settings, the
API token in the system's password store or `CLOUDFLARE_API_TOKEN`). Each has its own seed; the
drafts and what made them are kept in `images/drafts/`. The one kept is copied into `images/` and
recorded in `images/images.json` with prompt, seed and model. The card says what four pictures
cost of the free day before they are made.

Built for #78: the Banners card (under Pictures) puts a headline and a second line over a kept
picture. The picture model never draws the words; they are real text in an RTL page set in the
direction's font, and the browser turns that page into a PNG (square 1080, story 1080x1920, wide
1200x628) over the same local DevTools connection that prints PDFs. The page and the PNG go in
`banners/`, and `banners/banners.json` keeps each banner so it can be changed and made again.

Built for #79: the Logo card (stage 6) points Claude, in a terminal session, at logo-design-skill
(`logo-design@logo-design-skill`, MIT), which Studio only detects and never installs. The card
copies the request, opens Claude, and shows what lands in `logo/` (SVGs, favicons, guidelines). It
reminds the person to search the trademark register (EGIPA in Egypt, WIPO's Global Brand Database)
and keeps their own note of where and what they found in `logo/trademark.json`.

Built for #80: the Promo video card (stage 10) gathers the site's design tokens (the CSS custom
properties and font in `site/src/index.css`, and the chosen direction's colours and fonts) into
`marketing/video/tokens.css`, then copies a request and opens Claude, which makes the video with the
HyperFrames plugin (Apache-2.0) and renders the MP4 on the computer. Studio detects the plugin, Node
and FFmpeg but installs none of them, and lists the MP4s under `marketing/video/`.

Built for #82: the assistant's look is a setting (`look` in settings.json): a name, four colours,
one accessory (glasses, cap or flower) and, optionally, its own 12 by 12 pixels. With no pixels it
is the falcon. The person can also describe it: Studio sends a drawing request to the open chat,
reads the JSON drawing out of the reply, checks every row, and shows it beside the editor. Nothing
changes until they press Keep.

Built for stages 4 and 5 (#67, #68): the stage card holds the papers. The report is written in
`documents/report.md` and printed in Arabic or English; the quotation is edited on the card
(items, currency, tax, free, note) with its sums in hundredths, saved in `documents/quotation.json`
and printed. Studio prints with the Chrome or Edge already on the computer, over the browser's
DevTools connection (local only, scripts off, a profile of its own); without one, the page is still
written to open and print by hand. The quotation's deal is marked sent, accepted and paid, one step
at a time with its date, and stage 5 is approved only once the client accepted and paid, or accepted
free work. Studio only records the deal: it never sends anything or takes money.

Every gate has a switch: **ask me** (default) or **continue automatically**. Sending, publishing,
paying and production releases are always "ask me".

A project is **finished** when the site is live on the client's domain, the checks pass and the
client has the handover document.

## The look

Chosen 2026-12-11 from three options, then recoloured the same day: the logo's own colours instead
of black and gold. Warm and calm, like a good workshop, and nobody should think they opened another
chat app. [Screenshots of the app](../assets/studio/README.md); the first mockups are in
[`studio/mockup/looks`](../../studio/mockup/looks/README.md).

| Screen | Look |
| --- | --- |
| Work, the main screen | **Workshop**, like Claude Code: sessions and the journey on one side, the conversation in the middle, progress and the next step on the other. Being in control comes first. |
| Loading | the eye with a touch of the Eye of Horus, the mashrabiya and a changing dua |
| Starting a new project | **Simple**: one box and one next step |
| Merge tree | the project's Git history as a tree: its branches, merges and tags |
| Following progress | **Nile**: the stages along a river, the sessions as boats. A supporting view, never the work screen. Built (#44) as the River look of Journey, beside the Line: open sessions sail near the current stage and open when clicked; the choice is remembered. |

| Colour | Light | Dark | Used for |
| --- | --- | --- | --- |
| Paper | `#fbf6ee` | `#1c1a18` | background |
| Rail | `#f3eadc` | `#161412` | side bar |
| Surface | `#fffdf9` | `#25221f` | boxes |
| Lines | `#e8ddcb` | `#37322c` | borders |
| Ink | `#1d1a17` | `#f7f0e4` | text and the eye |
| Quiet ink | `#6e6359` | `#b7ab9c` | secondary text |
| Vermilion | `#c8391a` | `#f0603a` | main buttons, the current stage, what is running |
| Terminal | `#1c1916` | `#1c1916` | terminals stay dark in both |

The dark theme follows the computer's setting, or you pick it. Arabic uses IBM Plex Sans Arabic
where it is installed; English headings use Georgia. Nothing is downloaded.

**Motion is as smooth as the loading screen, everywhere:** things arrive one after another, about
0.7 seconds each, easing out (`cubic-bezier(.2,.8,.2,1)`), and nothing jumps. It stops when the
system asks for reduced motion.

## The screen

Claude Code's way of working, with ours around it:

- **Journey** (side): the ten stages, the current one lit.
- **Now** (centre): the conversation, with every action shown as it happens and approvals in place.
  The single next action stays on top, with what it will cost in tokens before you press it.
  Tabs: work, journey, files, merge tree and map, then preview, changes and tasks.
- **Message box:** the model picker and the microphone are always there.
- **Status** (side): the progress ring, the model working now and why, its context and token use.
- **The assistant:** a small pixel character that shows what is happening.

## The assistant

A pixel character of our own, not a copy of Claude's or anyone else's.

- It shows the work: reading, thinking, writing code, testing, waiting for you, done.
- You can change its colours, shape, accessories and name, or switch it off.
- Or describe it ("a falcon with a green scarf") and the AI draws it. You see it before keeping it.
- It is a small file of pixels, so it can be shared.

## Encouragement

Quiet notes at natural pauses (a stage approved, a long run finished), never over an approval or
while you type. They use your real numbers: "Three hours today and five tasks done. Great work."

You choose how often they appear, or turn them off. Your work time stays on your computer. The dua
notes are under [Palestine](#palestine).

## Skills

A skill teaches the AI to do one job well. Studio gets skills from **npm**.

- Each skill pack is an npm package. Studio says when a new version is out and updates it in one click.
- You see what changed first, can stay on a version, and can go back.
- A skill is instructions your AI will follow, so nothing new installs by itself.

## Architecture

```mermaid
flowchart TB
  subgraph APP["Doyen Studio (Wails v3): desktop window or browser"]
    UI["Interface (React)<br/>conversation · journey · approvals · assistant · preview"]
    subgraph CORE["Core (Go)"]
      J[Journey engine<br/>stages and gates]
      R[Model router]
      X[Agent runner<br/>terminals and sessions]
      S[Skills manager]
      P[Progress]
      T[Team sync]
      C[Connectors]
    end
    UI <--> CORE
  end
  J --> F[(Project folder<br/>Markdown and JSON)]
  J --> D[Doyen CLI<br/>checks, references, release]
  R --> X
  X --> CC[Claude Code<br/>in a terminal, or in chat with a key]
  X --> CX[Codex app-server]
  X --> AG[Antigravity CLI]
  X --> CP[Copilot CLI]
  X --> OC[OpenCode, and any<br/>OpenAI-compatible model]
  T <--> PEER[Teammates' computers<br/>direct, encrypted]
  S --> NPM[npm]
  P --> GH[GitHub issues and pull requests]
  C --> WH[whisper.cpp]
  C --> IM[Image generation]
  C --> PDF[Chromium to PDF]
  C --> ZN[Zernio]
  UI --> PV[Preview: the site's dev server<br/>with Agentation]
```

| Part | Does |
| --- | --- |
| Journey engine | holds the stage of each project and refuses to pass a gate without its approval |
| Agent runner | starts an agent for one task, streams its activity, records model, tokens and result |
| Model router | picks the model, moves up when a check fails, logs why |
| Skills manager | installs and updates skill packs from npm, with your approval |
| Progress | turns GitHub issues and pull requests into the ring |
| Team sync | finds teammates' computers and merges tasks, files and progress |
| Connectors | transcription, images, PDF, social posts; each can be switched off |

## Model router

**Sonnet does most of the work. Opus only for a task that truly needs it.**

| Lane | When | Claude | Codex | Your own |
| --- | --- | --- | --- | --- |
| Light | summaries, translations, small edits | Haiku 5.5 | GPT-6 Luna | Qwen3.5-9B, local |
| **Standard, the default** | almost everything: design, building, fixes | Sonnet 5.5 | GPT-6.2 Sol | DeepSeek-V4.1-Flash |
| Heavy | architecture, security, or a task Standard failed twice | Opus 5.5 | GPT-6.2 Astra | |
| Top, off by default | the hardest work, if your plan has it | Fable 5.2 | | |

1. A task starts on Standard, or on Light if it is a small job.
2. `doyen check` judges the result. Fail twice → one lane up.
   Built (#73): after you see the check's commands, "Run it, and check after each part" runs
   them each time the AI finishes a part and shows the result in the chat. If the commands change,
   Studio stops checking on its own and says so, until you agree to the new ones.
3. You can switch from the message box at any moment, pin a model, set a token budget, or turn
   automatic switching off. Switching keeps your place: the project's memory is in its files.
4. Every switch shows on screen: from, to, why.

### Better results from a medium model

The goal: Sonnet inside Studio gives better work than a top model used on its own. Studio helps it:

- plan first, in small tasks that each say what "done" means;
- hand it the right material: real references, the design tokens, only the files it needs;
- load the skill for the job;
- check the result in a real browser at phone width, and send the failures back;
- have a fresh second pass review important work before you see it.

It is a goal until measured: run the same tasks on the benchmark with Sonnet in Studio and with Opus
alone, and claim it only if the numbers do.

## The progress ring

Every piece of work is a GitHub issue.

- Weight: `major` = 3, `check` (a person verifies) = 2, anything else = 1.
- Score: closed = 1; open with an open pull request that closes it = 0.5; otherwise 0.
- **Percent = round down (100 × sum of weight × score ÷ sum of weights).**

It reads 100% only when everything is closed, including every check. **Ready to launch** needs 100%
and a passing release check. The formula is one function:
[`studio/progress.mjs`](../../studio/progress.mjs).

## Project folder

```text
client-name/
  project.json      stage, gate settings, budget
  project.md        the home note: links to everything else
  offer.md
  meeting/          audio, transcript.md
  requirements.md
  references/       one file per reference: link, screenshot, why
  decisions.md      what was decided, and why
  documents/        report.pdf, quotation.pdf, design.md
  site/             the code, its own Git repository if you chose one
  runs/             one line per agent run: model, tokens, check result
```

The notes link to each other with `[[wikilinks]]`, so they work in Studio and in Obsidian.

## Safety and privacy

- Nothing is pushed, sent, published or deployed without your click.
- The app never moves money. You mark a payment as received.
- Keys live in the operating system's keychain, never in a project folder.
- Studio never handles a Claude account login: that happens inside Claude Code.
- A team's project goes only to the devices its owner approved, encrypted on the way.
- Doyen's guard hooks stay on for every agent run.
- No skill installs or updates without your OK.
- Client text never goes to a free model tier that trains on it.
- A meeting is recorded only after everyone has been told.

## Platforms

Windows, macOS and Linux from one code base (Wails v3, Go 1.26+), one installer each, with updates.
In a browser: Wails v3's [server build](https://v3.wails.io/guides/server-build) runs the same app as
a web server, without the tray icon and native file dialogs.

**Blocker:** Doyen itself does not fully work on Windows yet. Its installer links into
`~/.local/bin`, and its agent detection reads `/proc`. That comes first, and is being fixed.

## Build order

**Version 1 is phases 0 to 2.**

**Done:** [the look](#the-look), on every screen that works so far. **Next:** the chat and the AI
connections from phase 2.

| Phase | Result | A person checks |
| --- | --- | --- |
| 0 Foundations | Doyen merged to `main`, working on Windows | install on a clean Windows machine |
| 1 Shell | the window: open a project, see the journey and the ring; browser mode; Arabic and English; animations; Palestine and Made in Egypt | someone new finds the next action unaided |
| 2 Agents | terminal and chat for each AI, several sessions, dashboard, previews, 3D, team work, skills from npm, the assistant, installers | a new user goes from download to a first page unaided; two computers share a project |
| 3 Client documents | meeting → requirements → research → report and quotation | a real quotation is good enough to send |
| 4 Build | site kit, preview, click-to-comment, checks per part, deploy and hand over | one small real site goes live |
| 5 Media and marketing | images, logos, video, Zernio, customising the assistant | Arabic banner reads correctly |
| 6 Local model | measured on the benchmark | keep it only if the numbers say so |

## Not decided yet

1. Where the team relay runs, and who pays for it as teams grow.
2. Whether the client journey (phases 3 to 6) also belongs in version 1. It is not counted in it now.

Built for #95: the first chat on a project works in the project's own folder. Each chat that starts
while another one is open on the same project gets a Git worktree under Studio's home
(`worktrees/<project hash>/<chat id>-<time>`, branch `doyen/<chat id>-<time>`), when the project is a
Git repository with a commit; otherwise it shares the folder and says so in its history. The AI,
checks and the AI's own terminal run in the worktree; tokens and the budget stay with the project.
A worktree with no changes and no commits of its own is removed when its chat closes. The map shows
chats beside terminals, coloured by AI, with a ring on the one on screen.

Built for #100: the owner's Studio listens on one TCP port (kept between restarts, so a link keeps
working) while the project is shared. The invite link, `doyen://join#` and base64url JSON, carries
the project's name, the owner's computer name, its addresses and a 32-byte key; the QR code is the
same link. Every message is sealed with that key (NaCl secretbox), so a device without the invite
gets nothing, and the key lives in Studio's home, never in the project. A device the owner has not
approved waits until they press Let in (or ten minutes); then the project is copied, without
`.git`, `node_modules`, `dist` and files over 64 MB, into a new folder that opens on the joining
computer. Approved devices are remembered. Finding each other off the local network is #102's work.

Built for #101: each copy works offline, and Sync now on a teammate's computer brings both copies in
step through the owner's Studio, which re-shares on opening. Both sides compare file hashes with the
base, what both had after their last sync, kept per device in Studio's home with copies of the text
files. A file changed on one side goes to the other; a deletion goes too. A file changed on both is
merged three ways in Go: JSON key by key (lists whose items carry an `id`, `number` or `stage` merge
item by item, so tasks and stages from both survive), other text line by line. Where both changed
the same part, or the file is not text, the owner's version stays and the other is kept beside it as
`name (device).ext`, so nothing is lost. Yjs was weighed and set aside: the backend is Go, the files
are plain files that AIs and editors write directly, and a three-way merge over them needs no
runtime in the page. Once in, a device gets the members' key, so a new invite link does not lock it
out, and the port stays the same for the same reason. Sync goes through the owner, not between two
teammates directly.

Built for #102: a teammate reaches the owner at the invite's addresses, then wherever mDNS on the
local network says it is now (`_doyen-team._tcp`, answered with a room name, a hash of a key, so the
network learns neither the key nor whose project it is), then through a relay. That covers one
network with the internet off and a laptop whose address changed. For other networks, Studio uses
[go-libp2p](https://github.com/libp2p/go-libp2p). The owner writes a relay's address in the Team card
(a multiaddr ending in the relay's peer ID, as `cmd/doyen-relay` prints it), and new links carry it
with the owner's own peer ID, from a libp2p key kept per shared project in Studio's home. The owner's
Studio holds a reservation at that circuit relay (v2) and answers the `/doyen/team/1` stream; a
teammate meets it through the relay, and both try hole punching (DCUtR) for a direct line, waiting a
few seconds before settling for the relay. `cmd/doyen-relay` is a relay with no limit on time or
data, so a team whose routers cannot be punched through still works through it; it keeps its key in
a file, so its address stays the same. libp2p encrypts the connection, and every message on it is
sealed with the team's key as well, so the relay sees noise. A first version used a small relay of
our own; it was replaced with libp2p for hole punching and an open protocol. The relay still needs a
server both sides can reach, and public libp2p relays are too limited to carry a project. Tailscale
works with no setting: its addresses are among the ones the invite lists. A teammate who joined
before a relay was set still finds the owner on the same network, but needs a new link to use the
relay.

Built for #103: the team lives in the project as `team.json`, so every copy has it after a sync:
each person is a computer, named after it, with roles (design, PDFs and paper, meetings, build).
Sharing puts the owner and every approved computer on it; the owner gives roles in the Team card.
A task takes its role from a `role:…` label (or a `role` field in `tasks.json`) and goes to the
person it names, else the first person with that role, else the owner. The Tasks card names whose
each task is, and only the person's own tasks have Start, which opens a chat on that computer's
first connected AI and asks it to work on the task. Studio refuses to start someone else's task, so
one person's AI never works on another's tasks or spends their account.

Built for #104: Git stays underneath, on the computers whose copy has a repository with a remote,
usually the site's folder on GitHub. Team copies come without `.git`, so a teammate without GitHub
never sees Git. When a sync brings a teammate's files to a computer with Git, Studio records them in
a commit under that teammate's name (files outside the repository are left out); nothing is pushed
until the person presses Push to GitHub in the Team card, which records the rest of their work and
pushes. When someone else pushed first, Studio puts these commits on top of theirs; where both
changed the same lines it stops, leaves every file as it was, and says the merge needs a person. A
teammate with GitHub whose copy came without Git can join the project's repository from the Team
card: Studio fetches it and points the branch at it without changing a file, so their edits show as
work to push. Studio's commits skip the repository's commit hooks, and use the computer's own Git
name, or "Doyen Studio" where none is set.

## Service logos

Each service's own brand or press page, read on 2026-12-16 (#174), for one question: may Studio show
the service's logo next to its "connect" button in Connections? Until a logo is allowed and its
official file is in the repo, `ServiceMark` shows the service's initials on a colour of its own.

| Service        | What its page says                                                                                                                                                                                                                                                                                                                                                            | Studio shows                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Claude         | Anthropic's logo needs written permission (question 5 above).                                                                                                                                                                                                                                                                                                                 | Initials                                                       |
| Codex          | [OpenAI](https://openai.com/brand/): don't "use the logo without permission"; requests go to OpenAI's partner communications address on that page.                                                                                                                                                                                                                            | Initials                                                       |
| Antigravity    | [Google](https://partnermarketinghub.withgoogle.com/brands/google/branding-guidelines/how-to-show-googles-brand/): a Google product icon needs a Partner Marketing Hub account and an approval request.                                                                                                                                                                       | Initials                                                       |
| GitHub Copilot | [GitHub](https://brand.github.com/foundations/logo) allows "a permitted GitHub logo to inform others that your project integrates with GitHub", in black, white or grey, less prominent than ours. [Copilot's own page](https://brand.github.com/brand-identity/copilot), read on 2026-12-16, says Copilot has had no standalone logo since 2025 and is shown only in a "GitHub Copilot" lockup, and the mascot head was retired in early 2026. The logo page also says not to use GitHub's logos "without GitHub's prior written permission". | Initials, until GitHub gives written permission for the lockup |
| OpenCode       | [OpenCode](https://opencode.ai/brand): tools that work with OpenCode may say so only with its "Works with" or "Built with" badge, or a partner lockup with a × between the two logos, linked to its site.                                                                                                                                                                     | Initials; the badge would fit a credits line, not a button     |
| Ollama         | No brand or press page was found. Its name is a registered trademark of Ollama Inc.                                                                                                                                                                                                                                                                                           | Initials                                                       |
| LM Studio      | [LM Studio](https://lmstudio.ai/brand) grants use of its marks under its guidelines: "Use LM Studio logo when referring to LM Studio", only its own files, unchanged, without implying a partnership.                                                                                                                                                                         | Allowed. Initials until its official file is added             |

LM Studio's logo is allowed, but this cloud session's network does not reach lmstudio.ai, so its
official file could not be fetched. To add it: download the colour app icon from its brand page,
put it in `frontend/src/assets/services/`, and have `ServiceMark` show it, unchanged, for LM Studio.

The hosting choices in #75 need the same check before any of their logos is shown.
