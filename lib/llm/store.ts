// Chat settings and history, both in this browser and nowhere else. The API key is never sent to this app's server
// or to Supabase; it goes only to the provider the user picked. The key lives in this tab's sessionStorage (the
// default, gone when the tab closes), or, when the user chooses "Remember", in localStorage encrypted with a
// passphrase they type once per session. A plain-text copy is never written; only one saved by an earlier version
// can still be read.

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

// ---------------------------------------------------------------- the remembered key, encrypted

/** An API key encrypted with a passphrase: AES-GCM, the encryption key derived by PBKDF2. Nothing here is secret. */
interface EncryptedKey {
  v: 1;
  salt: string;
  iv: string;
  ct: string;
}

/** Slows down guessing a passphrase from a copy of the browser profile. */
const PBKDF2_ITERATIONS = 250_000;
/** Short passphrases fall quickly to guessing; the form enforces this. */
export const MIN_PASSPHRASE = 8;

const b64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptKey(apiKey: string, passphrase: string): Promise<EncryptedKey> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, new TextEncoder().encode(apiKey)));
  return { v: 1, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

/** The key, or null when the passphrase is wrong or the data was altered (AES-GCM authenticates both). */
export async function decryptKey(enc: EncryptedKey, passphrase: string): Promise<string | null> {
  try {
    const key = await deriveKey(passphrase, unb64(enc.salt));
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(enc.iv) as BufferSource }, key, unb64(enc.ct) as BufferSource);
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

/** What is in localStorage: the config without its key, plus the encrypted key when one was remembered. */
type StoredSettings = ProviderConfig & { keyEnc?: EncryptedKey };

function readStored(): StoredSettings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as StoredSettings;
    return v && typeof v.kind === "string" && typeof v.model === "string" ? v : null;
  } catch {
    return null;
  }
}

/**
 * The saved config with its key. Where the key comes from depends on how it was saved:
 * - not remembered: this tab's session, empty in a new session (ask for the key again);
 * - remembered with a passphrase (`protected`): this tab's session once unlocked, empty until then (ask for the passphrase);
 * - saved as plain text by an earlier version: read as it is, and replaced by an encrypted copy on the next save.
 */
export function loadSettings(): ProviderConfig | null {
  const stored = readStored();
  if (!stored) return null;
  const { keyEnc, ...cfg } = stored;
  if (cfg.remember === false) return { ...cfg, apiKey: sessionGet(), protected: false };
  if (keyEnc) return { ...cfg, apiKey: sessionGet(), remember: true, protected: true };
  return { ...cfg, remember: true, protected: false };
}

/**
 * Saves the config.
 * - `remember` false: the key is kept for this tab only and never written to localStorage.
 * - `remember` true: the key is encrypted with `passphrase` and only the ciphertext is written. Without a passphrase, an
 *   already-encrypted key that has not changed is kept as it is; anything else throws. A provider with no key (a
 *   local server) has nothing to encrypt.
 */
export async function saveSettings(cfg: ProviderConfig, passphrase?: string): Promise<void> {
  const { protected: _ignored, ...rest } = cfg;
  void _ignored;
  if (cfg.remember === false) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...rest, apiKey: "", remember: false }));
    sessionSet(cfg.apiKey || null);
    return;
  }
  let keyEnc: EncryptedKey | undefined;
  if (cfg.apiKey) {
    if (passphrase) {
      if (passphrase.length < MIN_PASSPHRASE) throw new Error(`The passphrase needs at least ${MIN_PASSPHRASE} characters.`);
      keyEnc = await encryptKey(cfg.apiKey, passphrase);
    } else {
      const prior = readStored()?.keyEnc;
      if (!prior || cfg.apiKey !== sessionGet()) throw new Error("A passphrase is needed to remember the key.");
      keyEnc = prior;
    }
  }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...rest, apiKey: "", remember: true, ...(keyEnc ? { keyEnc } : {}) }));
  sessionSet(cfg.apiKey || null);
}

/** Decrypts the remembered key with the passphrase and keeps it for this tab. Null when the passphrase is wrong. */
export async function unlockSettings(passphrase: string): Promise<ProviderConfig | null> {
  const keyEnc = readStored()?.keyEnc;
  if (!keyEnc) return loadSettings();
  const key = await decryptKey(keyEnc, passphrase);
  if (key === null) return null;
  sessionSet(key);
  return loadSettings();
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
