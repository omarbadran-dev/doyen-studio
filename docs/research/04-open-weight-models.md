# Which models, and can we reach frontier level?

Checked 2026-12-10. Part of the [research index](README.md).

## Answer first

No open model matches the best Claude or GPT models at web design today, and nothing that fits an
8 GB card comes close. What does work is a **router**: a free local model for small jobs, a cheap
open-weight API for bulk work, Claude or Codex for the hard parts, with Doyen's checks deciding when
to move up.

## Where the frontier is

[Arena WebDev leaderboard](https://arena.ai/leaderboard/code/webdev), read 2026-12-10:

| Model | Rating |
| --- | --- |
| Claude Opus 5.5 (Max) | 1817 |
| Claude Fable 5.2 (xHigh) | 1815 |
| GPT-6.2 Astra (Max) | 1772 |
| Claude Sonnet 5.5 (xHigh) | 1772 |
| Gemini 4 Neon (xHigh) | 1761 |
| GPT-6.2 Sol (Max) | 1753 |
| Qwen4-Max | 1741 |
| MiniMax-M4 | 1732 |
| DeepSeek-V4.1-Flash (Max) | 1657, about $0.11 a task |

The page does not say whether Qwen4-Max or MiniMax-M4 weights are open.

## Open-weight candidates

| Model | Size (total / active) | Licence | On your laptop (8 GB GPU, 16 GB RAM) |
| --- | --- | --- | --- |
| [Qwen3.5-9B](https://huggingface.co/Qwen) | 9B | Apache-2.0 | yes, about 6 GB at 4-bit |
| Qwen3.5-4B | 4B | Apache-2.0 | yes, easily |
| [Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B) | 35B / 3B | Apache-2.0 | tight: about 24.7 GB at 4-bit, 17.2 GB at 3-bit, GPU and RAM combined |
| [DeepSeek-V4.1-Flash](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash) | 552B backbone | MIT | no, use the API |
| [GLM-5.3-Flash](https://huggingface.co/zai-org/GLM-5.3-Flash) | 320B / 18B | MIT | no |
| [Kimi K3](https://huggingface.co/moonshotai/Kimi-K3) | 2.8T / 104B | its own licence | no |

Reported on Terminal-Bench 2.1 by each model's maker: DeepSeek-V4.1-Flash 90.6, Kimi K3 88.3.
These are vendor figures, not ours.

## What we use for what

| Job | Model | Why |
| --- | --- | --- |
| Summaries, translations, alt text, checking an image, tiny edits | Qwen3.5-9B, local through Ollama | free, private, works offline |
| Bulk implementation from a clear spec | DeepSeek-V4.1-Flash API | far cheaper per task |
| Everyday building | Claude Sonnet 5.5 or GPT-6.2 Sol | quality |
| Design direction, architecture, hard bugs | Claude Opus 5.5, Fable 5.2 if your plan has it, or GPT-6.2 Astra | where quality matters most |

DeepSeek's price is reported as $0.15 in and $0.60 out per million tokens off-peak, double at peak.
That comes from aggregator sites; confirm it on DeepSeek's page before budgeting.

Free API tiers exist (OpenRouter allows 50 free-model requests a day), but an agent uses 20–40
requests on one bug, so treat them as demos. Some free tiers train on what you send: no client data.

## "Develop it into a frontier model"

Realistic: a model that is **very good at our narrow jobs**.

1. Collect accepted results written by open-licensed models or by us. Do not train on Claude
   outputs (Anthropic's terms forbid training a competing model on them); check OpenAI's terms
   before using GPT outputs.
2. Fine-tune Qwen3.5-9B (LoRA) on a rented GPU: about 22 GB of VRAM with Unsloth, and an RTX 4090
   rents for about $0.34–0.69 an hour.
3. Score it on [`bench/`](../../bench) (13 tasks). Keep it only if the score goes up.

Not realistic: training something that beats Opus or Astra. That takes a lab's budget.

## First experiment

Install Ollama, pull Qwen3.5-9B, add a `local` arm to `bench/src/arms.ts` (the arm's `env` is
already passed to the agent at `bench/src/agent.ts:177`), and run the 13 tasks. That gives a real
number for how much work the local model can take over.
