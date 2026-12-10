# AI chat: next steps (plan only, nothing here is done)

Written 2026-12-03 on branch `feature/ai-chat`, after commits e8bab81 (grounding, answer checks, tests), c54c581 (history compaction, provider hardening, news guard) and 9744b69 (Lite mode). Run `npm run test:llm` for the 132 tests that cover those.

Order is by value for effort. Each item says what to change, where, and how to know it is done. Do not start an item without the user's go-ahead.

## A. Verify what is built but not yet seen

These are code-complete and unit-tested but have not been run in the browser against real data.

**A1. Browser pass over the new UI (do first).**
- Check: the yellow "Check this answer" box, the "Chat not saved" box, the Lite mode checkbox and its auto-on for small models, the "Lite mode" label in the header, Apply cards from a Lite answer, Undo.
- Check with the preview tools at mobile and desktop widths; the form is sticky above the tab bar, so the new Alerts must not push the input off screen.
- Needs: an Ollama with `OLLAMA_ORIGINS` allowing the site, `gemma4:e2b`, a saved squad.
- Done when: a transfers, chips, news and squad question each produce the expected rows and answer with no console errors.

**A2. Run the full tool-calling mode on a real cloud model once.**
- Why: compaction, argument validation, retries and prompt caching were tested only against stubbed `fetch`.
- Done when: one multi-step turn (squad, then plan, then proposal) works on Anthropic and one other provider, and a second turn shows the earlier tool rows as stubs.

## B. Lite mode gaps

**B1. "Should I replace Saka?" ignores Saka.** The transfers route calls `plan_transfers` with no focus, so the answer is the planner's overall best move. Options: say so in the lead when the named player is not in the opening move, or add an optional `focus` input to the planner (needs an engine change, which CLAUDE.md says to keep to one implementation). Cheapest honest fix: in the lead, add "Saka is not part of the planner's opening move" or "is" using `namedPlayers` against the move.
- Files: `lib/llm/lite.ts`, `lib/llm/tests/lite.test.ts`.

**B2. One question at a time.** A follow-up like "and what about next week?" routes to unknown. Option: keep the last route in the thread and re-run it when a short question has no route words. Keep it small; do not send history to the small model.

**B3. Captain questions.** They route to the squad sheet, which lists xP but ranks nothing. Decide whether Lite should show the top three by `xp_next_5_gw` (a sort of engine output, not a new quantity) or keep saying "here is your squad".

**B4. Model capability check.** Ask Ollama `/api/show` for the model's capabilities and context length (it needs the same CORS allowance). Use it to: warn in full mode when `tools` is missing; show the context length next to the model; default Lite on when the model lacks tools or its context is 8k or less.
- Done when: `qwen3.5-2b` and `gemma4:e2b` show their context (8192 as found on 2026-12-03) in settings.

**B5. Narration quality, measured.** Add a live eval script (see D2) so prompt changes are judged on both local models, not on three spot checks. Known from the 2026-12-03 run: `qwen3.5-2b` gave advice and invented timing until the prompt was tightened, and the advice guard still drops about one in three of its chip narrations.

## C. Full mode

**C1. Context budget for local models in full mode.** Full mode's system prompt plus six tool descriptions is large for an 8192-token context, and Ollama silently drops the oldest tokens. Options: warn when a local model's context is under 16k and suggest Lite; or ship a shorter tool description set for small contexts.

**C2. Streaming.** Answers appear whole after the last call. Add SSE for each adapter (Anthropic, OpenAI-compatible, Gemini) and show text as it arrives. Largest change here; touches `providers.ts`, `agent.ts`, `chat-panel.tsx`. Keep the answer checks running on the finished text only.

**C3. Keep partial work on failure.** An empty answer, a cut-off tool call or a Stop currently discards what the turn produced. Return the tool rows and results so the user keeps them, and show the error under them.

**C4. Engine cost.** `plan_transfers` and `evaluate_chips` run on the main thread each call with no cache. Cache by squad fingerprint plus arguments; run independent tool calls in one step in parallel; move the engines to a Web Worker only if the page stalls in practice. Measure first.

**C5. Fresh engine data.** `loadEngineContext` runs once on mount. Refresh it when the tab regains focus after N minutes.

**C6. Token and cost readout.** Read usage from each provider response and show tokens per turn (and cost for the providers that publish prices). Also feeds D1.

## D. Quality and safety

**D1. Per-turn log.** Record steps, tools, latency, tokens, truncation and check findings, in the browser only (same privacy rule as the key). Offer "copy diagnostics" so a bad answer can be turned into a golden case.

**D2. Live eval runner.** A script (kept outside `app/`) that sends the golden questions to a model you choose with a key you supply, in full mode and Lite mode, and prints the answer-check findings per model. A first version already exists as a scratch script from the 2026-12-03 Lite check; make it a real file under `scripts/`.

**D3. Tool-result shape tests.** Snapshot the shape of `plan_transfers`, `evaluate_chips`, `get_squad` and `get_news` output against a small stub squad. A change in an engine's output then fails a test instead of silently breaking the grounding records in `lib/llm/grounding.ts` and the Lite sheets in `lib/llm/lite.ts`. Needs a stub `EngineContext`; look at what the existing engines' tests, if any, already build.

**D4. Check the checks.** Run the answer checks over saved real transcripts and count false positives. Known weak spots: small whole numbers are never checked; the chip-line rule only covers list and table rows; the advice guard is a phrase list. Tune only from real transcripts.

**D5. Key storage.** The API key sits in `localStorage` in plain text, which is what the page says. Options if that matters: keep it in memory unless the user ticks "remember", or encrypt with a passphrase. Decide with the user; do not change silently.

## E. Housekeeping

- **Docs:** add a wiki page under `docs/wiki/` for the chat harness: the grounding rules, what each answer check does and its limits, Lite mode's design, and the per-turn flow. The `XP_MODEL_CAVEAT` comment in `lib/llm/tools.ts` is dated 2026-12-04, a day ahead of when it was written; correct it.
- **Line endings:** git warns that LF becomes CRLF on every new file. Add a `.gitattributes` rule (or set `core.autocrlf`) so diffs stay clean; ask first, it touches the whole repo.
- **Folder map:** `plans/map/` is generated; regenerate it if the project's own tooling expects that after a new file in `plans/`.
- **Push and PR:** nothing has been pushed. When the browser pass (A1, A2) is clean: push `feature/ai-chat`, open a PR, then bind it and read CI per the project's usual flow.

## Suggested batches

1. A1, A2, B1 (prove it works, fix the one visible Lite gap).
2. B4, C1, D3 (know the model's limits; guard the contracts).
3. C3, D1, D2 (resilience and measurement).
4. C2, C4, C5, C6 (speed and polish).
5. E (docs, line endings, PR).
