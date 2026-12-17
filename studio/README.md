# Doyen Studio

A desktop app that takes a client from the first meeting to a launched website.
**A first public beta**, for Windows, macOS and Linux. How to get it is in the
[main README](../README.md#doyen-studio).

![The work screen of Doyen Studio](../docs/assets/studio/work.jpg)

| File | What it is |
| --- | --- |
| [The app](app/README.md) | what works so far, and how to build it |
| [Screenshots](../docs/assets/studio/README.md) | how it looks today |
| [System design](../docs/design/studio-system-design.md) | the whole picture, [the look](../docs/design/studio-system-design.md#the-look) included |
| [Research](../docs/research/README.md) | the evidence behind it |
| [First look pages](mockup/looks/README.md) | the layouts the look was chosen from |
| [First screen mockup](mockup/index.html) | open it in a browser |
| [Backlog](issues.json) | every piece of work, including the human checks |
| [Progress formula](progress.mjs) | the ring |
| [Issue creator](create-issues.mjs) | puts the backlog on GitHub |
| [Site kit](kit/README.md) | every library in one install |

## Progress

```powershell
node studio/progress.mjs
```

## Putting the backlog on GitHub

Preview first; it changes nothing:

```powershell
node studio/create-issues.mjs
```

Creating them needs the GitHub CLI, once:

```powershell
winget install GitHub.cli
```

```powershell
gh auth login
```

```powershell
node studio/create-issues.mjs --apply
```

From then on the ring can read the real issues and pull requests:

```powershell
node studio/progress.mjs --github
```
