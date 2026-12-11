"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClipboardCopy, Settings2, Square, Send, Wrench } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { loadEngineContext, type EngineContext } from "@/lib/engine-context";
import type { PlayedChip } from "@/lib/chip-plan";
import { loadPlayedChips } from "@/lib/played-chips";
import { listDrafts } from "@/lib/drafts";
import type { TeamState } from "@/lib/team-state";
import { runAgent, type AgentEvent } from "@/lib/llm/agent";
import { runLite } from "@/lib/llm/lite";
import { PartialTurnError } from "@/lib/llm/partial";
import { appendTurnLog, buildEntry, clearTurnLog, diagnostics, loadTurnLog, type TurnLogEntry } from "@/lib/llm/turnlog";
import type { Finding } from "@/lib/llm/checks";
import { presetFor } from "@/lib/llm/providers";
import { applyProposal, undoApplied, type AppliedRecord, type Proposal } from "@/lib/llm/actions";
import { suggestQuestions } from "@/lib/llm/suggestions";
import { clearHistory, forgetSettings, loadApplied, loadHistory, loadSettings, saveApplied, saveHistory, saveSettings, trimHistory, unlockSettings } from "@/lib/llm/store";
import { ProviderError, type ChatMessage, type ProviderConfig, type ToolCall, type ToolResult, type Usage } from "@/lib/llm/types";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Alert } from "@/components/ui/alert";
import { ChatSettings } from "./chat-settings";
import { ChatUnlock } from "./chat-unlock";
import { ActionCard } from "./action-card";
import { Markdown } from "./markdown";


const FALLBACK_STARTERS = [
  { text: "What changes should I make to my team to improve it?", reason: "A review of your squad against the transfer planner" },
  { text: "What chips should I play and when?", reason: "Values each chip over the rest of the season" },
];

/** How long loaded engine data is trusted once the tab is hidden and shown again. */
const CONTEXT_STALE_MS = 10 * 60_000;

const SAVE_FAILED = "This chat could not be saved in your browser (storage is full or blocked), so it will be gone if you reload the page.";

const TOOL_LABEL: Record<string, string> = {
  get_squad: "Read your squad",
  pick_captain: "Picked a captain",
  plan_transfers: "Planned transfers",
  evaluate_chips: "Evaluated chips",
  get_news: "Read the app's news feed",
  search_news: "Searched the news archive",
  propose_action: "Prepared a suggested change",
};

/**
 * The chat itself. No route assumptions: it takes the squad as a prop and loads its own
 * engine context and played chips, so a slide-over (DSI-227) can mount
 * it with a different draft.
 */
export function ChatPanel({ team, onTeamChange }: { team: TeamState | null; onTeamChange?: (team: TeamState) => void }) {
  const [cfg, setCfg] = useState<ProviderConfig | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [live, setLive] = useState<{ call: ToolCall; done: boolean; ok: boolean }[]>([]);
  const [error, setError] = useState<ProviderError | string | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  /** The reply as it streams in. Cleared when the model starts a tool call, since text before one is not the answer. */
  const [liveText, setLiveText] = useState("");
  const [lastTurn, setLastTurn] = useState<TurnLogEntry | null>(null);
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [ctx, setCtx] = useState<EngineContext | null>(null);
  const [ctxError, setCtxError] = useState<string | null>(null);
  const [playedChips, setPlayedChips] = useState<PlayedChip[]>([]);
  const [applied, setApplied] = useState<Record<string, AppliedRecord>>({});
  const [ignored, setIgnored] = useState<Set<string>>(new Set());
  const [actionBusy, setActionBusy] = useState(false);
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<TeamState[]>([]);
  const [pendingSquad, setPendingSquad] = useState<TeamState | null>(null);
  const abort = useRef<AbortController | null>(null);
  const liveBuffer = useRef("");
  const liveFrame = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Re-read the saved squads whenever the active one changes (an applied transfer creates a new draft).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrafts(listDrafts());
  }, [team]);

  const switchSquad = (next: TeamState, clearChat: boolean) => {
    if (clearChat) {
      clearHistory();
      clearTurnLog();
      setLastTurn(null);
      setHistory([]);
      setIgnored(new Set());
      setError(null);
    }
    setPendingSquad(null);
    onTeamChange?.(next);
  };

  // localStorage is only readable after mount.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setCfg(loadSettings());
    setHistory(loadHistory());
    setApplied(loadApplied());
    setLastTurn(loadTurnLog().at(-1) ?? null);
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    let cancelled = false;
    let loadedAt = Date.now();
    let refreshing = false;
    loadEngineContext(supabase)
      .then((c) => {
        if (cancelled) return;
        loadedAt = Date.now();
        setCtx(c);
      })
      .catch((e) => !cancelled && setCtxError(e instanceof Error ? e.message : "Could not load the app's data."));

    // Projections and prices change while a tab sits open. When the tab comes back after a while, load them again.
    // Quiet by design: the old data stays in use until the new data arrives, and a failed refresh keeps it.
    const onVisible = () => {
      if (document.visibilityState !== "visible" || refreshing || Date.now() - loadedAt < CONTEXT_STALE_MS) return;
      refreshing = true;
      loadEngineContext(supabase)
        .then((c) => {
          if (cancelled) return;
          loadedAt = Date.now();
          setCtx(c);
        })
        .catch(() => {
          /* keep the data already loaded; the next return to the tab tries again */
        })
        .finally(() => {
          refreshing = false;
        });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Chips FPL's own history reports played, so the chip engine never offers one that is spent.
  useEffect(() => {
    if (!ctx || !team?.entryId) return;
    let cancelled = false;
    loadPlayedChips(ctx.season, team.entryId).then((loaded) => !cancelled && setPlayedChips(loaded ?? []));
    return () => {
      cancelled = true;
    };
  }, [ctx, team?.entryId]);

  // Gotcha 32: smooth scroll silently does nothing in a hidden tab or under reduced motion.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ block: "end", behavior: reduce || document.hidden ? "auto" : "smooth" });
  }, [history, live, running]);

  const send = useCallback(
    async (text: string) => {
      const prompt = text.trim();
      if (!prompt || !cfg || !ctx || !team || running) return;
      setError(null);
      setFindings([]);
      setInput("");
      const base: ChatMessage[] = [...trimHistory(history), { role: "user", text: prompt }];
      setHistory(base);
      setNotice(saveHistory(base) ? null : SAVE_FAILED);
      setRunning(true);
      setLive([]);
      setCopied(null);
      const started = performance.now();
      const timings: { name: string; ok: boolean; ms: number }[] = [];
      let seen: Finding[] = [];
      let tokens: Usage | undefined;
      liveBuffer.current = "";
      setLiveText("");
      let kept: ChatMessage[] = [];
      let outcome: TurnLogEntry["outcome"] = "answered";
      let failure: string | undefined;
      const controller = new AbortController();
      abort.current = controller;
      try {
        const produced = await (cfg.lite ? runLite : runAgent)({
          cfg,
          history: base,
          env: { ctx, team, playedChips, client: supabase },
          signal: controller.signal,
          onEvent: (e: AgentEvent) => {
            if (e.type === "check") {
              seen = e.findings;
              setFindings(e.findings);
              return;
            }
            if (e.type === "usage") {
              tokens = e.usage;
              return;
            }
            if (e.type === "text") {
              // One paint per frame, not one per token.
              liveBuffer.current += e.delta;
              liveFrame.current ??= requestAnimationFrame(() => {
                liveFrame.current = null;
                setLiveText(liveBuffer.current);
              });
              return;
            }
            if (e.type === "tool-start") {
              liveBuffer.current = "";
              setLiveText("");
            }
            if (e.type === "tool-end") timings.push({ name: e.call.name, ok: e.ok, ms: e.ms });
            setLive((cur) =>
              e.type === "tool-start"
                ? [...cur, { call: e.call, done: false, ok: true }]
                : cur.map((r) => (r.call.id === e.call.id ? { ...r, done: true, ok: e.ok } : r)),
            );
          },
        });
        kept = produced;
        const next = [...base, ...produced];
        setHistory(next);
        setNotice(saveHistory(next) ? null : SAVE_FAILED);
      } catch (caught) {
        // Tool work that finished before the failure or the Stop stays in the thread, with the error under it.
        let err = caught;
        if (caught instanceof PartialTurnError) {
          err = caught.original;
          kept = caught.salvaged;
          const next = [...base, ...caught.salvaged];
          setHistory(next);
          setNotice(saveHistory(next) ? null : SAVE_FAILED);
        }
        outcome = err instanceof ProviderError && err.kind === "aborted" ? "stopped" : "failed";
        failure = err instanceof Error ? err.message : String(err);
        if (err instanceof ProviderError && err.kind === "aborted") {
          // Keep the question so the user can resend it; say nothing alarming.
          setError(caught instanceof PartialTurnError ? "Stopped. What had finished is kept above. Nothing was changed." : "Stopped. Nothing was changed.");
        } else {
          setError(err instanceof ProviderError ? err : err instanceof Error ? err.message : "Something went wrong.");
        }
      } finally {
        const entry = buildEntry({ cfg, question: prompt, outcome, error: failure, ms: performance.now() - started, produced: kept, tools: timings, findings: seen, tokens });
        appendTurnLog(entry);
        setLastTurn(entry);
        if (liveFrame.current !== null) cancelAnimationFrame(liveFrame.current);
        liveFrame.current = null;
        liveBuffer.current = "";
        setLiveText("");
        setRunning(false);
        setLive([]);
        abort.current = null;
      }
    },
    [cfg, ctx, team, running, history, playedChips],
  );

  const turns = useMemo(() => groupTurns(history), [history]);

  // Questions drawn from the user's own squad; free, no model call.
  const suggestions = useMemo(() => (ctx && team ? suggestQuestions(ctx, team, playedChips) : null), [ctx, team, playedChips]);

  const apply = (proposal: Proposal) => {
    if (!ctx || !team) return;
    setActionBusy(true);
    setActionErrors((e) => ({ ...e, [proposal.id]: "" }));
    const result = applyProposal(proposal, { ctx, team, playedChips });
    if (!result.ok) {
      setActionErrors((e) => ({ ...e, [proposal.id]: result.error }));
    } else {
      const next = { ...applied, [proposal.id]: result.value.record };
      setApplied(next);
      saveApplied(next);
      onTeamChange?.(result.value.team);
    }
    setActionBusy(false);
  };

  const undo = (proposalId: string) => {
    const record = applied[proposalId];
    if (!record) return;
    const restored = undoApplied(record);
    const next = { ...applied };
    delete next[proposalId];
    setApplied(next);
    saveApplied(next);
    if (restored) onTeamChange?.(restored);
  };

  if (!hydrated) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading chat" />
      </div>
    );
  }

  // A key that was not remembered is gone in a new session; everything else about the setup is still saved.
  const noKey = !!cfg && presetFor(cfg).needsKey && !cfg.apiKey.trim();
  // An encrypted remembered key waits for its passphrase; any other missing key is pasted again.
  const locked = noKey && !!cfg?.protected;
  const keyMissing = noKey && !locked;

  if (cfg && locked) {
    return (
      <section aria-labelledby="chat-unlock" className="mx-auto max-w-xl rounded-xl border border-border bg-card p-5">
        <h2 id="chat-unlock" className="text-xl font-semibold">
          Unlock your key
        </h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          Your key is saved on this device, encrypted. Enter your passphrase to use it in this session. Provider: {presetFor(cfg).label}, model{" "}
          <span className="font-mono">{cfg.model}</span>.
        </p>
        <ChatUnlock
          onUnlock={async (passphrase) => {
            const next = await unlockSettings(passphrase);
            if (next && next.apiKey) {
              setCfg(next);
              return true;
            }
            return false;
          }}
          onForget={() => {
            forgetSettings();
            setCfg(null);
            setEditing(false);
          }}
        />
      </section>
    );
  }

  if (!cfg || editing || keyMissing) {
    return (
      <section aria-labelledby="chat-setup" className="mx-auto max-w-xl rounded-xl border border-border bg-card p-5">
        <h2 id="chat-setup" className="text-xl font-semibold">
          {cfg ? (keyMissing ? "Enter your key" : "Key and model") : "Add your API key"}
        </h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          The chat answers from this app&apos;s own engines and news, using a model you pay for. Pick a provider or a local server.
        </p>
        <ChatSettings
          initial={cfg}
          keyMissing={keyMissing}
          onCancel={cfg && !keyMissing ? () => setEditing(false) : undefined}
          onSave={async (next, passphrase) => {
            await saveSettings(next, passphrase);
            setCfg(loadSettings());
            setEditing(false);
          }}
          onForget={() => {
            forgetSettings();
            setCfg(null);
            setEditing(false);
          }}
        />
      </section>
    );
  }

  const blocked = !team ? "no-squad" : ctxError ? "ctx-error" : !ctx ? "loading" : null;

  return (
    <div className="flex min-h-0 flex-col">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <p>
          <span className="font-mono">{cfg.model}</span> · {presetFor(cfg).label}
          {cfg.lite ? " · Lite mode" : null}
          {team && drafts.length <= 1 ? <> · squad: {team.name}</> : null}
        </p>
        {team && drafts.length > 1 && (
          <div className="flex w-full items-center gap-2">
            <label htmlFor="chat-squad" className="shrink-0">
              Squad
            </label>
            <select
              id="chat-squad"
              value={team.draftId}
              disabled={running}
              onChange={(e) => {
                const next = drafts.find((d) => d.draftId === e.target.value);
                if (!next || next.draftId === team.draftId) return;
                if (history.length > 0) setPendingSquad(next);
                else switchSquad(next, false);
              }}
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-input-strong bg-background px-3 text-foreground"
            >
              {drafts.map((d) => (
                <option key={d.draftId} value={d.draftId}>
                  {d.name}
                  {d.pinned ? " (pinned)" : ""}
                </option>
              ))}
            </select>
          </div>
        )}
        {pendingSquad && (
          <div role="alert" className="flex w-full flex-wrap items-center gap-2">
            <span>Switching to {pendingSquad.name} starts a new chat, so advice about one squad is never read as another.</span>
            <Button className="min-h-11 px-3" onClick={() => switchSquad(pendingSquad, true)}>
              Switch and start new chat
            </Button>
            <Button variant="ghost" className="min-h-11 px-3" onClick={() => setPendingSquad(null)}>
              Keep this squad
            </Button>
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="outline" className="min-h-11 px-3" onClick={() => setEditing(true)}>
            <Settings2 aria-hidden className="mr-1.5 size-4" /> Key and model
          </Button>
          {history.length > 0 &&
            (confirmClear ? (
              <span className="flex items-center gap-2">
                <Button
                  variant="destructive"
                  className="min-h-11 px-3 text-danger-foreground"
                  onClick={() => {
                    clearHistory();
                    clearTurnLog();
                    setLastTurn(null);
                    setHistory([]);
                    setConfirmClear(false);
                  }}
                >
                  Delete this chat
                </Button>
                <Button variant="ghost" className="min-h-11 px-3" onClick={() => setConfirmClear(false)}>
                  Keep
                </Button>
              </span>
            ) : (
              <Button variant="ghost" className="min-h-11 px-3" onClick={() => setConfirmClear(true)}>
                Clear chat
              </Button>
            ))}
        </div>
      </div>

      {blocked === "no-squad" && (
        <Alert tone="warning" title="No squad to discuss" className="mb-3">
          The chat reads your squad from a saved draft. Import your team on{" "}
          <Link href="/team" className="underline">
            My Team
          </Link>{" "}
          or build one in the{" "}
          <Link href="/builder" className="underline">
            Builder
          </Link>
          , then come back.
        </Alert>
      )}
      {blocked === "ctx-error" && (
        <Alert tone="negative" title="Could not load the app's data" className="mb-3">
          {ctxError}
        </Alert>
      )}

      {/* pb-8: main only pads 2rem below, but the form sticks 4rem above the viewport bottom on mobile, so without this
          it covers the last 2rem of the thread, which is where the Alerts end up. */}
      <div className="space-y-4 pb-8 lg:pb-0" aria-live="polite">
        {turns.length === 0 && !running && (
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-xl font-semibold">Ask about your team</h2>
            <p className="mb-3 mt-1 text-sm text-muted-foreground">
              {suggestions
                ? "Suggested from your squad. Answers use this app's transfer and chip engines and its news."
                : "Answers use this app's transfer and chip engines on your squad, plus its news."}{" "}
              The chat can suggest changes; nothing changes until you press Apply.
            </p>
            <ul className="flex flex-col gap-2">
              {(suggestions ?? FALLBACK_STARTERS).map((s) => (
                <li key={s.text}>
                  <Button
                    variant="outline"
                    className="h-auto min-h-11 w-full flex-col items-start gap-0.5 whitespace-normal px-3 py-2 text-left"
                    disabled={blocked !== null}
                    onClick={() => send(s.text)}
                  >
                    <span className="text-[15px]">{s.text}</span>
                    <span className="text-sm font-normal text-muted-foreground">{s.reason}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {turns.map((t, i) => (
          <div key={i} className="space-y-2">
            <div className="ml-auto max-w-[85%] rounded-xl bg-surface-3 px-4 py-2.5 text-[15px]">{t.question}</div>
            {t.tools.length > 0 && (
              <ul className="space-y-1">
                {t.tools.map((tool) => (
                  <ToolRow key={tool.call.id} call={tool.call} result={tool.result} />
                ))}
              </ul>
            )}
            {t.answer && (
              <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
                <Markdown text={t.answer} />
              </article>
            )}
            {t.proposals
              .filter((p) => !ignored.has(p.id) || applied[p.id])
              .map((p) => (
                <ActionCard
                  key={p.id}
                  proposal={p}
                  applied={applied[p.id]}
                  error={actionErrors[p.id] || undefined}
                  busy={actionBusy || running}
                  onApply={() => apply(p)}
                  onIgnore={() => setIgnored((cur) => new Set(cur).add(p.id))}
                  onUndo={() => undo(p.id)}
                />
              ))}
          </div>
        ))}

        {running && (
          <div role="status" className="space-y-1">
            {live.map((l) => (
              <p key={l.call.id} className="flex items-center gap-2 text-sm text-muted-foreground">
                {l.done ? <Wrench aria-hidden className="size-4" /> : <Spinner />}
                {TOOL_LABEL[l.call.name] ?? l.call.name}
                {l.done && !l.ok && <span className="text-danger">failed</span>}
              </p>
            ))}
            {liveText && (
              <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
                <Markdown text={liveText} />
              </article>
            )}
            {live.every((l) => l.done) && !liveText && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Thinking
              </p>
            )}
          </div>
        )}

        {notice && (
          <Alert tone="warning" title="Chat not saved">
            {notice}
          </Alert>
        )}

        {findings.length > 0 && !running && (
          <Alert tone="warning" title={findings.every((f) => f.kind.startsWith("narration")) ? "Plain-words part" : "Check this answer against the tool results"}>
            <ul className="list-disc pl-5">
              {findings.map((f) => (
                <li key={f.kind}>{f.detail}</li>
              ))}
            </ul>
            {!findings.every((f) => f.kind.startsWith("narration")) && (
              <p className="mt-1">These are automatic checks and can be wrong. Open the tool rows above to compare.</p>
            )}
          </Alert>
        )}

        {lastTurn && !running && turns.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span>
              Last turn: {lastTurn.outcome === "answered" ? "answered" : lastTurn.outcome} in {(lastTurn.ms / 1000).toFixed(1)}s, {lastTurn.tools.length} tool
              {lastTurn.tools.length === 1 ? "" : "s"}, {lastTurn.mode} mode{tokenText(lastTurn.tokens)}
            </span>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 px-3"
              onClick={() => {
                navigator.clipboard.writeText(diagnostics(lastTurn)).then(
                  () => setCopied("done"),
                  () => setCopied("failed"),
                );
              }}
            >
              <ClipboardCopy aria-hidden className="mr-1.5 size-4" /> Copy diagnostics
            </Button>
            {copied === "done" && <span role="status">Copied. It holds your question and the tool results, never your key.</span>}
            {copied === "failed" && <span role="status">Your browser blocked copying.</span>}
          </div>
        )}

        {error && (
          <Alert tone="negative" title={typeof error === "string" ? undefined : errorTitle(error)}>
            {typeof error === "string" ? error : error.message}
          </Alert>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 mt-4 flex lg:bottom-0 items-end gap-2 bg-background pb-2 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <label htmlFor="chat-input" className="sr-only">
          Ask about your team
        </label>
        <textarea
          id="chat-input"
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          placeholder="Ask about your team"
          disabled={blocked !== null}
          className="min-h-11 max-h-40 min-w-0 flex-1 resize-y rounded-lg border border-input-strong bg-background px-3 py-2.5 text-[15px] text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
        />
        {running ? (
          <Button type="button" variant="outline" className="min-h-11 px-4" onClick={() => abort.current?.abort()}>
            <Square aria-hidden className="mr-1.5 size-4" /> Stop
          </Button>
        ) : (
          <Button type="submit" className="min-h-11 px-4" disabled={!input.trim() || blocked !== null}>
            <Send aria-hidden className="mr-1.5 size-4" /> Send
          </Button>
        )}
      </form>
    </div>
  );
}

/** ", 1,234 tokens in, 56 out (90 cached)" for what the provider reported; nothing when it reported none. */
function tokenText(u: Usage | undefined): string {
  if (!u) return "";
  const n = (x: number) => x.toLocaleString("en-US");
  const parts: string[] = [];
  if (u.input !== undefined) parts.push(`${n(u.input)} tokens in`);
  if (u.output !== undefined) parts.push(`${n(u.output)} out`);
  if (parts.length === 0) return "";
  return `, ${parts.join(", ")}${u.cached ? ` (${n(u.cached)} of the input cached)` : ""}`;
}

function errorTitle(e: ProviderError): string {
  switch (e.kind) {
    case "auth":
      return "Key rejected";
    case "credit":
      return "Out of credit";
    case "rate":
      return "Rate limited";
    case "local-blocked":
      return "Local server refused";
    case "network":
      return "Could not reach the provider";
    default:
      return "The provider returned an error";
  }
}

function ToolRow({ call, result }: { call: ToolCall; result?: ToolResult }) {
  const failed = result?.isError;
  return (
    <li>
      <details className="rounded-lg border border-border text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-muted-foreground">
          <Wrench aria-hidden className="size-4 shrink-0" />
          <span>{TOOL_LABEL[call.name] ?? call.name}</span>
          {failed && <span className="text-danger">failed</span>}
        </summary>
        <div className="space-y-2 border-t border-border px-3 py-2">
          <p className="font-mono text-xs text-muted-foreground">
            {call.name}({JSON.stringify(call.args)})
          </p>
          {result && (
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">{prettyJson(result.content)}</pre>
          )}
        </div>
      </details>
    </li>
  );
}

function prettyJson(s: string): string {
  try {
    return JSON.stringify(JSON.parse(s), null, 2);
  } catch {
    return s;
  }
}

interface Turn {
  question: string;
  tools: { call: ToolCall; result?: ToolResult }[];
  answer: string;
  /** Changes the model offered this turn, from validated propose_action results. */
  proposals: Proposal[];
}

/** Folds the flat provider history into question, tool rows and final answer per user turn. */
function groupTurns(history: ChatMessage[]): Turn[] {
  const turns: Turn[] = [];
  let cur: Turn | null = null;
  const results = new Map<string, ToolResult>();
  for (const m of history) if (m.role === "tool") for (const r of m.results) results.set(r.id, r);

  for (const m of history) {
    if (m.role === "user") {
      cur = { question: m.text, tools: [], answer: "", proposals: [] };
      turns.push(cur);
    } else if (m.role === "assistant" && cur) {
      for (const c of m.toolCalls ?? []) {
        const result = results.get(c.id);
        cur.tools.push({ call: c, result });
        if (c.name === "propose_action" && result && !result.isError) {
          try {
            const parsed = JSON.parse(result.content) as { ok?: boolean; proposal?: Proposal };
            if (parsed.ok && parsed.proposal) cur.proposals.push(parsed.proposal);
          } catch {
            /* a malformed result simply shows no card */
          }
        }
      }
      // Text beside tool calls is the model thinking aloud ("let me check"); only the final message is the answer.
      if (m.text && !m.toolCalls?.length) cur.answer = m.text;
    }
  }
  return turns;
}
