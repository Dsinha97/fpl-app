# Product: AI chat (DSI-226)

Written by hand for the AI chat feature. The app-wide product context is in `CLAUDE.md`; visual decisions go in `DESIGN.md`.

## What it is for, and who

A personal FPL decision tool, owned by one manager (ID 274486). The chat lets that manager ask plain questions ("What changes should I make to my team to improve it", "What chips should I play the next GW") and get an answer that comes from the app's own engines, explained with news, using an LLM key the user supplies.

## The one thing

The user learns what to do this gameweek and sees what the answer rests on. The engine result is the answer. The model explains it.

## Who arrives, and in what state

A manager shortly before a deadline: rushed, deciding, a little anxious about a hit or a chip. They want a verdict first, then the reason, then the cost. They already know FPL words. The app's words are: gameweek (GW), xP, hit, chip, draft, squad, bank, horizon.

## Where it sits

A separate `/chat` page in the main nav, and a tab on phones. Page only for v1. A slide-over "Ask about this" on Team, Transfers and Chips is planned for later, so the thread, composer and states are built to mount in a page or a panel, with draft and horizon passed in as props.

## Rules the design must keep

- Costs stay separate terms (`+8.5 xP − 8 hit − 0.2 risk = +0.3`), never a bare net figure.
- Say when a number is weak: the xP model has not been shown to beat a simple baseline, there is no current-season form, chips are only evaluable through GW19.
- Show what the assistant looked at (tool rows), so the answer can be checked.
- News from the app's feed and news from web search are labelled apart.
- The key stays on this device. The interface says so plainly and has a one-click "Forget key".
- It advises; it changes nothing on its own. A change is offered as a card, and only the user's Apply edits a draft in this app. Nothing is ever written to FPL. Every applied change can be undone.
- Starter questions come from the user's own squad (availability, captain doubt, free transfers, an unused chip closing soon), are computed without a model call, and appear only once a model is selected.

## Must not look like

- A generic chatbot widget with a floating bubble and sparkle icons.
- A confident wall of prose with no sources or costs.
- Marketing: no hero, no gradients, no emoji. This is a tool.

## Content status

No real conversations exist yet. The mockup uses bracketed placeholders for player names and numbers, and only facts already in `docs/wiki/` (fixture list has no blanks or doubles, chip value evaluable GW1 to 19, xP v1.7.0 GW8 to 12 figures). It will be judged on placeholders and will change once real engine output is wired in.
