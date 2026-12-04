-- DSI-226: embed-news is killed by the Edge CPU limit past ~9 items per call
-- (measured 2026-12-04, ~0.3s each), so the function now stops after a 1.2s time
-- budget and embeds roughly 3-4 items per run. Running every minute drains the
-- ~2.2k-item backlog in about 10 hours. Once embedded == news_items, slow this
-- with cron.alter_job to every 5 minutes: new items arrive far slower than that.
select cron.alter_job(
  (select jobid from cron.job where jobname = 'fpl-embed-news'),
  schedule => '* * * * *'
);
