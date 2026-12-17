# Doyen Studio app

The app of [Doyen Studio](../../docs/design/studio-system-design.md), in its first public beta. Arabic and
English, light and dark ([screenshots](../../docs/assets/studio/README.md)).

- **Start:** one box for a new client project, or open a folder you have.
- **Work:** Claude Code, Codex, GitHub Copilot, OpenCode or PowerShell, each running unmodified
  in a terminal in the project folder, with your own account. Studio never reads their logins.
- **Journey:** the ten stages, each passed only with your approval, and notes that link to each
  other and open in Obsidian. Shown as a line, or as a river with the open sessions as boats.
- **References:** one card per site, with why it beats the others and keep or drop; `doyen refs`
  adds the phone screenshot, fonts, colours and motion.
- **Design directions:** two or three, each with real components and images; the client's pick
  goes into `direction.md`, and the build waits for it.
- **System design:** one document, `documents/design.md`, and where the code is kept: on this
  computer only, or a private GitHub repository made with `gh`. The build waits for both.
- **Build preview:** the site's dev server runs inside Studio. Notes written on the page with
  Agentation are kept in `notes/preview-notes.md` and sent to the open chat with one button.
- **Launch:** `doyen release` runs in a terminal where you answer it; Studio checks that the site
  opens on its own domain over HTTPS and starts the client's handover document.
- **Pictures:** describe one and get four from FLUX.2 klein on your own Cloudflare account; the one
  you keep goes into `images/` with its prompt, seed and model in `images/images.json`.
- **Banners:** a headline in real Arabic text over a kept picture, made into a PNG for posts,
  stories or wide ads in `banners/`.
- **Logo:** Claude makes it with logo-design-skill into `logo/`; the card shows the files and keeps
  your note of the trademark search.
- **Promo video:** the site's colours and fonts go to `marketing/video/tokens.css`, and Claude makes
  the video with HyperFrames and renders it on your computer.
- **Your assistant:** in Settings, rename it, recolour it, give it an accessory, or describe it and
  let the chat's AI draw it; you see it before you keep it.
- **Meeting:** after a reminder to tell everyone they are being recorded, the meeting is recorded
  and written down on this computer with whisper.cpp into `meeting/transcript.md`; the sound is
  not kept. A copied prompt has a session turn it into `requirements.md`.
- **Client papers:** on the Report and Quotation stages, the report and an editable quotation
  are printed to PDF in Arabic or English with the computer's own Chrome or Edge, and the
  quotation is marked sent, accepted and paid before its stage can be approved.
- **Merge tree:** the project's Git branches and merges.
- **Files:** code (Monaco), PDF (PDF.js), Word (docx-preview), Excel and CSV, slides
  (pptx-preview), Markdown with Mermaid diagrams, web pages (scripts off), images and 3D models
  (glTF, GLB, STL, OBJ with three.js), all shown inside the app with nothing sent to the internet.
  A Site view opens the project's site while it runs on this computer (localhost only).
- **3D pieces:** a floating shape, a field of points and a wave, shown moving, still or as a
  picture. "Add to the site" copies one into the project's React site and gives the lines to
  paste and the install command.
- **Map:** a 3D view of the terminals and chats that glows while they work; a ring marks the one
  on screen, and clicking a name switches to it.
- **Team invite:** in the panel's Team card, invite a teammate by link or QR code, with no account
  or server. On their computer, Join a team project asks the owner, who lets each new device in by
  hand; then the project is copied over, encrypted on the way, and opens there.
- **Team sync:** work on your copy even offline, then press Sync now in the Team card. Work from
  both sides arrives; a file changed on both is merged, and where both changed the same part, the
  other version is kept beside it, so nothing is lost.
- **Team on other networks:** on one network, computers find each other on their own, even with the
  internet off. For a teammate elsewhere, run `go run ./cmd/doyen-relay -port 7447` on any small
  server and paste the address it prints into the Team card. The computers meet there over
  go-libp2p and try to punch through to each other; when they can't, the relay carries encrypted
  data only.
- **Team roles:** the Team card shows who does what. The owner gives each person roles, a task
  goes to the person with its role (a `role:design` label, for example), and only that person's
  Studio has Start for it, on their own AI.
- **Git underneath:** where a copy is on GitHub, Studio records teammates' synced work under their
  names and pushes everything when you press Push to GitHub in the Team card. A teammate without
  GitHub never sees Git; one with GitHub can join the repository from the same card.
- **Several chats at once:** a second chat on the same project, on any AI, works in a Git worktree
  of its own (a folder and a `doyen/` branch), so chats never write over each other. Its branch
  shows under its name. Closing a chat whose worktree has no work removes it; one with work stays.
- **Progress ring:** from GitHub issues and pull requests (with GitHub's `gh` tool), from a
  `tasks.json` file, or from the stages passed.
- **Dashboard:** the side panel's parts (progress, tasks as they finish, what is connected, tokens,
  plan limits, model changes, the assistant, today) can be moved, hidden and brought back, kept
  for each project in `.doyen/studio/dashboard.json`. Connected services show by name only.
- **Plan limits:** how much of the Claude plan's 5-hour and weekly windows is used (heard from
  Claude Code's status line in a terminal) and of ChatGPT's (from a Codex chat), with a note once
  a window passes 80% and once it is used up. Your own Claude Code status line still shows.
- **Settings:** language, colours, calm motion, encouragement, and one switch for the Palestine
  parts.

Not there yet: code-signed installers, and a try on a real Mac and a real Linux computer.
Installers are built for every system when a release tagged `studio-v<version>` is published
(`.github/workflows/studio-release.yml`).

`doyen-studio <folder>` opens a project straight away.

Built and run on Windows 11 and on Ubuntu 24.04, terminals included (`wails3 build`, then a shell
opened and typed into in the app). **The macOS steps and macOS terminals have not been tried on a
real Mac yet.**

## What you need on every system

- [Go](https://go.dev/dl/) 1.26 or newer
- [Node.js](https://nodejs.org/) 20.19 or newer (on the 22 line, 22.12 or newer)
- The Wails command line, installed once (on Linux, install the packages below first):

```sh
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
```

If `wails3` is not found afterwards, add the `bin` folder inside `go env GOPATH` to your `PATH`.
`wails3 doctor` lists anything still missing.

Run every command below in this folder (`studio/app`). The first build also downloads the frontend
packages.

## Windows

Windows 11 already has WebView2, which the window needs.

```powershell
wails3 build
```

```powershell
.\bin\doyen-studio.exe
```

## macOS (12 or newer)

Install Apple's command line tools once:

```sh
xcode-select --install
```

Build the app and open it:

```sh
wails3 package
open bin/doyen-studio.app
```

## Linux

Install a C compiler, GTK 4 and WebKitGTK 6.0 once.

Ubuntu or Debian:

```sh
sudo apt install build-essential pkg-config libgtk-4-dev libwebkitgtk-6.0-dev
```

Fedora:

```sh
sudo dnf install gcc-c++ pkgconf-pkg-config gtk4-devel webkitgtk6.0-devel
```

Arch:

```sh
sudo pacman -S gcc pkgconf gtk4 webkitgtk-6.0
```

Build and run:

```sh
wails3 build
./bin/doyen-studio
```

`wails3 package` also writes an AppImage and deb, rpm and Arch packages to `bin/`.
Just one of them:

```sh
wails3 task linux:create:deb   # or linux:create:rpm, linux:create:aur
sudo apt install ./bin/doyen-studio.deb
```

The deb installs `doyen-studio` in `/usr/local/bin` with its menu entry and icon, and needs only
GTK 4 and WebKitGTK 6.0 from the system.

The Windows program can be built on Linux too, without a C compiler. The `.syso` file puts the icon,
the version and the manifest inside it; the installer itself still needs NSIS (`wails3 task
windows:create:nsis:installer` on Windows).

```sh
cd build && wails3 generate syso -arch amd64 -icon windows/icon.ico -manifest windows/wails.exe.manifest -info windows/info.json -out ../wails_windows_amd64.syso && cd ..
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -tags production -trimpath -ldflags="-w -s -H windowsgui" -o bin/doyen-studio.exe .
rm wails_windows_amd64.syso
```

## In a browser

The same app as a web page, for this computer only:

```sh
wails3 task build:server
./bin/doyen-studio-server
```

Then open <http://localhost:8080>. `WAILS_SERVER_PORT` picks another port. Because Studio can open
terminals, it refuses to listen to anything but this computer.

## Working on it

| To | Run |
| --- | --- |
| run with live reload | `wails3 dev` |
| test the Go code | `go test ./...` |
| test the frontend's logic (Node 22.18 or newer) | `npm test` in `frontend` |
| test the progress formula | `node --test ../progress.test.mjs` |

The About page shows how much of Studio itself is built, worked out at build time from
[`issues.json`](../issues.json) with [`progress.mjs`](../progress.mjs).

| Folder or file | What is in it |
| --- | --- |
| `internal/` | project folders, settings, progress, Git history, work time |
| `*service.go` | what the interface can ask for |
| `frontend/src/` | the interface (React): `screens/`, `shell/` and `ui/` |
| `frontend/src/i18n.ts` | every word on screen, in Arabic and English |
| `build/` | Wails build files and the icon |
