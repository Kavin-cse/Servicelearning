-- Refuses mixed/demo-plus-financial data. Never truncates application tables.
begin;
set local timezone = 'Asia/Kolkata';
lock table public.residents, public.beds, public.staff_profiles, public.tenancies in access exclusive mode;
select set_config('unistay.demo_admin', :'admin_id', true);
select set_config('unistay.demo_warden', :'warden_id', true);
do $$
begin
 if not exists(select 1 from unistay_demo.marker where admin_id=current_setting('unistay.demo_admin')::uuid and warden_id=current_setting('unistay.demo_warden')::uuid) then raise exception 'Demo marker mismatch';end if;
 if exists(select 1 from auth.users where id not in(current_setting('unistay.demo_admin')::uuid,current_setting('unistay.demo_warden')::uuid))
 or exists(select 1 from auth.users where id=current_setting('unistay.demo_admin')::uuid and email<>'demo-admin@unistay.invalid')
 or exists(select 1 from auth.users where id=current_setting('unistay.demo_warden')::uuid and email<>'demo-warden@unistay.invalid')
 or exists(select 1 from public.staff_profiles where user_id not in(current_setting('unistay.demo_admin')::uuid,current_setting('unistay.demo_warden')::uuid))
 or exists(select 1 from public.residents where id not in(select ('d3000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,29) n) or name !~ '^Demo Resident [0-9]{2}$' or id_last_four<>'DEMO' or id_type<>'other' or phone !~ '^90000000[0-9]{2}$' or guardian_name !~ '^Demo Guardian [0-9]{2}$')
 or exists(select 1 from public.beds where room_id not between 101 and 208 or cupboard_number not like 'DEMO-%')
 or exists(select 1 from public.rent_dues) or exists(select 1 from public.deposits)
 or exists(select 1 from public.checklists) or exists(select 1 from public.rules_versions)
 or exists(select 1 from public.notices) or exists(select 1 from public.resident_identity_secrets)
 or exists(select 1 from storage.objects) then
   raise exception 'Mixed or extended data detected; refusing automatic cleanup';
 end if;
end $$;
-- Operational histories are removed only for this positively identified fixture set.
delete from public.vacate_requests;
delete from public.bed_allocations;
delete from public.tenancy_rates;
delete from public.tenancies;
delete from public.residents;
delete from public.beds;
-- Restore original MFA policy as a database owner, not through an application bypass.
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
update public.settings set enforce_admin_mfa=(select original_mfa from unistay_demo.marker);
delete from public.staff_profiles where user_id in(current_setting('unistay.demo_admin')::uuid,current_setting('unistay.demo_warden')::uuid);
commit;
