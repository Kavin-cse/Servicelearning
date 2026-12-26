begin;
set local timezone = 'Asia/Kolkata';
create temporary table test_ids(key text primary key,id uuid);
grant all on test_ids to authenticated;
create function pg_temp.check_true(ok boolean,label text) returns text language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %',label;end if;return 'PASS: '||label;end;$$;
create function pg_temp.expect_error(statement text,expected text,label text) returns text language plpgsql as $$
declare actual text;
begin begin execute statement;exception when others then get stacked diagnostics actual=returned_sqlstate;
 if actual=expected then return 'PASS: '||label;end if;raise exception 'FAIL: %, expected %, got % (%)',label,expected,actual,sqlerrm;end;
 raise exception 'FAIL: %, operation unexpectedly succeeded',label;end;$$;
grant execute on function pg_temp.check_true(boolean,text),pg_temp.expect_error(text,text,text) to anon,authenticated;
insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000001','admin@example.invalid'),('00000000-0000-4000-8000-000000000002','warden@example.invalid'),('00000000-0000-4000-8000-000000000003','outsider@example.invalid');
insert into public.staff_profiles(user_id,display_name,role) values('00000000-0000-4000-8000-000000000001','Admin','admin'),('00000000-0000-4000-8000-000000000002','Warden','warden');
insert into public.residents(id,name,phone,guardian_name,guardian_phone,id_type,id_last_four) values('10000000-0000-4000-8000-000000000001','Resident One','9000000001','Guardian','9000000002','aadhaar','1234'),('10000000-0000-4000-8000-000000000002','Resident Two','9000000003','Guardian','9000000004','aadhaar','5678');


set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","aal":"aal1","role":"authenticated"}',true);
select public.configure_beds(101::smallint,'[{"label":"A","cupboard_number":"A"},{"label":"B","cupboard_number":"B"}]');
insert into test_ids values('t1',public.start_tenancy('10000000-0000-4000-8000-000000000001',(select id from public.beds where room_id=101 and label='A'),current_date));
select public.generate_dues(current_date);
insert into test_ids values('p1',(public.record_payment((select id from public.rent_dues),4000,current_date,'cash',gen_random_uuid())).id);
select public.record_payment((select id from public.rent_dues),3000,current_date,'cash',gen_random_uuid());
select public.void_payment((select id from test_ids where key='p1'),'Duplicate entry');
select pg_temp.check_true((public.monthly_report(current_date)->>'collected')::numeric=3000,'report collection excludes voided payments') as check_result;
select pg_temp.check_true((public.monthly_report(current_date)->>'pending')::numeric=9000,'report pending reconciles with non-void balance') as check_result;
select pg_temp.check_true((public.monthly_report(current_date)->>'billed')::numeric=12000,'report billed includes complete monthly dues') as check_result;
select pg_temp.check_true((public.monthly_report(current_date)->>'occupancy')::numeric=50,'occupancy uses configured beds') as check_result;
select pg_temp.check_true(jsonb_array_length(public.monthly_report(current_date)->'payments')=2,'report export retains voided receipt rows') as check_result;
select pg_temp.check_true(jsonb_array_length(public.monthly_report(current_date)->'trend')=6,'report contains six trend months') as check_result;
select pg_temp.check_true(not (public.monthly_report(current_date)->'dues'->0 ? 'id_last_four'),'report excludes identity details') as check_result;
insert into public.notices(title,body,is_public) values('Public test','No personal information',true),('Private test','Staff content',false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","aal":"aal1","role":"authenticated"}',true);
select pg_temp.check_true((public.monthly_report(current_date)->>'collected')::numeric=3000,'warden can invoke monthly report with parity') as check_result;
select pg_temp.check_true((select count(*)=1 from public.notice_authors()),'staff can resolve notice authors without full profile access') as check_result;
set local role anon;
select set_config('request.jwt.claims','{}',true);
select pg_temp.expect_error($q$select public.monthly_report(current_date)$q$,'42501','anonymous cannot invoke owner report') as check_result;
select pg_temp.expect_error($q$select public.notice_authors()$q$,'42501','anonymous cannot read author directory') as check_result;
select pg_temp.check_true((select count(*)=1 from public.public_notices),'anonymous public notice list excludes private notices') as check_result;
rollback;
