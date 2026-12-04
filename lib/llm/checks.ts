// Post-checks on the model's final answer, run in code because the system
// prompt can only ask. Each check is a heuristic and says so: a finding means
// "look at this", never "this is wrong". Used two ways: runAgent reports the
// findings to the UI, and the golden tests (tests/golden.test.ts) pin the
// behaviour on fixed transcripts.

export type FindingKind = "ungrounded-number" | "bare-net" | "chip-line-unnamed" | "no-tools" | "truncated" | "narration-dropped" | "narration-failed";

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

  // 2. A net figure with no terms beside it. The prompt asks for "+8.5 xP - 8 hit - 0.2 risk = +0.3".
  for (const line of answer.split("\n")) {
    if (/\bnet\b[^.\n]{0,25}[+-]?\d/i.test(line) && !/\bxP\b/.test(line) && !/\bhit\b/i.test(line)) {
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

  return findings;
}
