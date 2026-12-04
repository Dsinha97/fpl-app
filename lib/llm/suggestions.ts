// Starter questions drawn from the user's own squad. Deterministic and free:
// no model call and no key involved, only the data the chat already loads. Each
// carries the reason it was suggested, so the list is never unexplained.

import { CHIP_KINDS, chipLabel, playedInWindow, resolveStopEvent, type PlayedChip } from "../chip-plan";
import type { EngineContext } from "../engine-context";
import { freeTransfersDisplay } from "../transfers";
import type { ChipKind, TeamState } from "../team-state";

export interface Suggestion {
  text: string;
  /** Why this question, in the user's terms. */
  reason: string;
}

const MAX = 4;

export function suggestQuestions(ctx: EngineContext, team: TeamState, playedChips: PlayedChip[]): Suggestion[] {
  const out: Suggestion[] = [];
  const name = (id: number) => ctx.rowById.get(id)?.web_name ?? `player ${id}`;
  const full = team.players.length === ctx.rules.squadSize;

  if (full) {
    // Players with doubt over playing, worst first.
    const flagged = team.players
      .map((p) => ({ id: p.playerId, avail: ctx.availabilityOf(p.playerId), news: ctx.rowById.get(p.playerId)?.news ?? "" }))
      .filter((p) => p.avail < 1)
      .sort((a, b) => a.avail - b.avail);

    for (const p of flagged.slice(0, 2)) {
      out.push({
        text: `${name(p.id)} is a doubt. Should I replace ${name(p.id)}?`,
        reason: `${Math.round(p.avail * 100)}% likely to play${p.news ? `: ${p.news}` : ""}`,
      });
    }

    const captainDoubt = team.captain !== null ? ctx.availabilityOf(team.captain) : 1;
    if (team.captain !== null && captainDoubt < 1 && !flagged.slice(0, 2).some((p) => p.id === team.captain)) {
      out.push({
        text: `Who should I captain instead of ${name(team.captain)}?`,
        reason: `Your captain is ${Math.round(captainDoubt * 100)}% likely to play`,
      });
    }

    const ft = freeTransfersDisplay(team, ctx.nextEvent);
    if (ft.kind === "unlimited") {
      out.push({ text: "I have unlimited free transfers. What should I do with them?", reason: "Your free transfers are unlimited this gameweek" });
    } else if (ft.n >= 2) {
      out.push({ text: `I have ${ft.n} free transfers. How should I use them?`, reason: `You are carrying ${ft.n} free transfers` });
    }

    // The chip window that closes soonest and has not been used.
    const open = CHIP_KINDS.flatMap((chip: ChipKind) =>
      ctx.chipDefinitions
        .filter((d) => d.name === chip && d.startEvent <= ctx.nextEvent && ctx.nextEvent <= resolveStopEvent(d, ctx.lastEvent))
        .filter((d) => !playedInWindow(chip, d, playedChips, ctx.lastEvent))
        .map((d) => ({ chip, stop: resolveStopEvent(d, ctx.lastEvent) })),
    ).sort((a, b) => a.stop - b.stop);
    if (open[0]) {
      const label = chipLabel(open[0].chip);
      out.push({
        text: `My ${label} is still unused. When should I play it?`,
        reason: `${label} is open until GW${open[0].stop}`,
      });
    }
  }

  // Always available, and what most people ask first.
  const generic: Suggestion[] = [
    { text: "What changes should I make to my team to improve it?", reason: "A review of your squad against the transfer planner" },
    { text: "What chips should I play and when?", reason: "Values each chip over the rest of the season" },
  ];
  for (const g of generic) if (!out.some((o) => o.text === g.text)) out.push(g);

  return out.slice(0, MAX);
}
