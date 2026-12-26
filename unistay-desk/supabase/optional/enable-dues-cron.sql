-- Optional, owner-run on the intended Supabase project after migrations.
-- Enable the pg_cron extension via Dashboard > Integrations > Cron first.
-- No HTTP call, service-role key or forged user JWT is required.
-- Daily at 00:30 UTC (06:00 IST); processes current and previous periods.
select cron.schedule('unistay-daily-dues','30 0 * * *','select private.scheduled_dues();');
-- To disable later: select cron.unschedule('unistay-daily-dues');
