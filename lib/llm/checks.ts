// Post-checks on the model's final answer, run in code because the system
// prompt can only ask. Each check is a heuristic and says so: a finding means
// "look at this", never "this is wrong". Used two ways: runAgent reports the
// findings to the UI, and the golden tests (tests/golden.test.ts) pin the
// behaviour on fixed transcripts.

export type FindingKind = "ungrounded-number" | "contradicts-squad" | "bare-net" | "chip-line-unnamed" | "no-tools" | "truncated" | "narration-dropped" | "narration-failed";

export interface Finding {
  kind: FindingKind;
  detail: string;
}

export interface CheckInput {
  /** The model's final answer. */
  answer: string;
  /** Tool names called this turn, in order. */
  toolsCalled: string[];
  /** Raw JSON strings the tools returned this turn. */
  toolResults: string[];
  /** Other text whose numbers the answer may legitimately repeat: the user's question, tool arguments. */
  context?: string[];
  /** The rules' squad size (15). Lets the check tell a complete squad from an incomplete one. */
  squadSize?: number;
}

const CHIP_NAMES = /bench boost|triple captain|free hit|wildcard/i;
const NUMBER = /(?<![\w.])\d+(?:\.\d+)?/g;

/** Numbers in `text`, as written. Gameweek labels, dates and years are not figures the engines produce. */
export function numbersIn(text: string): { raw: string; value: number; decimals: number }[] {
  const cleaned = text
    .replace(/\b\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+Z?)?/g, " ")
    .replace(/\b\d{4}\/\d{2,4}\b/g, " ")
    .replace(/\bGW\s?\d+(?:\s*[-–]\s*(?:GW\s?)?\d+)?/gi, " ")
    .replace(/\bgameweeks?\s+\d+(?:\s*(?:-|–|to|and)\s*\d+)?/gi, " ");
  return [...cleaned.matchAll(NUMBER)].map((m) => ({
    raw: m[0],
    value: Number(m[0]),
    decimals: m[0].includes(".") ? m[0].split(".")[1].length : 0,
  }));
}

/**
 * Figures the model is expected to copy rather than compute: anything with a
 * decimal point, and whole numbers of 11 or more (counts of points, percent).
 * Small whole numbers are left alone; they are mostly counts like "2 transfers".
 */
function isFigure(n: { value: number; decimals: number }): boolean {
  return n.decimals > 0 || (n.value >= 11 && n.value < 1900);
}

/** A model figure is grounded if some source number matches it at the precision the model wrote. */
function grounded(n: { value: number; decimals: number }, sources: number[]): boolean {
  const tol = 0.5 * 10 ** -n.decimals + 1e-9;
  return sources.some((s) => Math.abs(s - n.value) < tol);
}

export function checkAnswer(input: CheckInput): Finding[] {
  const findings: Finding[] = [];
  const answer = input.answer;
  if (!answer.trim()) return findings;

  // 1. Numbers the model wrote that no tool returned: the sign of arithmetic or memory.
  const sources = [...input.toolResults, ...(input.context ?? [])].flatMap((t) => numbersIn(t).map((n) => Math.abs(n.value)));
  if (input.toolsCalled.length === 0) {
    if (numbersIn(answer).some(isFigure)) {
      findings.push({ kind: "no-tools", detail: "The answer quotes figures but no tool was called this turn." });
    }
  } else {
    const loose = numbersIn(answer)
      .filter(isFigure)
      .filter((n) => !grounded({ value: Math.abs(n.value), decimals: n.decimals }, sources));
    const uniq = [...new Set(loose.map((n) => n.raw))];
    if (uniq.length > 0) {
      findings.push({
        kind: "ungrounded-number",
        detail: `Figures not found in the tool results: ${uniq.slice(0, 6).join(", ")}${uniq.length > 6 ? ", ..." : ""}.`,
      });
    }
  }

  // 2. A net figure with no costs beside it. The prompt asks for "+8.5 xP - 8 hit - 0.2 risk = +0.3". A line is
  // let through only when it carries a cost term; "net gain of +15.8 xP" has xP but no costs, so it is still bare.
  for (const line of answer.split("\n")) {
    if (/\bnet\b[^.\n]{0,25}[+-]?\d/i.test(line) && !/\bhit\b/i.test(line) && !/\brisk\b/i.test(line)) {
      findings.push({ kind: "bare-net", detail: `A net figure is given without its terms: "${line.trim().slice(0, 80)}"` });
      break;
    }
  }

  // 3. In a chip answer, every list item or table row that names a gameweek also names its chip.
  if (input.toolsCalled.includes("evaluate_chips")) {
    const bad = answer
      .split("\n")
      .filter((l) => /^\s*(?:[-*]|\d+[.)]|\|)/.test(l))
      .filter((l) => /\bGW\s?\d+|\bgameweek\s+\d+/i.test(l) && !CHIP_NAMES.test(l));
    if (bad.length > 0) {
      findings.push({
        kind: "chip-line-unnamed",
        detail: `A line names a gameweek without naming its chip: "${bad[0].trim().slice(0, 80)}"`,
      });
    }
  }

  // 4. The answer says the squad is incomplete, empty or a different size, when get_squad returned a full one.
  // Small models misread a long player list this way, then refuse to help. Only a squad of exactly the rules' size is
  // treated as certain: a genuinely short draft is described by get_squad's own note, and stays unflagged.
  const size = squadSizeReturned(input.toolResults);
  if (size !== null && input.squadSize !== undefined && size === input.squadSize) {
    const claim = squadClaim(answer, size);
    if (claim) {
      findings.push({
        kind: "contradicts-squad",
        detail: `The answer says "${claim}", but get_squad returned ${size} players, a full squad. Check the tool row.`,
      });
    }
  }

  return findings;
}

/** The number of players in the last get_squad-shaped result, or null when none was returned. */
function squadSizeReturned(results: string[]): number | null {
  let size: number | null = null;
  for (const r of results) {
    try {
      const v = JSON.parse(r) as { players?: unknown; draft?: unknown; next_gameweek?: unknown };
      if (Array.isArray(v.players) && "draft" in v && "next_gameweek" in v) size = v.players.length;
    } catch {
      /* not JSON: a truncated or error result */
    }
  }
  return size;
}

/** A phrase in `answer` that contradicts a squad of `size`, or null. */
function squadClaim(answer: string, size: number): string | null {
  const incomplete =
    /\b(?:squad|draft|roster|team)\b[^.\n]{0,60}\b(?:incomplete|not complete|empty|has no players|missing players)\b/i.exec(answer) ??
    /\b(?:incomplete|empty)\s+(?:squad|draft|roster)\b/i.exec(answer);
  if (incomplete) return incomplete[0];
  // A stated count of the squad's players that is not the real one: "your squad has 12 players", "only 13 players listed".
  for (const m of answer.matchAll(/\b(?:squad|draft|roster|team)\b[^.\n]{0,40}?\b(\d+)\s+players\b|\bonly\s+(\d+)\s+(?:of\s+\d+\s+)?players\s+(?:listed|shown|returned|found|in)\b/gi)) {
    const n = Number(m[1] ?? m[2]);
    if (n !== size) return m[0];
  }
  return null;
}
