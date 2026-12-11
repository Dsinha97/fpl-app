// search-news
//
// Semantic search over the news feed for the AI chat.
//   POST { "query": "who is likely to be rotated", "days": 14, "limit": 8 }
//
// Class B (browser-invoked), like sync-manager: CORS, a signed-in user, and a
// per-user rate limit. The embedding model runs here, so the user's own LLM key
// is never involved in retrieval.

import { currentSeason, jsonResponse, preflight, serviceClient, SyncRun, withCors } from "../_shared/sync.ts";
import { verifyUser } from "../_shared/auth.ts";
import { checkRateLimit, loadRateLimit, rateLimitMessage, recordRejection } from "../_shared/rate-limit.ts";
import { embedText, toVectorLiteral } from "../_shared/embed.ts";

const FUNCTION_NAME = "search-news";
const QUERY_MAX = 300;
const DAYS_DEFAULT = 14;
const DAYS_MAX = 30;
const LIMIT_DEFAULT = 8;
const LIMIT_MAX = 15;
/** Fetch extra rows: the feed repeats a URL under several source rows. */
const OVERFETCH = 3;

interface MatchRow {
  id: number;
  url: string;
  title: string;
  excerpt: string | null;
  published_at: string;
  published_estimated: boolean;
  source_slug: string;
  source_name: string;
  similarity: number;
  entities: { entity_type: string; entity_id: number; confidence: number }[];
}

const clampInt = (v: unknown, fallback: number, min: number, max: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

Deno.serve(
  withCors(async (req) => {
    const cors = preflight(req);
    if (cors) return cors;
    if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST only" }, 405);

    const db = serviceClient();

    const user = await verifyUser(req);
    if (!user) return jsonResponse({ ok: false, error: "sign in to search the news archive" }, 401);

    let season: string;
    try {
      season = await currentSeason(db);
    } catch (err) {
      console.error(`${FUNCTION_NAME}: season lookup failed: ${err instanceof Error ? err.message : String(err)}`);
      return jsonResponse({ ok: false, error: "the news archive is unavailable right now" }, 503);
    }
    const limit = await loadRateLimit(db, season);
    const verdict = await checkRateLimit(db, FUNCTION_NAME, user.id, limit);
    if (!verdict.allowed) {
      await recordRejection(db, FUNCTION_NAME, user.id, verdict);
      return jsonResponse({ ok: false, error: rateLimitMessage(limit) }, 429);
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (query.length === 0) return jsonResponse({ ok: false, error: "query is required" }, 400);
    if (query.length > QUERY_MAX) return jsonResponse({ ok: false, error: `query is limited to ${QUERY_MAX} characters` }, 400);
    const days = clampInt(body.days, DAYS_DEFAULT, 1, DAYS_MAX);
    const wanted = clampInt(body.limit, LIMIT_DEFAULT, 1, LIMIT_MAX);

    const run = await SyncRun.start(db, FUNCTION_NAME, season, user.id);
    try {
      const vector = await embedText(query);
      const since = new Date(Date.now() - days * 86_400_000).toISOString();
      const { data, error } = await db.rpc("match_news_items", {
        query_embedding: toVectorLiteral(vector),
        since,
        match_count: wanted * OVERFETCH,
      });
      if (error) throw new Error(error.message);

      const seen = new Set<string>();
      const items = ((data ?? []) as MatchRow[])
        .filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)))
        .slice(0, wanted)
        .map((r) => ({
          title: r.title,
          excerpt: r.excerpt,
          url: r.url,
          source: r.source_name,
          published_at: r.published_at,
          published_estimated: r.published_estimated,
          similarity: Math.round(r.similarity * 1000) / 1000,
          // Same 0.85 floor the rest of the app uses before showing a player link.
          player_codes: r.entities
            .filter((e) => e.entity_type === "player" && e.confidence >= 0.85)
            .map((e) => e.entity_id),
        }));

      await run.finish("success", { season, rowsWritten: 0, details: { days, returned: items.length } });
      return jsonResponse({ ok: true, items });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`${FUNCTION_NAME} failed: ${message}`);
      await run.finish("error", { error: message });
      // The detail stays in the log and the sync-run record; the caller gets a generic message.
      return jsonResponse({ ok: false, error: "the news search failed, try again shortly" }, 500);
    }
  }),
);
