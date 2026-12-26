-- Local script only, not a migration or real seed. Caller must enforce URL guard.
begin;
do $$
begin
 if exists(select 1 from public.residents) or exists(select 1 from public.beds)
 or exists(select 1 from public.staff_profiles) or exists(select 1 from auth.users)
 or exists(select 1 from public.rules_versions) or exists(select 1 from public.notices)
 or exists(select 1 from public.receipt_counters) or exists(select 1 from storage.objects)
 or to_regclass('unistay_demo.marker') is not null then
   raise exception 'Demo seed requires an empty, disposable local database';
 end if;
 if (select count(*) from public.rooms)<>48 or (select count(*) from public.settings)<>1 then
   raise exception 'Apply migrations and the real empty seed first';
 end if;
end $$;
commit;
