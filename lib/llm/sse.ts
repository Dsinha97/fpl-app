// Server-sent events, read from a fetch Response. All three providers stream this way: blank-line separated events,
// each with optional `event:` and one or more `data:` lines. A `data: [DONE]` line (OpenAI style) ends the stream.

import { ProviderError } from "./types";

export interface SseEvent {
  /** The `event:` name, or "" when the stream does not send one (OpenAI and Gemini do not). */
  event: string;
  data: string;
}

/** Calls `onEvent` for each event as it arrives. Resolves when the stream ends. Aborting the request rejects as "aborted". */
export async function readSse(res: Response, onEvent: (e: SseEvent) => void): Promise<void> {
  if (!res.body) throw new ProviderError("server", "The provider sent no stream.");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const flush = (block: string): boolean => {
    let event = "";
    const data: string[] = [];
    for (const raw of block.split("\n")) {
      const line = raw.replace(/\r$/, "");
      if (!line || line.startsWith(":")) continue; // blank, or a comment used as a keep-alive
      const colon = line.indexOf(":");
      const field = colon < 0 ? line : line.slice(0, colon);
      const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
      if (field === "event") event = value;
      else if (field === "data") data.push(value);
    }
    if (data.length === 0) return false;
    const joined = data.join("\n");
    if (joined === "[DONE]") return true;
    onEvent({ event, data: joined });
    return false;
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: true });
      // Events end at a blank line; normalise CRLF first so both endings split the same way.
      buffer = buffer.replace(/\r\n/g, "\n");
      let cut: number;
      while ((cut = buffer.indexOf("\n\n")) >= 0) {
        const block = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        if (flush(block)) return;
      }
      if (done) {
        if (buffer.trim()) flush(buffer);
        return;
      }
    }
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    if ((err instanceof DOMException && err.name === "AbortError") || (err instanceof Error && err.name === "AbortError")) {
      throw new ProviderError("aborted", "Stopped.");
    }
    throw new ProviderError("network", "The connection to the provider dropped before the answer finished. Try again.");
  } finally {
    reader.releaseLock?.();
  }
}
