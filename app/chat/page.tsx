"use client";

import { useEffect, useState } from "react";
import { listDrafts, resolveRequestedDraft } from "@/lib/drafts";
import type { TeamState } from "@/lib/team-state";
import { ChatPanel } from "@/components/chat/chat-panel";

/**
 * Ask AI (DSI-226). A chat over this app's own transfer and chip engines and
 * its news, driven by the user's own LLM key. Read-only: it advises, it never
 * changes a draft. The page only picks the squad; everything else lives in
 * ChatPanel so a slide-over can reuse it later (DSI-227).
 */
export default function ChatPage() {
  const [team, setTeam] = useState<TeamState | null>(null);

  // Drafts live in localStorage, readable only after mount.
  useEffect(() => {
    const list = listDrafts();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTeam(resolveRequestedDraft(list, window.location.search) ?? null);
  }, []);

  return (
    <main className="mx-auto w-full max-w-3xl min-w-0 px-4 py-8">
      <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">Ask AI</h1>
      <p className="mb-6 mt-1 text-sm text-zinc-500 dark:text-zinc-400">
        Questions about your squad, answered from this app&apos;s own engines and news.
      </p>
      <ChatPanel team={team} onTeamChange={setTeam} />
    </main>
  );
}
