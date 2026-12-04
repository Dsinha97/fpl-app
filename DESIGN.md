# Design: AI chat (DSI-226)

Visual decisions for the chat. App-wide tokens live in `app/globals.css` and `docs/wiki/design-system.md`; this file only records what the chat adds and why. Product context: [PRODUCT.md](PRODUCT.md). Mockup: https://claude.ai/artifact/T4rPLEk9heGz2oVgoDUBKu

## Archetype

Dashboard and data tool. The answer card is the one focal point: raised, fully padded. Tool rows and the side panel are supporting and sit flush with the ground. The accent (`--primary`) is for Send, the active nav indicator and the spinner only.

## Colour

No new tokens except one. Everything uses existing semantic tokens in both themes.

| Role | Token | Rule |
|---|---|---|
| Ground, card, raised | `--background`, `--card`, `--surface-3` | Answer card on card, user bubble on raised |
| Text, secondary | `--foreground`, `--muted-foreground` | Secondary text measured at 6.8 to 8.1 (dark), 5.1 to 5.6 (light) |
| Accent | `--primary` | Send button, Apply button, active nav, spinner. Nothing else |
| Web-search source | `--chart-1` (dark `#22d3ee`, light needs the darker `#0e7490` for text) | Marks web results apart from the app feed. Light-theme chip text on `--chart-1` fails at 3.5:1, so use the darker value for text |
| Warning | `--warning` | The "How far to trust this" box, border only |
| Danger | `--danger`, `--danger-surface`, `--danger-border` | Provider errors, clear-history confirm |
| Input border | **new** `--input-strong` (dark `oklch(0.62 0.12 303)`, light `#80808c`) | `--input` measures 1.3:1, below the 3:1 floor for form controls. Use this on the chat's key, model and message fields. Propose adopting it app-wide separately |

## Type

Geist for UI, Geist Mono for model names, URLs, keys and cost terms (tabular). Sizes: 24 page title, 20 answer headline, 15 body, 14 secondary, 13 and 12 metadata. Weight and colour carry rank, not extra sizes.

## Shape and spacing

Radii: 6px chips, 8px inputs and buttons, 10px cards. Spacing: 8, 16, 24 between and inside groups. Tool rows and chips use 4px steps.

## Components

- Reuse: nav (`nav-links.tsx`), `SegmentedControl` if a pick-one appears, Sonner for toasts, `InfoTooltip` / `TapToReveal` for disclosures. No hover-only explanations.
- New: thread, message, tool row (native `<details>`), answer card, composer, key settings tab. Each is a component with no route assumptions so a slide-over can mount it later (DSI-227).
- Actions (`action-card.tsx`, `lib/llm/actions.ts`): the model can only call `propose_action`; the card shows title, cost line (`xP - hit - risk = gain`), warnings, then Apply (primary) and Ignore (secondary). Proposals are validated when shown and again at Apply against the draft they were made for. Transfers land in a new draft ("Open in Transfers" link), captain and chip plans edit the current draft in place; both have Undo. Nothing is written to FPL.
- Starters (`lib/llm/suggestions.ts`): up to four buttons, each a question plus a one-line reason from the user's squad. Deterministic, no model call, shown only once a model is selected.
- Libraries: none added for layout. Markdown rendering must be sanitised, no raw HTML (XSS exposure of the stored key).

## States each view has

No key, empty (squad-based starter questions with reasons), proposal shown, applied (Undo, open in Transfers), apply refused (draft changed), undone, tool running, streaming (Stop), provider error (401, 429, out of credit, CORS), local server refused (403 with the `OLLAMA_ORIGINS` fix), local model detected (small-model warning), confirm clear history, key settings with model list loaded from the key, provider guessed from the key prefix.

## Motion

Functional only: spinner, details expand. No designed highlight. Streaming text appends without animation. Auto-scroll falls back to `"auto"` when the document is hidden or motion is reduced (gotcha 32).

## Accessibility

WCAG 2.2 AA. Native `<button>`, `<a>`, `<details>`, `<label>` on every input. Tool-running and streaming status use `role="status"`, errors `role="alert"`. Tap targets at least 44px. Visible focus ring on every control.

## Measured (built page, 2026-12-04)

Dev server, `/chat`, light and dark, 1440 and 375 wide (320 for reflow). Text contrast computed per element from the real backgrounds, tap targets and overflow read from the DOM, with CSS transitions disabled (the hidden preview pane freezes them and gives false contrast fails).

- Views run: thread with a tool row open, confirm-clear, key and model settings (small local model warning, model-load error), provider error ("Key rejected" from a real call to the Anthropic API with an invalid key).
- Result: no text pair under its required ratio in any view or theme; no interactive control under 44px; no horizontal overflow at 1440, 375 or 320; every input has a label.
- Found and fixed: the shared `destructive` button measured 3.81:1 in light (text-destructive on its tint). Overridden to `text-danger-foreground` on the chat's two delete buttons only; the shared variant is unchanged and still fails elsewhere in the app. The composer sat behind the phone tab bar; it now sticks above it.
- Keyboard: Tab order is document order (key and model, clear chat, tool row, message box); Send is skipped while the box is empty; a 3px ring shows on the focused field. Not walked: Enter and Shift+Enter in the message box, Escape, screen-reader output.
- Not measured: a real phone, true browser zoom (320 wide is the stand-in for 400%), the mockup side-by-side, `audit-probe.js` itself (a condensed copy of its contrast, target and overflow checks was used), answers from a real provider, the signed-in news search.

## Measured (mockup, 2026-12-04)

Contrast computed from tokens: body and muted text pass 4.5:1 on every surface in both themes; primary button text 15.0. Fixed: light chip text 3.5 to 5.1, input borders 1.3 to 3.7+. Static copies showed no horizontal overflow at 1440 and 375 and no tap target under 44px after the nav fix. Not measured: 200% zoom, real device, keyboard walk-through, built-page probe (`audit-probe.js`). Rerun on the built page.
