// embed-news
//
// Embeds news_items that have no embedding yet (title + excerpt, gte-small)
// so the chat's `search-news` can retrieve by meaning. Cron-only: nothing in a
// browser has any business calling it. Runs every 2 minutes (see
// 20261204120000_ai_chat_news_embeddings.sql) and returns without recording a
// run when there is nothing to do, so the schedule does not fill sync_runs.
//
// One item failing to embed does not stop the batch; it is left without an
// embedding and picked up again on the next run.

import { jsonResponse, preflight, serviceClient, SyncRun } from "../_shared/sync.ts";
import { verifyCron } from "../_shared/cron-auth.ts";
import { EMBEDDING_MODEL, embedText, toVectorLiteral } from "../_shared/embed.ts";

const FUNCTION_NAME = "embed-news";
/** Kept small until the first run shows how much CPU one inference costs inside the Edge limit. */
const BATCH = 25;
/** Measured 2026-12-04: ~0.3s per item, killed at 9 items in one invocation. */
const TIME_BUDGET_MS = 1200;

Deno.serve(async (req) => {
  const cors = preflight(req);
  if (cors) return cors;

  const db = serviceClient();
  const denied = await verifyCron(req, db);
  if (denied) return denied;

  const { data: missing, error: missingError } = await db.rpc("news_items_missing_embeddings", { batch: BATCH });
  if (missingError) {
    console.error(`${FUNCTION_NAME}: ${missingError.message}`);
    // The detail stays in the log; the caller (cron) needs only to know it failed.
    return jsonResponse({ ok: false, error: "could not read the items waiting for embeddings" }, 500);
  }
  const items = (missing ?? []) as { id: number; title: string; excerpt: string | null }[];
  if (items.length === 0) return jsonResponse({ ok: true, embedded: 0, remaining: 0 });

  const run = await SyncRun.start(db, FUNCTION_NAME);
  let embedded = 0;
  const failures: string[] = [];

  const started = Date.now();
  let attempted = 0;
  for (const item of items) {
    // First deploy was killed by the Edge CPU limit after 9 items (~0.3s each),
    // before the run row could be closed. Stop with headroom and let the next run continue.
    if (Date.now() - started > TIME_BUDGET_MS) break;
    attempted++;
    try {
      const text = item.excerpt ? `${item.title}. ${item.excerpt}` : item.title;
      const vector = await embedText(text);
      const { error } = await db.from("news_item_embeddings").upsert(
        { news_item_id: item.id, embedding: toVectorLiteral(vector), model: EMBEDDING_MODEL },
        { onConflict: "news_item_id" },
      );
      if (error) throw new Error(error.message);
      embedded++;
    } catch (err) {
      failures.push(`${item.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const status = failures.length === 0 ? "success" : embedded > 0 ? "partial" : "error";
  await run.finish(status, {
    rowsWritten: embedded,
    error: failures.length > 0 ? failures.slice(0, 5).join("; ") : undefined,
    details: { batch: items.length, attempted, embedded, failed: failures.length },
  });
  return jsonResponse({ ok: embedded > 0, embedded, failed: failures.length, attempted, batch: items.length });
});
