# Tools and integrations: what we can use

Checked 2026-12-10. Part of the [research index](README.md). How they fit together:
[Doyen Studio system design](../design/studio-system-design.md).

## Verdicts

| Tool | Verdict | Licence | Cost | Role in Doyen Studio |
| --- | --- | --- | --- | --- |
| Wails v3 | Use | MIT | free | the desktop app (Windows, macOS, Linux) |
| OpenWhispr | Use now | MIT | free with local models | voice input anywhere, today |
| whisper.cpp | Use | MIT | free | meeting transcription inside the app |
| Ponytail | Use | MIT | free | makes the agent write less code and spend less |
| Agentation | Use in development | PolyForm Shield | free | click on the page, tell the agent what to change |
| Obsidian | Use | proprietary, free | free | graph view of project notes |
| Zernio | Connect when you have an account | hosted service | 2 social accounts free | marketing posts |
| Basalt | Try later | MIT | free | faster local models on RTX 50 cards |
| Shaper (UI8) | By hand only | none published | free web tool | draw marks and patterns |
| openvid.dev | Do not use | PolyForm Noncommercial | | not AI video, and no commercial use |

## Shaper (shaper.ui8.dev)

A free browser tool from UI8 ("Grid Shaper"): draw glyphs and shapes on a grid, with symmetry, a 3D
mode, loop recording, and PNG/SVG export. The page links no source repository, licence or API, so it
is not open source and cannot be integrated. Use it by hand and import the SVG. Check UI8's terms
before using an export for a client.

Source: <https://shaper.ui8.dev>

## Basalt

[jesdga95/basalt](https://github.com/jesdga95/basalt) (MIT, 5.6k stars) is a local inference engine
for NVIDIA Blackwell GPUs, which includes the RTX 5060 laptop card. Windows x64 and Linux, CUDA 13.
It serves OpenAI- and Anthropic-compatible APIs on port 8080, and its example runs Qwen4-35B-A3B
with the parts that do not fit on the GPU held in system RAM. It states no minimum VRAM, so 8 GB is
untested. Start with Ollama; try Basalt when we want the 35B model.

A different project with the same name, `oweneldridge/basalt` (AGPL-3.0, alpha), is an
Obsidian-like notes app. We do not need it.

## Zernio (marketing)

A hosted social media API (formerly "Late").

- Official pricing: first 2 connected accounts free with no card, 10,000 messages a month free; then
  $6 per account a month (accounts 3–10), $3 (11–100), $1 (101 and up).
- It offers an MCP server for agents. Third-party listings give `mcp.zernio.com`; the pricing page
  does not state the address, so take it from your Zernio dashboard.

**You do:** create the account, connect the social accounts, add the MCP server with your own key.
Never put the key in a repository.
**Studio does:** drafts posts at the marketing stage; nothing is published without your approval.

Source: <https://zernio.com/pricing>

## openvid.dev

[CristianOlivera1/openvid](https://github.com/CristianOlivera1/openvid) turns screen recordings
into demo videos with 3D device mockups. It does not generate video with AI, and its PolyForm
Noncommercial licence rules out client work. Use HyperFrames instead
([media research](05-media-and-documents.md)).

## Agentation (Benji Taylor)

This is our reading of "State Show by Benji Taylor" from the voice note; say so if you meant
something else.

[benjitaylor/agentation](https://github.com/benjitaylor/agentation) (5.6k stars): a toolbar on the
running page. Click an element, write a note, and the agent receives the selector and your comment.
React 18+, desktop browsers. PolyForm Shield 1.0.0: free to use and modify, not for building a
competing product.

The [site kit](../../studio/kit/README.md) already includes it for development. To let Claude Code
read the notes directly:

```powershell
claude mcp add agentation -- npx -y agentation-mcp server
```

## OpenWhispr (microphone)

[OpenWhispr/openwhispr](https://github.com/OpenWhispr/openwhispr) (13k stars, MIT): dictation and
meeting notes on Windows, macOS and Linux, with local Whisper or Parakeet models (or a cloud model
with your own key). It types into whatever app is focused, so it gives Claude Code and Codex a
microphone today with no code.

Inside Doyen Studio, the meeting stage transcribes the recording with
[whisper.cpp](https://github.com/ggml-org/whisper.cpp) (MIT, 56k stars). Tell everyone in a meeting
that it is being recorded.

## Ponytail (controlling AI usage)

[DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) (208.5k stars, MIT): a plugin
that pushes the agent toward the smallest correct change. In Claude Code:

```text
/plugin marketplace add DietrichGebert/ponytail
/plugin install ponytail@ponytail
```

Its author claims about 54% less code and 20% lower cost. JetBrains' own 80-task test measured 15%
less code, 10.3% lower cost and 11% less time
([JetBrains AI blog](https://blog.jetbrains.com/ai/2026/07/ponytail-skill-claude-tested/)). Plan
around the second number.

## Obsidian (seeing how things connect)

Our docs are plain Markdown with relative links, so Obsidian reads them as they are:
**Open folder as vault** → `D:\Work\Doyen\docs` → **Graph view**. Studio writes each client
project's notes the same way, so every project gets its own graph.

## Wails (the desktop app)

[wailsapp/wails](https://github.com/wailsapp/wails) (37.3k stars, MIT): a Go backend with a web
frontend (React) in a native window. Version 3.0 became stable on 2026-10-26 and 3.1 followed on
2026-11-01; it needs Go 1.26 or later. This is our reading of "wheels / Rails" in the voice note.

Source: <https://wails.io/blog/wails-v3-released/>
