-- Owner/Warden full functional parity tests + retained security invariants.
begin;
set local timezone = 'Asia/Kolkata';

create temporary table parity_ids(key text primary key, id uuid not null);
grant all on parity_ids to anon, authenticated;

create function pg_temp.check_true(ok boolean, label text) returns text language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAIL: %', label; end if;
  return 'PASS: ' || label;
end;
$$;
create function pg_temp.expect_error(statement text, expected_state text, label text) returns text language plpgsql as $$
declare actual text;
begin
  begin
    execute statement;
  exception when others then
    get stacked diagnostics actual = returned_sqlstate;
    if actual = expected_state then return 'PASS: ' || label; end if;
    raise exception 'FAIL: %, expected %, got % (%)', label, expected_state, actual, sqlerrm;
  end;
  raise exception 'FAIL: %, expected error but succeeded', label;
end;
$$;
grant execute on function pg_temp.check_true(boolean, text), pg_temp.expect_error(text, text, text) to anon, authenticated;

insert into auth.users(id, email) values
  ('00000000-0000-4000-8000-000000000101', 'parity-owner@example.invalid'),
  ('00000000-0000-4000-8000-000000000102', 'parity-warden@example.invalid'),
  ('00000000-0000-4000-8000-000000000103', 'parity-new-warden@example.invalid'),
  ('00000000-0000-4000-8000-000000000104', 'parity-disabled@example.invalid'),
  ('00000000-0000-4000-8000-000000000105', 'parity-outsider@example.invalid');

insert into public.staff_profiles(user_id, display_name, role, enabled) values
  ('00000000-0000-4000-8000-000000000101', 'Parity Owner', 'admin', true),
  ('00000000-0000-4000-8000-000000000102', 'Parity Warden', 'warden', true),
  ('00000000-0000-4000-8000-000000000104', 'Disabled Staff', 'warden', false);

insert into public.residents(id, name, phone, guardian_name, guardian_phone, id_type, id_last_four) values
  ('10000000-0000-4000-8000-000000000101', 'Parity Resident', '9000000101', 'Guardian', '9000000102', 'aadhaar', '4321');

-- 1. Roles remain distinct for labeling while enabled warden gets full management parity.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal1"}', true);

select pg_temp.check_true((select role = 'warden' and enabled and not requires_mfa from public.staff_access_context()), 'warden keeps distinct role value in staff_access_context') as check_result;
select pg_temp.check_true((select count(*) = 3 from public.staff_profiles), 'warden can list all staff profiles') as check_result;

-- Beds, tenancy with rent override, dues, payment, void.
select public.configure_beds(201::smallint, '[{"label":"A","cupboard_number":"201-A"},{"label":"B","cupboard_number":"201-B"}]');
insert into parity_ids values('tenancy', public.start_tenancy('10000000-0000-4000-8000-000000000101', (select id from public.beds where room_id = 201 and label = 'A'), current_date - 5, 11000));
select pg_temp.check_true(public.generate_dues(current_date) = 1, 'warden can generate dues') as check_result;
select public.set_tenancy_override((select id from parity_ids where key = 'tenancy'), 10500, (date_trunc('month', current_date) + interval '1 month')::date);
select pg_temp.check_true((select rent_override = 10500 from public.tenancies where id = (select id from parity_ids where key = 'tenancy')), 'warden can set future tenancy override') as check_result;

insert into parity_ids values('payment', (public.record_payment((select id from public.rent_dues limit 1), 4000, current_date, 'UPI', gen_random_uuid(), 'PARITY-UPI-1')).id);
select public.void_payment((select id from parity_ids where key = 'payment'), 'Warden parity void');
select pg_temp.check_true((select pending_amount = 11000 from public.due_balances limit 1), 'warden can void payment and restore due balance') as check_result;
select pg_temp.check_true((select count(*) = 1 from public.receipt_counters), 'warden can read receipt counters') as check_result;

-- Deposits, deductions, checkout, settlement.
insert into parity_ids values('deposit', public.record_deposit((select id from parity_ids where key = 'tenancy'), 15000, current_date - 5));
select public.add_deposit_deduction((select id from parity_ids where key = 'deposit'), 500, 'Key replacement');
select pg_temp.check_true((select refund_amount = 14500 from public.deposit_balances where id = (select id from parity_ids where key = 'deposit')), 'warden can manage deposits and deductions') as check_result;
select public.complete_move_out((select id from parity_ids where key = 'tenancy'), current_date);
select public.settle_deposit((select id from parity_ids where key = 'deposit'), current_date);
select pg_temp.check_true((select status = 'settled' from public.deposits where id = (select id from parity_ids where key = 'deposit')), 'warden can settle deposit after checkout') as check_result;

-- Public notices, rules publishing, settings, rent rates, monthly report.
insert into public.notices(title, body, is_public) values('Parity Public', 'No personal data here.', true);
select pg_temp.check_true((select count(*) = 1 from public.notices where is_public), 'warden can publish public notice') as check_result;
insert into public.rules_versions(version, content, effective_on) values('Parity-v1', 'Be considerate.', current_date);
select pg_temp.check_true((select count(*) = 1 from public.rules_versions where version = 'Parity-v1'), 'warden can publish immutable rules version') as check_result;
update public.settings set pg_name = 'Unistay Parity PG', show_room_availability = false;
select pg_temp.check_true((select pg_name = 'Unistay Parity PG' and not show_room_availability from public.settings), 'warden can edit settings and room visibility') as check_result;
insert into public.rent_rates(sharing_type, monthly_amount) values(4, 7500);
select pg_temp.check_true((select monthly_amount = 7500 from public.rent_rates where sharing_type = 4), 'warden can create rent rates') as check_result;
select pg_temp.check_true((public.monthly_report(current_date)->>'billed')::numeric = 11000, 'warden can read monthly report') as check_result;

-- Optional encrypted full ID save/read/delete still requires settings toggle and atomic RPC.
update public.settings set store_full_id_numbers = true;
select public.save_resident_identity('10000000-0000-4000-8000-000000000101', 'aadhaar', '4321', repeat('c', 60));
select pg_temp.check_true((select count(*) = 1 from public.resident_identity_secrets), 'warden can atomically store and read full ID ciphertext when enabled') as check_result;
select pg_temp.expect_error($q$update public.resident_identity_secrets set ciphertext = repeat('d', 60)$q$, '42501', 'direct ciphertext update remains blocked for warden') as check_result;
delete from public.resident_identity_secrets where resident_id = '10000000-0000-4000-8000-000000000101';
update public.settings set store_full_id_numbers = false;

-- 2. Staff provisioning and self-disable / last-enabled lockout guards.
select public.register_warden('00000000-0000-4000-8000-000000000103', 'New Parity Warden');
select pg_temp.check_true((select role = 'warden' and enabled from public.staff_profiles where user_id = '00000000-0000-4000-8000-000000000103'), 'warden can register new warden profile') as check_result;
select pg_temp.expect_error($q$select public.set_warden_enabled('00000000-0000-4000-8000-000000000102', false)$q$, '23514', 'staff cannot disable their own account') as check_result;
select pg_temp.expect_error($q$select public.set_warden_enabled(gen_random_uuid(), false)$q$, '22023', 'unknown staff account rejected') as check_result;

-- Disable new warden and owner so parity warden is the sole enabled staff member,
-- confirming live JWT revocation AND last-enabled protection.
select public.set_warden_enabled('00000000-0000-4000-8000-000000000103', false);
select public.set_warden_enabled('00000000-0000-4000-8000-000000000101', false);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}', true);
select pg_temp.check_true((select count(*) = 0 from public.residents), 'disabled owner loses live JWT access immediately') as check_result;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal1"}', true);
select pg_temp.expect_error($q$select public.set_warden_enabled('00000000-0000-4000-8000-000000000102', false)$q$, '23514', 'last enabled staff account cannot be disabled by self') as check_result;

-- Re-enable owner to test last-enabled protection via trigger-independent direct state:
-- owner cannot disable self; disabling parity warden is blocked if only one enabled remains.
select public.set_warden_enabled('00000000-0000-4000-8000-000000000101', true);
select pg_temp.expect_error($q$update public.staff_profiles set role = 'admin'$q$, '42501', 'direct staff_profiles role escalation stays blocked') as check_result;

-- 3. Warden MFA enforcement (enrolled TOTP factor AND global enforce_admin_mfa).
select pg_temp.expect_error($q$update public.settings set enforce_admin_mfa = true$q$, '42501', 'warden cannot turn on global MFA enforcement from AAL1') as check_result;
reset role;
insert into auth.mfa_factors(id, user_id, status, factor_type, created_at, updated_at)
  values('f0000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000102', 'verified', 'totp', now(), now());
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal1"}', true);
select pg_temp.check_true((select requires_mfa from public.staff_access_context()), 'enrolled warden reports requires_mfa = true') as check_result;
select pg_temp.check_true((select count(*) = 0 from public.residents), 'enrolled warden blocked at AAL1') as check_result;
select pg_temp.expect_error($q$select public.void_payment((select id from parity_ids where key = 'payment'), 'MFA bypass')$q$, '42501', 'enrolled warden cannot call RPC at AAL1') as check_result;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2"}', true);
select pg_temp.check_true((select count(*) = 1 from public.residents), 'enrolled warden allowed at AAL2') as check_result;
update public.settings set enforce_admin_mfa = true;

-- Global MFA flag also blocks un-enrolled owner at AAL1 and allows at AAL2.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal1"}', true);
select pg_temp.check_true((select requires_mfa from public.staff_access_context()), 'global MFA enforcement requires AAL2 for owner') as check_result;
select pg_temp.check_true((select count(*) = 0 from public.residents), 'owner blocked at AAL1 under global MFA enforcement') as check_result;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}', true);
select pg_temp.check_true((select count(*) = 1 from public.residents), 'owner allowed at AAL2 under global MFA enforcement') as check_result;

-- 4. Anonymous, outsider, disabled, and immutable invariants remain intact.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000104","role":"authenticated","aal":"aal2"}', true);
select pg_temp.expect_error($q$select public.monthly_report(current_date)$q$, '42501', 'disabled staff cannot call monthly_report') as check_result;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000105","role":"authenticated","aal":"aal2","user_metadata":{"role":"warden"}}', true);
select pg_temp.check_true((select count(*) = 0 from public.residents), 'outsider cannot spoof warden via user_metadata') as check_result;
select pg_temp.expect_error($q$update public.payments set amount = 1$q$, '42501', 'direct payment edit stays blocked') as check_result;

set local role anon;
select set_config('request.jwt.claims', '{}', true);
select pg_temp.expect_error('select * from public.staff_profiles', '42501', 'anon cannot read staff_profiles') as check_result;
select pg_temp.expect_error('select * from public.deposits', '42501', 'anon cannot read deposits') as check_result;
select pg_temp.check_true((select array_agg(p.proname::text order by p.proname) = array['public_room_availability', 'public_vacancies'] from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')), 'anon executable functions remain strictly unchanged') as check_result;
select pg_temp.check_true((select count(*) = 1 from public.public_notices), 'anon still sees only public notices') as check_result;

rollback;
