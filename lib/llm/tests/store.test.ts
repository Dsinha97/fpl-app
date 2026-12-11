import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { compactHistory, decryptKey, encryptKey, forgetSettings, loadHistory, loadSettings, saveHistory, saveSettings, trimHistory, unlockSettings } from "../store";
import type { ChatMessage, ProviderConfig } from "../types";

const BIG = JSON.stringify({ players: "p".repeat(2000) });
const turnWith = (n: number, tool = "get_squad", content = BIG): ChatMessage[] => [
  { role: "user", text: `q${n}` },
  { role: "assistant", text: "", toolCalls: [{ id: `c${n}`, name: tool, args: {} }] },
  { role: "tool", results: [{ id: `c${n}`, name: tool, content }] },
  { role: "assistant", text: `a${n}` },
];

test("compactHistory stubs earlier turns' big results and keeps the latest turn whole", () => {
  const out = compactHistory([...turnWith(1), ...turnWith(2)]);
  const first = out[2];
  const second = out[6];
  assert.ok(first.role === "tool" && /dropped to save space/.test(first.results[0].content));
  assert.ok(first.role === "tool" && first.results[0].content.length < 300);
  assert.ok(second.role === "tool" && second.results[0].content === BIG);
});

test("compactHistory keeps propose_action results, small results and every question and answer", () => {
  const msgs = [...turnWith(1, "propose_action", BIG), ...turnWith(2, "get_news", '{"items":[]}'), ...turnWith(3)];
  const out = compactHistory(msgs);
  assert.ok(out[2].role === "tool" && out[2].results[0].content === BIG);
  assert.ok(out[6].role === "tool" && out[6].results[0].content === '{"items":[]}');
  assert.deepEqual(
    out.filter((m) => m.role !== "tool"),
    msgs.filter((m) => m.role !== "tool"),
  );
});

test("compactHistory keeps the call ids and the error flag, so the thread stays valid", () => {
  const msgs: ChatMessage[] = [
    { role: "user", text: "q1" },
    { role: "tool", results: [{ id: "x", name: "plan_transfers", content: BIG, isError: true }] },
    { role: "user", text: "q2" },
  ];
  const r = compactHistory(msgs)[1];
  assert.ok(r.role === "tool" && r.results[0].id === "x" && r.results[0].isError === true);
});

test("compactHistory with keepLast 0 stubs everything and does not touch the input", () => {
  const msgs = turnWith(1);
  const before = JSON.stringify(msgs);
  const out = compactHistory(msgs, 0);
  assert.ok(out[2].role === "tool" && /dropped/.test(out[2].results[0].content));
  assert.equal(JSON.stringify(msgs), before);
});

// ---------------------------------------------------------- saveHistory quota

class FakeStorage {
  data = new Map<string, string>();
  /** Writes longer than this throw, as a full browser quota does. */
  limit = Infinity;
  setItem(k: string, v: string) {
    if (v.length > this.limit) throw new DOMException("full", "QuotaExceededError");
    this.data.set(k, v);
  }
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

function withStorage(limit: number, fn: (s: FakeStorage) => void) {
  const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const fake = new FakeStorage();
  fake.limit = limit;
  Object.defineProperty(globalThis, "localStorage", { value: fake, configurable: true });
  try {
    fn(fake);
  } finally {
    if (real) Object.defineProperty(globalThis, "localStorage", real);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

test("saveHistory stores a compacted thread and says so", () => {
  withStorage(Infinity, () => {
    const msgs = [...turnWith(1), ...turnWith(2)];
    assert.equal(saveHistory(msgs), true);
    const back = loadHistory();
    assert.ok(back[2].role === "tool" && /dropped/.test(back[2].results[0].content));
    assert.ok(back[6].role === "tool" && back[6].results[0].content === BIG);
  });
});

test("saveHistory falls back to dropping the latest turn's raw results when storage is tight", () => {
  const msgs = [...turnWith(1), ...turnWith(2)];
  const tight = JSON.stringify(compactHistory(msgs, 1)).length - 100;
  withStorage(tight, () => {
    assert.equal(saveHistory(msgs), true);
    const back = loadHistory();
    assert.ok(back[6].role === "tool" && /dropped/.test(back[6].results[0].content));
  });
});

test("saveHistory returns false when even the smallest form does not fit", () => {
  withStorage(10, () => {
    assert.equal(saveHistory(turnWith(1)), false);
  });
});

const u = (n: number): ChatMessage => ({ role: "user", text: `q${n}` });
const a = (n: number): ChatMessage => ({ role: "assistant", text: `a${n}` });
const t = (id: string): ChatMessage => ({ role: "tool", results: [{ id, name: "x", content: "{}" }] });

test("a short thread is returned as is", () => {
  const h = [u(1), a(1)];
  assert.deepEqual(trimHistory(h), h);
});

test("a long thread is cut from the front to 60 and starts on a user message", () => {
  const h: ChatMessage[] = [];
  for (let i = 0; i < 40; i++) h.push(u(i), a(i), t(`c${i}`));
  const out = trimHistory(h);
  assert.ok(out.length <= 60);
  assert.equal(out[0].role, "user");
});

test("a cut that would leave an orphan tool result drops it", () => {
  const h: ChatMessage[] = [u(0), ...Array.from({ length: 59 }, (_, i) => (i % 2 ? a(i) : t(`c${i}`)))];
  h.push(u(99), a(99));
  const out = trimHistory(h);
  assert.equal(out[0].role, "user");
  assert.equal(out[0].role === "user" && out[0].text, "q99");
});

// ------------------------------------------------------------ where the API key lives

function memoryStorage(): Storage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}
let local = memoryStorage();
let session = memoryStorage();
beforeEach(() => {
  local = memoryStorage();
  session = memoryStorage();
  (globalThis as { localStorage?: unknown }).localStorage = local;
  (globalThis as { sessionStorage?: unknown }).sessionStorage = session;
});

const KEY = "sk-test-key-123";
const cfg = (over: Partial<ProviderConfig> = {}): ProviderConfig => ({ kind: "openai", apiKey: KEY, model: "gpt-x", lite: false, ...over });
const stored = () => [...local.map.values()].join("\n");

const PASS = "correct horse battery";

test("key storage: not remembered means the key is in the session and nowhere in localStorage", async () => {
  await saveSettings(cfg({ remember: false }));
  assert.ok(!stored().includes(KEY), "never written to localStorage");
  assert.equal(session.getItem("fpl-chat-key-v1"), KEY);
  assert.deepEqual(loadSettings(), cfg({ remember: false, protected: false }), "loads whole in the same tab");
});

test("key storage: in a new session the other settings survive and the key is empty", async () => {
  await saveSettings(cfg({ remember: false }));
  session.clear();
  const v = loadSettings();
  assert.equal(v?.apiKey, "");
  assert.equal(v?.model, "gpt-x");
  assert.equal(v?.remember, false);
});

test("key storage: remembered means ciphertext in localStorage, never the key", async () => {
  await saveSettings(cfg({ remember: true }), PASS);
  assert.ok(!stored().includes(KEY), "no plain text on disk");
  assert.match(stored(), /"keyEnc"/);
  assert.equal(loadSettings()?.apiKey, KEY, "the session copy is there in the same tab");
  assert.equal(loadSettings()?.protected, true);
});

test("key storage: a remembered key in a new session is locked until the right passphrase is given", async () => {
  await saveSettings(cfg({ remember: true }), PASS);
  session.clear();
  const locked = loadSettings();
  assert.equal(locked?.apiKey, "");
  assert.equal(locked?.protected, true);
  assert.equal(await unlockSettings("wrong passphrase!"), null);
  assert.equal(loadSettings()?.apiKey, "", "a wrong passphrase unlocks nothing");
  assert.equal((await unlockSettings(PASS))?.apiKey, KEY);
  assert.equal(session.getItem("fpl-chat-key-v1"), KEY, "kept for this tab");
});

test("key storage: encryption round trip, a fresh salt each time, and tampering is refused", async () => {
  const a = await encryptKey(KEY, PASS);
  const b = await encryptKey(KEY, PASS);
  assert.notEqual(a.ct, b.ct);
  assert.notEqual(a.salt, b.salt);
  assert.equal(await decryptKey(a, PASS), KEY);
  assert.equal(await decryptKey(a, "another passphrase"), null);
  const flipped = { ...a, ct: a.ct.replace(/.$/, a.ct.endsWith("A") ? "B" : "A") };
  assert.equal(await decryptKey(flipped, PASS), null, "AES-GCM authenticates the data");
});

test("key storage: saving remembered without a passphrase is refused, unless the encrypted key is unchanged", async () => {
  await assert.rejects(saveSettings(cfg({ remember: true })), /passphrase is needed/);
  await assert.rejects(saveSettings(cfg({ remember: true }), "short"), /at least 8/);
  await saveSettings(cfg({ remember: true }), PASS);
  const before = stored();
  await saveSettings(cfg({ remember: true, lite: true })); // same key, session copy present: ciphertext kept
  assert.equal(JSON.parse(stored()).keyEnc.ct, JSON.parse(before).keyEnc.ct);
  assert.equal(loadSettings()?.lite, true);
  await assert.rejects(saveSettings(cfg({ remember: true, apiKey: "sk-another" })), /passphrase is needed/, "a changed key needs a passphrase");
});

test("key storage: switching a remembered key to not remembered removes the ciphertext", async () => {
  await saveSettings(cfg({ remember: true }), PASS);
  await saveSettings(cfg({ remember: false }));
  assert.ok(!/keyEnc/.test(stored()));
  assert.ok(!stored().includes(KEY));
});

test("key storage: a provider with no key remembers without a passphrase", async () => {
  await saveSettings(cfg({ kind: "openai-compatible", apiKey: "", baseUrl: "http://localhost:11434/v1", remember: true }));
  assert.equal(loadSettings()?.protected, false);
  assert.ok(!/keyEnc/.test(stored()));
});

test("key storage: a plain-text config saved by an earlier version still loads, and the next save encrypts it", async () => {
  local.setItem("fpl-chat-settings-v1", JSON.stringify({ kind: "anthropic", apiKey: KEY, model: "claude-x", lite: true }));
  const v = loadSettings();
  assert.equal(v?.apiKey, KEY);
  assert.equal(v?.remember, true);
  assert.equal(v?.protected, false);
  await saveSettings({ ...v!, remember: true }, PASS);
  assert.ok(!stored().includes(KEY), "the plain-text copy is gone");
});

test("key storage: Forget key clears both places", async () => {
  await saveSettings(cfg({ remember: false }));
  forgetSettings();
  assert.equal(loadSettings(), null);
  assert.equal(session.getItem("fpl-chat-key-v1"), null);
  await saveSettings(cfg({ remember: true }), PASS);
  forgetSettings();
  assert.equal(stored(), "");
  assert.equal(session.getItem("fpl-chat-key-v1"), null);
});

test("key storage: blocked sessionStorage does not throw", async () => {
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {
      throw new Error("blocked");
    },
  };
  await assert.doesNotReject(saveSettings(cfg({ remember: false })));
  assert.equal(loadSettings()?.apiKey, "");
  assert.doesNotThrow(() => forgetSettings());
});
