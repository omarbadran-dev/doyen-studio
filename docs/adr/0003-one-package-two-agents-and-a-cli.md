# ADR-0003 — One package serves Claude Code, Codex and a global CLI

Status: accepted (2026-11-15, under Omar's instruction to build the actual harness and decide with
proof). Revisits ADR-0002 as it asked to be revisited when the CLI work starts.

## Context

Stage A (the Claude Code plugin) is built and measured: +3.9 quality at 1.08× cost on 11 tasks
(`docs/design/stage-a-results-2026-11-14.md`). The spec still requires one global install (D-01),
a Codex adapter (D-16), design intelligence as the top capability (§5, §22), dependency
installation with file verification (§25, D-22, D-23) and a library catalogue (§23–24).

The SWEH 0.1.0 pilot the spec names as the baseline (§26) is not on this machine. The Doyen plugin
is therefore the implementation baseline.

Facts checked on 2026-11-15:

| Fact                                                                                                                         | Evidence                                              |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Codex 0.169 has stable hooks and plugins; a plugin's default hook file is `hooks/hooks.json`, as in Claude Code              | `codex features list`; Codex hooks documentation      |
| Codex passes `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PLUGIN_DATA` to plugin hooks "for compatibility"                               | Codex hooks documentation                             |
| Codex PreToolUse supports `allow` (with `updatedInput`) and `deny`; `ask` is unsupported and the tool call goes ahead        | Codex hooks documentation                             |
| Codex file edits arrive as `apply_patch` with the patch text in `tool_input.command`                                         | Codex hooks documentation                             |
| Non-managed Codex hooks run only after the user trusts them with `/hooks`                                                    | Codex hooks documentation                             |
| Codex plugin skills use the same `SKILL.md` frontmatter, declared with `"skills": "./skills/"`                               | installed HyperFrames plugin                          |
| Codex marketplaces are a folder with `.agents/plugins/marketplace.json`; Claude Code's use `.claude-plugin/marketplace.json` | installed bundled marketplace; `claude plugin --help` |
| Node refuses to strip TypeScript types under `node_modules`                                                                  | ran it: `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` |

## Decision

One package in `plugin/`, named `doyen`, holds everything:

- **Core** (`check/`, `cli/`): the check and audit programs, project scan, dependency planning,
  the catalogue, approvals. No runtime npm dependencies. No agent dependency.
- **Claude Code adapter**: `.claude-plugin/` manifest and marketplace, `hooks/hooks.json`.
- **Codex adapter**: `.codex-plugin/` manifest and `.agents/plugins/marketplace.json`, its own
  `hooks/codex.json` that runs the same hook scripts with `--agent=codex`.
- **Skills** (`skills/`), shared by both agents.
- **CLI** (`bin/doyen`): installs and removes the adapters, and runs the core for a person or an
  agent.

Consequential actions in Codex are **denied with a reason** instead of asked. The person approves
one exact action with `doyen approve <id>` in their own terminal; the approval lives outside the
repository, is single-use, and is tied to a hash of the action. The guard denies an agent's own
attempt to run `doyen approve`.

Source stays TypeScript, executed directly by Node. Installation from this repository uses a
symlink (the real path is outside `node_modules`). A published npm package will need a pack-time
step that emits JavaScript; it is not built until publishing is.

## Alternatives rejected

- **Separate packages per agent**: duplicates the policy and the checks, which is how two
  enforcement paths drift apart.
- **An MCP server for the core**: tool schemas ride in every prompt (spec §11), and it adds a
  long-running local service.
- **`ask` emulation in Codex through its own approval mode**: the hook cannot trigger Codex's
  prompt, and a silent fall-through would let the action run.
- **Compiling to JavaScript now**: adds a build step to every change for a distribution channel
  that does not exist yet.

## Trade-offs

- Codex approvals take a step outside the chat. Accepted: approval must come from the person, and
  this is the only form Codex offers a hook.
- Enforcement remains a set of tripwires, as in ADR-0002. A command can be written in ways the
  guard does not recognise, and either agent can be started without the plugin.
- Codex users must trust the hooks once with `/hooks`; the installer says so, and `doyen doctor`
  reports whether the plugin is installed.

## Verification

- The same hook test suite runs for both agent modes: a Codex `deny` for every class the Claude
  Code mode asks about, and no `ask` output in Codex mode. **Done** (`bench/test/plugin.test.ts`,
  "Codex adapter").
- `doyen install` and `doyen uninstall` are exercised against both agents on this machine, and
  `doyen doctor` reports the installed state. **Done** in throwaway `CLAUDE_CONFIG_DIR` and
  `CODEX_HOME` folders (2026-11-15); the real configs were checked untouched afterwards.
- A real Codex session loads the plugin. **Partly done:** `codex debug prompt-input` lists
  `doyen:design`, `doyen:discover` and `doyen:handoff`, and a Codex session started with hook trust
  bypassed ran Doyen's SessionStart hook (it wrote its session file) before failing at login in
  the throwaway home. That the card's text reaches a signed-in Codex model is not yet observed.
