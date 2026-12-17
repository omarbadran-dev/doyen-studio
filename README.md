<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/doyen-hero-static.png" />
    <img src="docs/assets/doyen-hero.gif" alt="Doyen: thoughtful engineering, measurable outcomes. Discover, decide, build, verify. Made in Egypt." width="820" />
  </picture>
</p>

<h3 align="center">AI coding you can follow, and work you can trust.</h3>

<p align="center">
  A plugin for <b>Claude Code</b> and <b>Codex</b>, and a <code>doyen</code> command for your terminal.<br />
  Your agent looks before it builds, asks before risky steps, and checks its work before it says “done”.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/doyen-studio"><img alt="npm" src="https://img.shields.io/npm/v/doyen-studio?style=flat-square&color=d9481f&label=npm" /></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-1f1d1a?style=flat-square" /></a>
  <img alt="Node.js 22.19 or later" src="https://img.shields.io/badge/node-%E2%89%A522.19-1f1d1a?style=flat-square" />
  <img alt="Works with Claude Code and Codex" src="https://img.shields.io/badge/works%20with-Claude%20Code%20%C2%B7%20Codex-1f1d1a?style=flat-square" />
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-changes-in-your-agent">How it works</a> ·
  <a href="#in-your-terminal">Commands</a> ·
  <a href="#doyen-studio">Doyen Studio</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  🇪🇬 Made in Egypt by <a href="https://github.com/omarbadran-dev">Omar</a> · 🇵🇸 In solidarity with Palestine
</p>

---

## Why Doyen

Coding agents are fast, but it is hard to see what they did, why, and whether it really works.
Doyen gives your agent the habits of a senior engineer and gives **you** a clear view of its work:

- 🔍 **It looks first.** Before a new page, feature or dependency, the agent checks what the
  project already has, so a one-line fix stays one line.
- ✋ **It asks before anything risky.** A new package, a push or deploy, a migration, an env file
  or a secret in client code stops and waits for your yes.
- ✅ **It proves the work.** Before the agent finishes, Doyen builds the site and checks it in a
  real browser at phone width. Problems send the agent back to fix them.
- 👀 **You can see it all.** Type `doyen` in your terminal for a live view of what your agents
  did, what waits for you, and what the checks found.

It works with the Claude Code or Codex you already use, signed in by you. Nothing is sent
anywhere new.

## Quick start

Requires **Node.js 22.19 or later**, git, and Chrome or Chromium.

```bash
npm install -g doyen-studio
doyen install claude codex   # adds the plugin to Claude Code and Codex
doyen doctor                 # checks that everything is in place
```

That's it. Open Claude Code or Codex in a project and work as usual.

> [!NOTE]
> Codex runs a plugin's hooks only after you trust them: open Codex and run `/hooks` once.
> `doyen uninstall` removes exactly what `install` added. Doyen never downloads a browser; set
> `DOYEN_CHROME` if yours is not on your `PATH`.

<details>
<summary><b>Install from source</b></summary>

```bash
git clone https://github.com/omarbadran-dev/doyen-studio.git
cd doyen-studio
plugin/bin/doyen install    # links `doyen` into ~/.local/bin and adds the plugin
doyen doctor
```

</details>

## What changes in your agent

| | Claude Code | Codex |
| --- | --- | --- |
| Short working rules at the start of each session (about 450 tokens) | ✓ | ✓ |
| A new dependency, push or deploy, a migration, an env file, a secret in client code | Asks you through Claude Code's own permission prompt | Stops; you approve that one action with `doyen approve <id>` |
| Before the agent finishes, its work is checked once; problems send it back | ✓ | ✓ |
| Skills that load when they are relevant | ✓ | ✓ |

### Skills

Nine skills load on their own when the work calls for them:

| Skill | When it loads |
| --- | --- |
| `doyen:plan` | Before work that adds a data model, API route, auth, payments, uploads, a third-party service, or touches more than a few files |
| `doyen:discover` | Before a new feature, page, component or integration, and before adding a dependency |
| `doyen:design` | Before a new page, a redesign, new motion, brand or visual polish, in English, Arabic or both |
| `doyen:design-comp` | Before a new screen when the FigCraft MCP tools are available; skipped otherwise |
| `doyen:build-tested` | When fixing a bug or changing logic where "it works" needs to be shown, not said |
| `doyen:secure-build` | When the work touches secrets, API keys, env files, auth, payments, webhooks, uploads, user input reaching a database or shell, an AI or third-party API, or a local service |
| `doyen:modern-css` | When choosing native CSS features or replacing legacy styling with browser-compatible CSS |
| `doyen:motion-asset` | For an animation or short video when the EffectCraft MCP tools are available; skipped otherwise |
| `doyen:handoff` | When finishing a task that changed a site or app, or when asked for a status, summary or handoff |

## In your terminal

Run `doyen` on its own for the live console. Everything else is one command away:

| Command | What it does |
| --- | --- |
| `doyen` | The live console: agent sessions, what waits for your approval, the latest checks and audits |
| `doyen check` | Builds and serves the site and checks a page at phone width: layout, tap targets, accessibility, Arabic, overlapping text, secrets |
| `doyen audit` | A full design audit: every page at 320, 390, 768 and 1440 px, scrolled screen by screen, reduced motion, scripts off, with an HTML report |
| `doyen refs <url>` | Real reference sites as evidence for a design choice: screens, scroll storyboard, fonts, colours, motion, weight |
| `doyen deps plan\|add\|verify` | Adds dependencies the project's own way, with licence, install scripts and overlap checked first |
| `doyen stack` | Compares two or three stacks for a new project and recommends one, with evidence |
| `doyen dashboard` | The same picture as the console, as a page in your browser |
| `doyen approve <id>` | For you only: approve one action an agent was stopped for |

`doyen --help` lists them all.

<details>
<summary><b>Project settings</b></summary>

A project can describe itself in `.doyen/project.json`, for example a monorepo:

```json
{
  "build": ["pnpm", "--filter", "@acme/web", "build"],
  "siteDir": "apps/web/out",
  "pages": ["/en/", "/ar/", "/en/book/", "/ar/book/"],
  "knownDrafts": ["+971 50 000 0000"],
  "approvedAssets": ["cdn.example.com", "https://fonts.gstatic.com"]
}
```

`approvedAssets` turns "nothing invented" into a check: every image, font, video and CSS `url()`
in the built site must be a file inside the site or come from one of those hosts.

Settings describe the project. They cannot switch a check off, approve anything or change how
strict the stop gate is; those belong to you (`DOYEN_GATE=off|report|once|twice`).

</details>

<details>
<summary><b>External tools Doyen runs</b></summary>

Doyen **never downloads and runs code at check time**: no `npx --yes`. Each external check runs
only a binary the project itself installed:

| Check | Binary used (in order) |
| --- | --- |
| DESIGN.md lint | `$DOYEN_DESIGN_MD_BIN`, then `node_modules/.bin/designmd` (or `design.md`) |
| impeccable detect | `$DOYEN_IMPECCABLE_BIN`, then `node_modules/.bin/impeccable` |

Pin the tool in the project's own `devDependencies` so its version is reviewed with the code. If
a binary is not installed, the check records **not measured**, never a fake pass. Both run with
telemetry off (`DO_NOT_TRACK=1`, `IMPECCABLE_NO_TELEMETRY=1`).

</details>

## Doyen Studio

**For anyone who wants their own space.** Doyen Studio is a desktop app that takes a client
project from the first meeting to a live website, with your own Claude Code, Codex and other AI
tools. Arabic first and English, light or dark.

> [!IMPORTANT]
> Doyen Studio is a **first public beta**. Expect rough edges, and tell us what you find.
>
> | System | Download from the [latest Studio release](../../releases) |
> | --- | --- |
> | **Windows** | `doyen-studio-…-windows-x64-setup.exe`. It installs for you alone, without asking for admin rights. |
> | **macOS** | `doyen-studio-…-macos.dmg`, for Apple silicon and Intel. |
> | **Linux** | `doyen-studio-…-linux-x86_64.AppImage`, or the `.deb` for Ubuntu and Debian. |
>
> The installers are not code-signed yet, so Windows SmartScreen and macOS may warn you the first
> time. On Windows choose **More info**, then **Run anyway**; on a Mac, right-click the app and
> choose **Open**. So far Studio has been tried on Windows; macOS and Linux are built the same way
> but not yet tried on a real computer. Studio tells you when a newer version is out.

<p align="center">
  <a href="docs/assets/doyen-launch.mp4">
    <img src="docs/assets/doyen-launch-poster.jpg" alt="Doyen Studio: every AI, one studio. A 33-second film. Click to play." width="860" />
  </a>
  <br />
  <sub>The film (click to play). Music: Mozart's <i>Marriage of Figaro</i> overture, a CC0 recording.
  Made with HyperFrames; its source is in <a href="video/launch/film">video/launch/film</a>.</sub>
</p>

<p align="center">
  <img src="docs/assets/studio/work.jpg" alt="Doyen Studio's work screen: a salon project's journey on one side, a choice of AI tools in the middle, and the project's progress on the other side" width="860" />
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/assets/studio/chat.jpg" alt="Studio's chat in Arabic: Claude asks before editing a file and shows the lines it would change" /></td>
    <td width="50%"><img src="docs/assets/studio/work-arabic-dark.jpg" alt="The work screen in Arabic, right-to-left, in the dark theme" /></td>
  </tr>
  <tr>
    <td align="center"><b>It asks first</b>: every step shows, and nothing changes a file without your yes</td>
    <td align="center"><b>Arabic first</b>, right-to-left, light or dark</td>
  </tr>
</table>

- **Every AI you use:** Claude, Codex, GitHub Copilot, OpenCode, and local models through Ollama
  or LM Studio, each in a chat or in its own unmodified terminal.
- **Ten stages, one next step:** from the offer and the quotation to design, launch and marketing.
  Nothing moves on without your yes.
- **Your files are the project:** plain Markdown and JSON in a folder that also opens in Obsidian,
  kept in Git with or without GitHub.
- **Teams without an account or a server:** invite by link or QR code, and sync on the same
  network or across networks.

[More screenshots](docs/assets/studio/README.md) · [The design](docs/design/studio-system-design.md) ·
[Build it](studio/app/README.md)

## Good to know

- **It is a set of tripwires, not a sandbox.** Hooks see only tool calls made through the agent,
  a command can be written in ways the guard does not recognise, and either agent can be started
  without the plugin.
- **Building runs the project's own scripts.** Doyen asks once per project, and again whenever a
  package script or the build command changes.
- **No program judges taste.** The checks find defects a program can prove. Whether a design is
  special enough stays your call, and a new visual direction is always put to you first.

## Project layout

| Path | What's inside |
| --- | --- |
| [plugin/](plugin/) | The plugin and the `doyen` command: checks, hooks, skills, Claude Code and Codex manifests |
| [studio/](studio/) | Doyen Studio, the desktop app (Go, Wails and React) |
| [bench/](bench/) | The test suite we use to check every change to Doyen against a plain agent |
| [docs/](docs/) | The [design specification](docs/spec/MASTER-SPEC-v1.2.md), [decisions](docs/adr/) and brand assets |

## Built on open source

Doyen stands on the work of many open-source projects. These are the main ones:

<p align="center">
  <a href="https://go.dev"><img alt="Go" src="https://img.shields.io/badge/Go-00ADD8?style=for-the-badge&logo=go&logoColor=white" /></a>
  <a href="https://wails.io"><img alt="Wails" src="https://img.shields.io/badge/Wails-DF0000?style=for-the-badge" /></a>
  <a href="https://react.dev"><img alt="React" src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=white" /></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" /></a>
  <a href="https://vite.dev"><img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" /></a>
  <a href="https://nodejs.org"><img alt="Node.js" src="https://img.shields.io/badge/Node.js-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white" /></a>
</p>

<p align="center">
  <a href="https://xtermjs.org"><img alt="xterm.js" src="https://img.shields.io/badge/xterm.js-1f1d1a?style=for-the-badge" /></a>
  <a href="https://github.com/microsoft/monaco-editor"><img alt="Monaco Editor" src="https://img.shields.io/badge/Monaco%20Editor-1f1d1a?style=for-the-badge" /></a>
  <a href="https://threejs.org"><img alt="Three.js" src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white" /></a>
  <a href="https://mermaid.js.org"><img alt="Mermaid" src="https://img.shields.io/badge/Mermaid-FF3670?style=for-the-badge&logo=mermaid&logoColor=white" /></a>
  <a href="https://mozilla.github.io/pdf.js/"><img alt="PDF.js" src="https://img.shields.io/badge/PDF.js-1f1d1a?style=for-the-badge" /></a>
</p>

<p align="center">
  <a href="https://libp2p.io"><img alt="libp2p" src="https://img.shields.io/badge/libp2p-1f1d1a?style=for-the-badge" /></a>
  <a href="https://github.com/vadimdemedes/ink"><img alt="Ink" src="https://img.shields.io/badge/Ink-1f1d1a?style=for-the-badge" /></a>
  <a href="https://github.com/dequelabs/axe-core"><img alt="axe-core" src="https://img.shields.io/badge/axe--core-1f1d1a?style=for-the-badge" /></a>
  <a href="https://www.chromium.org"><img alt="Chromium" src="https://img.shields.io/badge/Chromium-4285F4?style=for-the-badge" /></a>
</p>

- **Doyen Studio** is a [Wails](https://wails.io) app: Go underneath, React and TypeScript on screen,
  built with Vite. Terminals are [xterm.js](https://xtermjs.org), code opens in Monaco, 3D pieces use
  Three.js, diagrams use Mermaid and PDFs use PDF.js. Team sharing between computers runs on
  [libp2p](https://libp2p.io).
- **The `doyen` command** is Node.js, and its live terminal view is drawn with [Ink](https://github.com/vadimdemedes/ink).
- **The checks** run your site in your own Chrome or Chromium and test accessibility with
  [axe-core](https://github.com/dequelabs/axe-core).

Each keeps its own licence. The full list of what Doyen uses is in [go.mod](studio/app/go.mod) and the `package.json` files. Thank you to everyone who builds them.

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).
To report a security problem, please follow [SECURITY.md](SECURITY.md) rather than opening a
public issue.

<a id="roots-and-solidarity"></a>

## Made in Egypt · In solidarity with Palestine

<picture>
  <source media="(max-width: 600px)" srcset="docs/assets/solidarity-panel-mobile.png" />
  <img src="docs/assets/solidarity-panel.png" alt="Made in Egypt. In solidarity with Palestine. For the people of Gaza: dignity, safety, freedom and hope. The prayer is repeated as text below." width="820" />
</picture>

**صُنع في مصر، تضامنًا مع فلسطين.**

Doyen is made in Egypt by [Omar](https://github.com/omarbadran-dev). This project stands in
solidarity with the Palestinian people and with the people of Gaza: for their dignity, safety,
freedom, and a peaceful future.

> اللهم احفظ أهل غزة، وآمِن خوفهم، واشفِ جرحاهم.
>
> O Allah, protect the people of Gaza, grant them safety, and heal their wounded.

People of every background are welcome here.

## License

Doyen's code is under the [Apache License 2.0](LICENSE). Third-party material keeps its own
licence; see [NOTICE](NOTICE). The licence covers the code, not the Doyen name or the Knowing
Eye artwork; see [TRADEMARKS.md](TRADEMARKS.md).

<sub>Third-party names identify the tools discussed; no affiliation or endorsement is implied. The
Doyen identity artwork was developed with AI-assisted image generation; notes are in
[docs/assets/README.md](docs/assets/README.md).</sub>
