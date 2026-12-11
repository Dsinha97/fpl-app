// Chat settings and history, both in this browser and nowhere else. The API key is never sent to this app's server
// or to Supabase; it goes only to the provider the user picked. The key itself lives in one of two places, the
// user's choice ("Remember this key"): this tab's sessionStorage (the default, gone when the tab closes) or
// localStorage next to the other settings.

import type { AppliedRecord } from "./actions";
import type { ChatMessage, ProviderConfig } from "./types";

const SETTINGS_KEY = "fpl-chat-settings-v1";
const SESSION_KEY_NAME = "fpl-chat-key-v1";
const HISTORY_KEY = "fpl-chat-history-v1";
/** Keeps localStorage and the model's context bounded. Oldest messages go first. */
const HISTORY_CAP = 60;

function sessionGet(): string {
  try {
    return sessionStorage.getItem(SESSION_KEY_NAME) ?? "";
  } catch {
    return "";
  }
}

function sessionSet(key: string | null): void {
  try {
    if (key) sessionStorage.setItem(SESSION_KEY_NAME, key);
    else sessionStorage.removeItem(SESSION_KEY_NAME);
  } catch {
    /* sessionStorage blocked: the key then lasts only until the page is reloaded */
  }
}

/**
 * The saved config with its key. When the key was not remembered, it comes from this tab's session, and is empty in a
 * new tab or after the browser was closed: the caller must ask for it again.
 */
export function loadSettings(): ProviderConfig | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as ProviderConfig;
    if (!v || typeof v.kind !== "string" || typeof v.model !== "string") return null;
    // A config saved before the option existed had its key in localStorage, so it counts as remembered.
    if (v.remember === false) return { ...v, apiKey: sessionGet() };
    return { ...v, remember: true };
  } catch {
    return null;
  }
}

/** Saves the config. With `remember` false, the key is kept for this tab only and never written to localStorage. */
export function saveSettings(cfg: ProviderConfig): void {
  const remember = cfg.remember !== false;
  if (remember) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...cfg, remember: true }));
    sessionSet(null);
  } else {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...cfg, apiKey: "", remember: false }));
    sessionSet(cfg.apiKey || null);
  }
}

/** "Forget key": removes the key, wherever it is kept, and the chosen model. History stays until cleared. */
export function forgetSettings(): void {
  localStorage.removeItem(SETTINGS_KEY);
  sessionSet(null);
}

export function loadHistory(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const v = raw ? (JSON.parse(raw) as ChatMessage[]) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Trim from the front, then drop leading messages until the thread starts on a user message (tool results without their call are invalid for every provider). */
export function trimHistory(messages: ChatMessage[]): ChatMessage[] {
  let out = messages.length > HISTORY_CAP ? messages.slice(messages.length - HISTORY_CAP) : messages;
  while (out.length > 0 && out[0].role !== "user") out = out.slice(1);
  return out;
}

/** Tool results longer than this in an earlier turn are replaced by a stub. */
const STUB_OVER = 400;

/**
 * Earlier turns keep the question and the answer but not the engines' raw output.
 * Two reasons: every turn replays the whole thread to the model, and a
 * get_squad or plan_transfers result from before the user applied a change
 * describes a squad that no longer exists. The model is told to call the tool
 * again. propose_action results stay whole: the Apply cards are rebuilt from them.
 * `keepLast` is how many of the latest user turns stay in full (1 = only the current one).
 */
export function compactHistory(messages: ChatMessage[], keepLast = 1): ChatMessage[] {
  const userIdx = messages.flatMap((m, i) => (m.role === "user" ? [i] : []));
  const cutoff = keepLast <= 0 ? messages.length : userIdx.length >= keepLast ? userIdx[userIdx.length - keepLast] : 0;
  return messages.map((m, i) => {
    if (m.role !== "tool" || i >= cutoff) return m;
    return {
      ...m,
      results: m.results.map((r) =>
        r.name === "propose_action" || r.content.length <= STUB_OVER
          ? r
          : {
              ...r,
              content: JSON.stringify({
                omitted: `Earlier ${r.name} result (${r.content.length} characters) dropped to save space. It may be out of date: call ${r.name} again if you need it.`,
              }),
            },
      ),
    };
  });
}

/**
 * Saves the thread, compacted. Returns false if the browser refused to store it
 * even after dropping every earlier tool result, so the caller can tell the user
 * that this chat will not survive a reload.
 */
export function saveHistory(messages: ChatMessage[]): boolean {
  const trimmed = trimHistory(messages);
  for (const keep of [1, 0]) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(compactHistory(trimmed, keep)));
      return true;
    } catch {
      /* storage full or blocked: try again with less */
    }
  }
  return false;
}

export function clearHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
}

// ---------------------------------------------------------------- applied actions

const APPLIED_KEY = "fpl-chat-applied-v1";
const APPLIED_CAP = 30;

/** Proposals the user has applied, with what is needed to undo each. Keyed by proposal id. */
export function loadApplied(): Record<string, AppliedRecord> {
  try {
    const raw = localStorage.getItem(APPLIED_KEY);
    const v = raw ? (JSON.parse(raw) as Record<string, AppliedRecord>) : {};
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function saveApplied(all: Record<string, AppliedRecord>): void {
  const kept = Object.values(all)
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-APPLIED_CAP);
  try {
    localStorage.setItem(APPLIED_KEY, JSON.stringify(Object.fromEntries(kept.map((r) => [r.proposalId, r]))));
  } catch {
    /* storage full or blocked */
  }
}
