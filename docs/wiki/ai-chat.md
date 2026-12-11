---
title: "AI chat"
type: feature
tags: [features-and-surfaces]
sources: []
related:
  - moc/features-and-surfaces.md
  - xp-model.md
  - transfer-engine.md
  - chip-strategy.md
  - lineup-captain-bench.md
  - news-feed.md
  - risk-scoring.md
updated: 2026-12-10
---
# AI chat

Up: [Wiki home](index.md) · [Features and surfaces](moc/features-and-surfaces.md)

`/chat` answers questions about the owner's squad by calling this app's own engines and reading its own news,
using a model the owner pays for. The model writes sentences; it does not produce numbers. Built on branch
`feature/ai-chat` for [DSI-226](https://linear.app/dsinha-org/issue/DSI-226); there is no sprint file yet, so the
sources are the code under `lib/llm/` and `components/chat/`, and the working list in
[plans/chat-next-steps.md](../../plans/chat-next-steps.md).

## The one rule

Every figure in an answer must come from an engine result in the same turn. The chat never ranks or estimates
anything itself, so it adds no second implementation of a quantity (the "one quantity, one implementation" rule in
`CLAUDE.md`; [risk-scoring.md](risk-scoring.md) is the precedent). The tools wrap the existing engines:

| Tool | Wraps |
|---|---|
| `get_squad` | the saved draft: players, xP, bank, free transfers, chips already played |
| `pick_captain` | the lineup engine ([lineup-captain-bench.md](lineup-captain-bench.md)) |
| `plan_transfers` | the transfer optimiser ([transfer-engine.md](transfer-engine.md)), scored through `simulateTransfers` |
| `evaluate_chips` | the chip engine ([chip-strategy.md](chip-strategy.md)) |
| `get_news`, `search_news` | the RSS feed ([news-feed.md](news-feed.md)); search ranks by meaning via embeddings. Both state their period (`period_days`) |
| `propose_action` | builds an Apply card; refused unless the engines recommended that exact move |

Squad rules come from `game_settings`, as everywhere else. Projection tools attach `XP_MODEL_CAVEAT`
(`lib/llm/tools.ts`): the model has not met its accuracy gate (DSI-186, see [xp-model.md](xp-model.md)) and has no
current-season form term, so figures are estimates.

## Two modes

- **Full mode** runs a tool-calling loop (`lib/llm/agent.ts`, at most 6 model calls per turn). For capable models.
- **Lite mode** (`lib/llm/lite.ts`) is for small local models. Plain code routes the question by keywords to one
  engine, writes the answer sheet itself, and asks the model for one short narration. The narration is dropped,
  and the code-written sheet stands, if it cites a margin or runner-up the facts lack, or gives an instruction
  ("you should play the Wildcard"). Statements about trust ("you should not trust this") are allowed. A short
  follow-up such as "and next week?" re-runs the previous question's route.

Lite turns on by default when Ollama reports a small context (8,192 tokens or less) or no tool support
(`lib/llm/model-info.ts`). Full mode's fixed overhead is about 2,300 tokens before the question.

## Providers and the key

Anthropic, OpenAI, Gemini, OpenRouter, Ollama and a custom OpenAI-compatible URL. Calls go straight from the
browser to the provider; this app's server and Supabase never see the key or the conversation.

The key is kept for the **browser tab's session only** by default (`sessionStorage`). Ticking "Remember this key on
this device" asks for a passphrase (at least 8 characters, typed twice) and saves the key **encrypted** in
`localStorage`: AES-GCM, with the encryption key derived from the passphrase by PBKDF2 (250,000 rounds, fresh salt
and IV each save). The passphrase is stored nowhere. In a new session the panel shows an unlock screen; the right
passphrase decrypts the key into `sessionStorage` for that tab, a wrong one or altered data is refused. A forgotten
passphrase means pasting the key again. Saving other settings with the same encrypted key needs no passphrase.
A provider with no key (a local server) has nothing to encrypt.

A config saved by an earlier version holds its key as plain text. It still loads, and the next save with Remember
on replaces it with an encrypted copy; no plain-text copy is written any more. A not-remembered key shows "Enter
your key again" in a new session, with provider and model kept.

Encryption protects the saved copy (a copied browser profile, a disk backup), not a malicious script on the page,
which can read the unlocked key from `sessionStorage` or capture the passphrase as typed. Chat history, the
applied-actions record and the per-turn log also live in `localStorage` (`lib/llm/store.ts`).

## Checks on the answer

`lib/llm/checks.ts` runs on every finished turn and shows a "Check this answer" box when it finds something. It
reads the answer against the turn's tool results:

- **ungrounded-number**: a figure that appears in no tool result at the precision written.
- **contradicts-squad**: the answer calls a full `get_squad` result incomplete, empty or a different size.
- **bare-net**: a "net" figure with no hit or risk term beside it ("say what the number means").
- **chip-line-unnamed**, **no-tools**, **truncated**, **narration-dropped**, **narration-failed**.

Known limits: a number counts as grounded if it appears *anywhere* in the results, so a coincidence passes; a chip
placed in the wrong half of the season is not checked; advice phrased as "verify X before committing" is not
caught in Lite. Tuned on 52 real transcripts from two small local models (2026-12-10), so cloud models may show
other failure shapes. Golden cases live in `lib/llm/tests/golden.test.ts`.

## Failure and diagnostics

A failed or stopped turn keeps the work done so far (`lib/llm/partial.ts`). Each turn is logged locally
(`turnlog.ts`) with timings, token use and findings; the panel's "Copy diagnostics" produces a golden-case-shaped
record. `npm run eval:chat` runs questions against a live model (the key only from an env var, never printed);
`--wide` adds questions and `--save` writes transcripts for tuning. `npm run test:llm` runs the unit tests.

## Measured

Engine cost in the browser on real data: `plan_transfers` about 494 ms, `evaluate_chips` 184 ms, `pick_captain`
36 ms. They are synchronous, so no cache or worker was added.

## Sources

No sprint file: see the code under `lib/llm/` and `components/chat/`, the Linear issue above, and the plan list
linked at the top.
