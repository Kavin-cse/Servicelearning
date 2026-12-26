-- Tests for public_room_availability() and settings.show_room_availability.
begin;
set local timezone = 'Asia/Kolkata';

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
grant execute on function pg_temp.check_true(boolean, text), pg_temp.expect_error(text, text, text) to anon, authenticated, service_role;

-- Verify default toggle and security definer properties.
select pg_temp.check_true((select show_room_availability from public.settings), 'show_room_availability defaults to ON') as check_result;
select pg_temp.check_true((select prosecdef and provolatile = 's' and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.public_room_availability()'::regprocedure), 'public_room_availability is STABLE SECURITY DEFINER with empty search_path') as check_result;
select pg_temp.check_true((select proargnames = array['granularity','floor','room_number','sharing_type','bed_count','free_beds','rent_per_bed'] from pg_proc where oid = 'public.public_room_availability()'::regprocedure), 'public_room_availability exposes only approved columns') as check_result;

-- Seed isolated fixtures for rooms, beds, residents, notice, and rent override.
insert into auth.users(id, email) values
 ('00000000-0000-4000-8000-000000000011', 'tour-admin@example.invalid'),
 ('00000000-0000-4000-8000-000000000012', 'tour-warden@example.invalid');
insert into public.staff_profiles(user_id, display_name, role, enabled) values
 ('00000000-0000-4000-8000-000000000011', 'Tour Admin', 'admin', true),
 ('00000000-0000-4000-8000-000000000012', 'Tour Warden', 'warden', true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated","aal":"aal2"}', true);

-- Configure room 101 (2 beds), room 102 (3 beds), room 201 (2 beds). Rooms 103..608 remain unconfigured (0 beds).
select public.configure_beds(101::smallint, '[{"label":"A","cupboard_number":"C-101-A"},{"label":"B","cupboard_number":"C-101-B"}]');
select public.configure_beds(102::smallint, '[{"label":"A","cupboard_number":"C-102-A"},{"label":"B","cupboard_number":"C-102-B"},{"label":"C","cupboard_number":"C-102-C"}]');
select public.configure_beds(201::smallint, '[{"label":"A","cupboard_number":"C-201-A"},{"label":"B","cupboard_number":"C-201-B"}]');

insert into public.residents(id, name, phone, guardian_name, guardian_phone, id_type, id_last_four) values
 ('10000000-0000-4000-8000-000000000011', 'Private Occupant One', '9888800001', 'Private Guardian', '9888800002', 'aadhaar', '1111'),
 ('10000000-0000-4000-8000-000000000012', 'Private Notice Two', '9888800003', 'Private Guardian 2', '9888800004', 'aadhaar', '2222');

-- Occupy 101-A with a custom override (must NOT leak) and put 101-B on notice period (must count unavailable!).
select public.start_tenancy('10000000-0000-4000-8000-000000000011', (select id from public.beds where room_id = 101 and label = 'A'), current_date - 5, 15500);
create temporary table tour_test_ids(k text primary key, id uuid not null);
grant all on tour_test_ids to authenticated;
insert into tour_test_ids values ('t2', public.start_tenancy('10000000-0000-4000-8000-000000000012', (select id from public.beds where room_id = 101 and label = 'B'), current_date - 3));
select public.record_vacate_notice((select id from tour_test_ids where k = 't2'), current_date + 10);

-- Test warden can toggle show_room_availability with parity, then restore ON for subsequent room-mode test
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000012","role":"authenticated","aal":"aal1"}', true);
update public.settings set show_room_availability = false;
select pg_temp.check_true((select not show_room_availability from public.settings), 'warden can change show_room_availability with parity') as check_result;
update public.settings set show_room_availability = true;

-- Test anonymous access with setting ON
set local role anon;
select set_config('request.jwt.claims', '{}', true);
select pg_temp.expect_error('select * from public.settings', '42501', 'anonymous cannot read settings table') as check_result;
select pg_temp.expect_error('select * from public.rooms', '42501', 'anonymous cannot read rooms table') as check_result;
select pg_temp.expect_error('select * from public.beds', '42501', 'anonymous cannot read beds table') as check_result;
select pg_temp.expect_error('select * from public.residents', '42501', 'anonymous cannot read residents table') as check_result;
select pg_temp.expect_error('select * from public.tenancies', '42501', 'anonymous cannot read tenancies table') as check_result;
select pg_temp.expect_error('select * from public.vacate_requests', '42501', 'anonymous cannot read vacate_requests table') as check_result;
select pg_temp.check_true((select count(*) = 3 from public.public_room_availability()), 'unconfigured zero-bed rooms omitted when toggle ON') as check_result;
select pg_temp.check_true((select bool_and(granularity = 'room') from public.public_room_availability()), 'room granularity reported when toggle ON') as check_result;
select pg_temp.check_true((select free_beds = 0 and bed_count = 2 and sharing_type = 2 and rent_per_bed = 12000 from public.public_room_availability() where room_number = 101), 'room 101 excludes occupied and notice-period bed and hides rent_override') as check_result;
select pg_temp.check_true((select free_beds = 3 and bed_count = 3 and sharing_type = 3 and rent_per_bed = 9000 from public.public_room_availability() where room_number = 102), 'room 102 reports 3 free beds at standard rate') as check_result;
select pg_temp.check_true((select array_agg(k order by k) = array['bed_count','floor','free_beds','granularity','rent_per_bed','room_number','sharing_type'] from jsonb_object_keys((select to_jsonb(r) from public.public_room_availability() r limit 1)) k), 'JSON shape contains zero personal columns or IDs') as check_result;

-- Switch setting OFF as admin and verify aggregate-only behavior
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated","aal":"aal2"}', true);
update public.settings set show_room_availability = false;
select pg_temp.check_true((select not show_room_availability from public.settings), 'admin can turn show_room_availability OFF') as check_result;

set local role anon;
select set_config('request.jwt.claims', '{}', true);
select pg_temp.check_true((select bool_and(granularity = 'aggregate' and room_number is null) from public.public_room_availability()), 'aggregate mode hides every room_number when toggle OFF') as check_result;
select pg_temp.check_true((select count(*) = 3 from public.public_room_availability()), 'aggregate mode groups by (floor, sharing_type)') as check_result;
select pg_temp.check_true((select bed_count = 2 and free_beds = 0 from public.public_room_availability() where floor = 1 and sharing_type = 2), 'aggregate mode sums floor 1 2-sharing correctly') as check_result;
select pg_temp.check_true((select bed_count = 3 and free_beds = 3 from public.public_room_availability() where floor = 1 and sharing_type = 3), 'aggregate mode sums floor 1 3-sharing correctly') as check_result;
select pg_temp.check_true((select bed_count = 2 and free_beds = 2 from public.public_room_availability() where floor = 2 and sharing_type = 2), 'aggregate mode sums floor 2 2-sharing correctly') as check_result;

rollback;
