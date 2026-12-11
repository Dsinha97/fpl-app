// A turn that fails or is stopped part-way has still run tools. Those rows and results are the user's: they show
// what the engines returned and cost real time. This keeps them, and says plainly that no answer followed.

import { ProviderError, type ChatMessage } from "./types";

/** Thrown in place of the original error when a turn produced finished tool work before it failed. */
export class PartialTurnError extends Error {
  constructor(
    /** What actually went wrong, as the panel shows it. */
    readonly original: unknown,
    /** Messages safe to append to the history: complete tool exchanges, then a note that no answer followed. */
    readonly salvaged: ChatMessage[],
  ) {
    super(original instanceof Error ? original.message : String(original));
    this.name = "PartialTurnError";
  }
}

/** Message text stored in place of the answer that never came. */
export function stoppedNote(err: unknown): string {
  if (err instanceof ProviderError && err.kind === "aborted") return "Stopped before an answer. The tool results above are what had finished.";
  return `No answer followed: ${err instanceof Error ? err.message : "something went wrong"} The tool results above are what had finished.`;
}

/**
 * Cuts `produced` back to its last complete tool exchange (a tool message answering the assistant message before it)
 * and adds the note. Returns null when no tool work finished, so there is nothing worth keeping.
 */
export function salvage(produced: ChatMessage[], err: unknown): ChatMessage[] | null {
  let end = -1;
  for (let i = produced.length - 1; i >= 0; i--) {
    if (produced[i].role === "tool") {
      end = i;
      break;
    }
  }
  if (end < 0) return null;
  return [...produced.slice(0, end + 1), { role: "assistant", text: stoppedNote(err) }];
}

/** The error to throw out of a turn: the original when nothing is worth keeping, else one carrying the kept work. */
export function withSalvage(produced: ChatMessage[], err: unknown): unknown {
  if (err instanceof PartialTurnError) return err;
  const kept = salvage(produced, err);
  return kept ? new PartialTurnError(err, kept) : err;
}
