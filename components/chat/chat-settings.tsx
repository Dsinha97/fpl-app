"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Alert } from "@/components/ui/alert";
import { SYSTEM_PROMPT } from "@/lib/llm/agent";
import { describeInfo, fullModeOverheadTokens, fullModeWarning, liteRecommended, type ModelInfo } from "@/lib/llm/model-info";
import { browserBlockedHint, guessProvider, listModels, modelInfo, PRESETS, presetFor, type ProviderPreset } from "@/lib/llm/providers";
import { TOOLS } from "@/lib/llm/tools";
import { MIN_PASSPHRASE } from "@/lib/llm/store";
import { ProviderError, type ProviderConfig } from "@/lib/llm/types";

/** Computed once: what full mode sends before the user's question. */
const FULL_MODE_OVERHEAD = fullModeOverheadTokens(SYSTEM_PROMPT, TOOLS);

const FIELD =
  "min-h-11 w-full rounded-lg border border-input-strong bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50";
const LABEL = "mb-1 block text-sm font-medium";

/**
 * Provider, key and model. Pick a provider (or let the key's prefix pick it),
 * paste the key, and the model list loads from that provider with that key. The
 * key stays in this browser and goes only to the chosen provider.
 */
export function ChatSettings({
  initial,
  onSave,
  onForget,
  onCancel,
  keyMissing = false,
}: {
  initial: ProviderConfig | null;
  /** The saved config was not remembered and this is a new session: the key has to be entered again. */
  keyMissing?: boolean;
  /** `passphrase` is given when the key is remembered and has to be (re-)encrypted. */
  onSave: (cfg: ProviderConfig, passphrase?: string) => void | Promise<void>;
  onForget: () => void;
  onCancel?: () => void;
}) {
  const [preset, setPreset] = useState<ProviderPreset>(initial ? presetFor(initial) : PRESETS[0]);
  const [apiKey, setApiKey] = useState(initial?.apiKey ?? "");
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? preset.baseUrl ?? "");
  const [model, setModel] = useState(initial?.model ?? "");
  const [models, setModels] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guessed, setGuessed] = useState<string | null>(null);
  const [lite, setLite] = useState(initial?.lite ?? false);
  // Off for a new setup: the key then lasts for this tab only. An older saved config counts as remembered.
  const [remember, setRemember] = useState(initial ? initial.remember !== false : false);
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const liteTouched = useRef(initial?.lite !== undefined);
  const run = useRef(0);

  const custom = preset.id === "custom";
  const effectiveUrl = custom ? baseUrl.trim().replace(/\/+$/, "") : (preset.baseUrl ?? "");
  const blocked = preset.kind === "openai-compatible" ? browserBlockedHint(effectiveUrl) : null;
  const ready = (preset.needsKey ? apiKey.trim().length > 0 : effectiveUrl.length > 0) && !loading && !blocked;

  async function load(p: ProviderPreset, key: string, url: string) {
    const id = ++run.current;
    setLoading(true);
    setError(null);
    try {
      const list = await listModels({ kind: p.kind, apiKey: key.trim(), baseUrl: url });
      if (id !== run.current) return;
      setModels(list);
      setModel((cur) => (cur && list.includes(cur) ? cur : (list[0] ?? "")));
      if (list.length === 0) setError("The provider returned no chat models.");
    } catch (err) {
      if (id !== run.current) return;
      setModels([]);
      setError(err instanceof ProviderError ? err.message : "Could not load models.");
    } finally {
      if (id === run.current) setLoading(false);
    }
  }

  // Reopening settings with a saved config: load its model list once.
  useEffect(() => {
    // Not with a missing key: the provider would only answer "rejected", before the user has typed anything.
    if (initial && !keyMissing) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void load(presetFor(initial), initial.apiKey, initial.baseUrl ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function choosePreset(next: ProviderPreset) {
    setPreset(next);
    setGuessed(null);
    setModels([]);
    setModel("");
    setError(null);
    const url = next.baseUrl ?? "";
    setBaseUrl(url);
    // A keyless local server has nothing to wait for: show its models straight away.
    if (!next.needsKey && url) void load(next, "", url);
  }

  function onKeyChange(value: string) {
    setApiKey(value);
    const g = guessProvider(value);
    if (!g) return;
    const match = PRESETS.find((p) => (g.baseUrl ? p.baseUrl === g.baseUrl : p.kind === g.kind && !p.baseUrl && p.id !== "custom"));
    if (match && match.id !== preset.id) {
      setPreset(match);
      setBaseUrl(match.baseUrl ?? "");
      setModels([]);
      setModel("");
    }
    setGuessed(g.label);
  }

  const small = /(?:^|[^a-z0-9.])e?(?:0\.5|1|1\.5|2|3|4)b\b/i.test(model) && !/-cloud$/i.test(model);

  // What the local server says about the chosen model (tools, context). Best effort: null for any other provider.
  const [info, setInfo] = useState<ModelInfo | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInfo(null);
    if (preset.kind !== "openai-compatible" || !model) return;
    const ctl = new AbortController();
    void modelInfo({ kind: preset.kind, baseUrl: effectiveUrl }, model, ctl.signal).then((i) => {
      if (!ctl.signal.aborted) setInfo(i);
    });
    return () => ctl.abort();
  }, [preset.kind, effectiveUrl, model]);

  // A small model, or one whose own report says full mode will not fit, starts in Lite mode the first time it is
  // picked; once the user has chosen, their choice stays.
  const wantsLite = small || liteRecommended(info);
  useEffect(() => {
    if (wantsLite && !liteTouched.current) {
      setLite(true);
    }
  }, [wantsLite]);
  const fullWarning = lite ? null : fullModeWarning(info, FULL_MODE_OVERHEAD);

  // A remembered key is stored encrypted, so it needs a passphrase, except when it is the already-encrypted key unchanged.
  const hasKey = apiKey.trim().length > 0;
  const keyUnchanged = !!initial?.protected && hasKey && apiKey.trim() === initial.apiKey;
  const needsPassphrase = remember && hasKey && !keyUnchanged;
  const passphraseProblem = !needsPassphrase
    ? null
    : passphrase.length < MIN_PASSPHRASE
      ? `At least ${MIN_PASSPHRASE} characters.`
      : passphrase !== confirm
        ? "The two passphrases differ."
        : null;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!model || passphraseProblem || saving) return;
        setSaving(true);
        setError(null);
        Promise.resolve(
          onSave(
            {
              kind: preset.kind,
              apiKey: apiKey.trim(),
              baseUrl: preset.kind === "openai-compatible" ? effectiveUrl : undefined,
              model,
              lite,
              remember,
            },
            needsPassphrase ? passphrase : undefined,
          ),
        )
          .catch((err) => setError(err instanceof Error ? err.message : "Could not save."))
          .finally(() => setSaving(false));
      }}
    >
      <Alert tone="info" icon={null}>
        Your key is kept in this browser only and sent only to the provider you choose below. This app&apos;s server never sees it.
      </Alert>
      {keyMissing && (
        <Alert tone="warning" title="Enter your key again">
          This key was not remembered, so it did not last past the end of your last session. Your provider and model are saved. Paste the key to continue.
        </Alert>
      )}

      <div>
        <label htmlFor="chat-provider" className={LABEL}>
          Provider
        </label>
        <select
          id="chat-provider"
          value={preset.id}
          onChange={(e) => choosePreset(PRESETS.find((p) => p.id === e.target.value) ?? PRESETS[0])}
          className={FIELD}
        >
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        {preset.hint && <p className="mt-1 text-sm text-muted-foreground">{preset.hint}</p>}
      </div>

      {custom && (
        <div>
          <label htmlFor="chat-base" className={LABEL}>
            Base URL
          </label>
          <input
            id="chat-base"
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://example.com/v1"
            className={`${FIELD} font-mono`}
          />
          <p className="mt-1 text-sm text-muted-foreground">The address up to and including /v1.</p>
        </div>
      )}

      {blocked && (
        <Alert tone="warning" title="Cannot be called from a web page">
          {blocked}
        </Alert>
      )}

      <div>
        <label htmlFor="chat-key" className={LABEL}>
          API key{!preset.needsKey && " (optional)"}
        </label>
        <input
          id="chat-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={apiKey}
          onChange={(e) => onKeyChange(e.target.value)}
          onBlur={() => ready && models.length === 0 && void load(preset, apiKey, effectiveUrl)}
          placeholder={preset.needsKey ? "Paste your key" : "Leave empty for a local server"}
          className={`${FIELD} font-mono`}
        />
        {guessed && <p className="mt-1 text-sm text-muted-foreground">Looks like {guessed} key, so the provider is set to match. Change it above if that is wrong.</p>}
      </div>

      {(preset.needsKey || apiKey.trim().length > 0) && (
        <div className="flex items-start gap-3">
          <input
            id="chat-remember"
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="mt-1 size-5 shrink-0"
          />
          <label htmlFor="chat-remember" className="text-sm">
            <span className="font-medium">Remember this key on this device.</span>{" "}
            <span className="text-muted-foreground">
              {remember
                ? "It is saved in this browser, encrypted with a passphrase you choose. You type the passphrase once each time you open the chat in a new session, and Forget key removes it."
                : "It is kept for this browser tab only, and you enter it again after closing the tab or the browser."}
            </span>
          </label>
        </div>
      )}

      {needsPassphrase && (
        <div className="space-y-3 rounded-lg border border-border p-3">
          <div>
            <label htmlFor="chat-passphrase" className={LABEL}>
              Passphrase
            </label>
            <input
              id="chat-passphrase"
              type="password"
              autoComplete="new-password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              className={FIELD}
            />
          </div>
          <div>
            <label htmlFor="chat-passphrase-confirm" className={LABEL}>
              Repeat the passphrase
            </label>
            <input
              id="chat-passphrase-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={FIELD}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            {passphraseProblem ?? "Looks good."} The passphrase is not saved anywhere. If you forget it, paste the key again. It protects the saved copy only: it does not stop a malicious script on the page.
          </p>
        </div>
      )}

      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <label htmlFor="chat-model" className="text-sm font-medium">
            Model
          </label>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 px-3"
            disabled={!ready}
            onClick={() => load(preset, apiKey, effectiveUrl)}
          >
            {loading ? <Spinner label="Loading models" /> : "Load models"}
          </Button>
        </div>
        <select
          id="chat-model"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          disabled={models.length === 0}
          className={`${FIELD} font-mono`}
        >
          {models.length === 0 && <option value="">{loading ? "Loading..." : "Load models to choose"}</option>}
          {models.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        {info && describeInfo(info) && <p className="mt-1 text-sm text-muted-foreground">{describeInfo(info)}</p>}
      </div>

      <div className="flex items-start gap-3">
        <input
          id="chat-lite"
          type="checkbox"
          checked={lite}
          onChange={(e) => {
            liteTouched.current = true;
            setLite(e.target.checked);
          }}
          className="mt-1 size-5 shrink-0"
        />
        <label htmlFor="chat-lite" className="text-sm">
          <span className="font-medium">Lite mode</span>, for small local models.
          <span className="block text-muted-foreground">
            The app runs its own engines and writes the answer itself; the model only adds a few plain words. It answers transfer, chip, news and squad questions, one at a time,
            and never needs tool calling.
          </span>
        </label>
      </div>
      {fullWarning && (
        <Alert tone="warning" title={fullWarning.title}>
          {fullWarning.text}
        </Alert>
      )}
      {/* The model's own report, when there is one, is better evidence than its name. */}
      {small && !lite && !info && (
        <Alert tone="warning" title="Small local model">
          Models this size often fail at tool calling, which the full chat depends on. Expect wrong or empty answers, or turn on Lite mode.
        </Alert>
      )}
      {error && (
        <Alert tone="negative" title="Could not load models">
          {error}
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" className="min-h-11 px-4" disabled={!model || !!passphraseProblem || saving}>
          {saving ? <Spinner label="Saving" /> : "Save"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" className="min-h-11 px-4" onClick={onCancel}>
            Cancel
          </Button>
        )}
        {initial && (
          <Button type="button" variant="destructive" className="ml-auto min-h-11 px-4 text-danger-foreground" onClick={onForget}>
            Forget key
          </Button>
        )}
      </div>
    </form>
  );
}
