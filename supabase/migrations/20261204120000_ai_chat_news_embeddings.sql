-- DSI-226: semantic search over the news feed for the AI chat.
--
-- Embeds title + excerpt (what news_items already stores, no article body, so
-- no new licensing question) with Supabase's built-in gte-small model in an
-- Edge Function. No LLM key is involved: the user's key stays in the browser
-- and is never used for embeddings.
--
-- Access shape: service-only. RLS is on with no policies and the table is
-- revoked from anon and authenticated. The only reader is the `search-news`
-- Edge Function (signed-in users, rate limited) through the RPC below, so the
-- per-user limit cannot be bypassed by calling the RPC straight from a browser.

create extension if not exists vector with schema extensions;

create table public.news_item_embeddings (
  news_item_id bigint primary key references public.news_items (id) on delete cascade,
  embedding    extensions.vector(384) not null,
  model        text not null default 'gte-small',
  embedded_at  timestamptz not null default now()
);

-- ~2k rows today and a 30-day retention window, so the index is for the shape
-- of the query rather than for scale. Cosine, matching normalised gte-small output.
create index news_item_embeddings_embedding_idx
  on public.news_item_embeddings using hnsw (embedding extensions.vector_cosine_ops);

alter table public.news_item_embeddings enable row level security;
revoke all on public.news_item_embeddings from anon, authenticated;

-- Items still waiting for an embedding, newest first. Service role only.
create or replace function public.news_items_missing_embeddings(batch int default 25)
returns table (id bigint, title text, excerpt text)
language sql
stable
security invoker
set search_path = public
as $$
  select ni.id, ni.title, ni.excerpt
  from public.news_items ni
  left join public.news_item_embeddings e on e.news_item_id = ni.id
  where e.news_item_id is null
  order by ni.published_at desc
  limit greatest(1, least(batch, 100));
$$;

-- Nearest items to a query embedding, newest window only. Returns more rows
-- than the caller wants because the feed carries the same URL under several
-- source rows (see 20260821203000_dedupe_news_items.sql); the Edge Function
-- dedupes by URL and trims.
create or replace function public.match_news_items(
  query_embedding extensions.vector(384),
  since timestamptz,
  match_count int default 30
)
returns table (
  id bigint,
  url text,
  title text,
  excerpt text,
  published_at timestamptz,
  published_estimated boolean,
  source_slug text,
  source_name text,
  similarity double precision,
  entities jsonb
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    ni.id,
    ni.url,
    ni.title,
    ni.excerpt,
    ni.published_at,
    ni.published_estimated,
    ns.slug,
    ns.name,
    1 - (e.embedding <=> query_embedding) as similarity,
    coalesce(
      (select jsonb_agg(jsonb_build_object(
                'entity_type', ent.entity_type,
                'entity_id', ent.entity_id,
                'confidence', ent.confidence))
       from public.news_item_entities ent
       where ent.news_item_id = ni.id),
      '[]'::jsonb
    )
  from public.news_item_embeddings e
  join public.news_items ni on ni.id = e.news_item_id
  join public.news_sources ns on ns.id = ni.source_id
  where ni.published_at >= since
  order by e.embedding <=> query_embedding
  limit greatest(1, least(match_count, 100));
$$;

revoke all on function public.news_items_missing_embeddings(int) from public, anon, authenticated;
revoke all on function public.match_news_items(extensions.vector, timestamptz, int) from public, anon, authenticated;
grant execute on function public.news_items_missing_embeddings(int) to service_role;
grant execute on function public.match_news_items(extensions.vector, timestamptz, int) to service_role;

-- Backfill and keep-up job. Every 2 minutes while the backlog drains; the
-- function returns at once, without writing a sync_runs row, when nothing is
-- missing, so this can be slowed after the first day with cron.alter_job.
select cron.schedule('fpl-embed-news', '*/2 * * * *', $$select public.invoke_sync('embed-news')$$);
