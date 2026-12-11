"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import type { AppliedRecord, Proposal } from "@/lib/llm/actions";

/**
 * A change the model suggested. Nothing happens until Apply is pressed, and an
 * applied change can be undone. The wording says where it lands: transfers go to
 * a new draft, the others edit the current one; none of it touches FPL.
 */
export function ActionCard({
  proposal,
  applied,
  error,
  busy,
  onApply,
  onIgnore,
  onUndo,
}: {
  proposal: Proposal;
  applied: AppliedRecord | undefined;
  error: string | undefined;
  busy: boolean;
  onApply: () => void;
  onIgnore: () => void;
  onUndo: () => void;
}) {
  const where = proposal.spec.kind === "transfers" ? "Saved as a new draft. Your current squad stays as it is." : "Changes your current draft.";
  const head = proposal.spec.kind === "transfers" ? "Suggested transfers" : proposal.spec.kind === "captain" ? "Suggested armband" : "Suggested chip plan";

  return (
    <section aria-label={head} className="rounded-xl border border-border bg-card-supporting p-4 text-card-supporting-foreground">
      <p className="text-sm text-muted-foreground">{head}</p>
      <h3 className="mt-0.5 text-base font-semibold">{proposal.title}</h3>
      <ul className="mt-2 space-y-1 text-[15px]">
        {proposal.lines.map((l, i) => (
          <li key={i} className={i >= proposal.lines.length - (proposal.spec.kind === "transfers" ? 2 : 0) ? "font-mono text-sm" : undefined}>
            {l}
          </li>
        ))}
      </ul>
      {proposal.warnings.length > 0 && (
        <Alert tone="warning" className="mt-3" icon={null}>
          <ul className="space-y-1">
            {proposal.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}
      {error && (
        <Alert tone="negative" className="mt-3">
          {error}
        </Alert>
      )}

      {applied ? (
        <div role="status" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Check aria-hidden className="size-4" />
            Applied. {proposal.spec.kind === "transfers" ? `Saved as "${applied.resultDraftName}".` : "Draft updated."} The chat now uses it.
          </p>
          <Link href={`/transfers?draft=${encodeURIComponent(applied.resultDraftId)}`} className="text-sm underline underline-offset-2">
            Open in Transfers
          </Link>
          <Button variant="outline" className="min-h-11 px-3" onClick={onUndo} disabled={busy}>
            Undo
          </Button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button className="min-h-11 px-4" onClick={onApply} disabled={busy}>
            Apply
          </Button>
          <Button variant="ghost" className="min-h-11 px-3" onClick={onIgnore} disabled={busy}>
            Ignore
          </Button>
          <p className="text-sm text-muted-foreground">{where} Nothing is sent to FPL.</p>
        </div>
      )}
    </section>
  );
}
