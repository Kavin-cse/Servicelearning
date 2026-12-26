-- Run only against a disposable database. Everything, including fixtures, rolls back.
begin;
set local timezone = 'Asia/Kolkata';
create temporary table test_ids (key text primary key, id uuid not null);
grant all on test_ids to anon, authenticated;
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
    raise exception 'FAIL: %, expected SQLSTATE %, received % (%)',label,expected_state,actual,sqlerrm;
  end;
  raise exception 'FAIL: %, expected error but operation succeeded',label;
end;
$$;

grant execute on function pg_temp.check_true(boolean,text),pg_temp.expect_error(text,text,text) to anon,authenticated;

select pg_temp.check_true((select count(*) = 48 from public.rooms),'48 rooms seeded') as check_result;
select pg_temp.check_true((select count(distinct floor) = 6 and min(id)=101 and max(id)=608 and min(floor)=1 from public.rooms),'only floors 1–6') as check_result;
select pg_temp.check_true((select count(*)=0 from public.beds),'no assumed bed counts') as check_result;
select pg_temp.check_true((select count(*)=7 from public.amenities),'seven all-inclusive amenities') as check_result;
select pg_temp.check_true((select quantity=4 and floor=6 from public.amenities where slug='washing-machines'),'four top-floor washing machines') as check_result;
select pg_temp.check_true((select monthly_amount=12000 from public.rent_rates where sharing_type=2),'two-sharing rate') as check_result;
select pg_temp.check_true((select monthly_amount=9000 from public.rent_rates where sharing_type=3),'three-sharing rate') as check_result;
select pg_temp.check_true((select billing_cycle='calendar_month' and due_day=5 and not prorate_mid_month and transfer_rent_behavior='next_due_month' and not store_full_id_numbers and not enforce_admin_mfa from public.settings),'configurable settings defaults') as check_result;
select pg_temp.check_true(not exists (
 select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','private') and c.relkind='r' and not c.relrowsecurity
),'RLS enabled on every application table') as check_result;
select pg_temp.check_true(not exists (
 select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','private') and p.prosecdef
 and not coalesce(p.proconfig @> array['search_path=""'],false)
),'all SECURITY DEFINER functions have fixed empty search_path') as check_result;
select pg_temp.check_true((select array_agg(p.proname::text order by p.proname)=array['public_room_availability','public_vacancies'] from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and has_function_privilege('anon',p.oid,'EXECUTE')
),'only approved public availability functions are anonymously executable') as check_result;
select pg_temp.check_true((select count(*)=2 from storage.buckets where not public and file_size_limit=5242880 and allowed_mime_types=array['image/jpeg','image/png','image/webp']),'both private buckets enforce MIME and size allowlists') as check_result;
select pg_temp.check_true((select proargnames=array['sharing_type','monthly_rent','vacant_beds'] from pg_proc where oid='public.public_vacancies()'::regprocedure),'public function returns only approved aggregate columns') as check_result;
select pg_temp.check_true((select prosecdef from pg_proc where oid='public.public_vacancies()'::regprocedure),'public aggregate is SECURITY DEFINER') as check_result;
select pg_temp.expect_error('insert into public.rooms values(1,0)' ,'23514','floor zero rejected') as check_result;
select pg_temp.expect_error('insert into public.rooms values(109,1)','23514','ninth room rejected') as check_result;

insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000001','admin@example.invalid'),
 ('00000000-0000-4000-8000-000000000002','warden@example.invalid'),
 ('00000000-0000-4000-8000-000000000003','outsider@example.invalid'),
 ('00000000-0000-4000-8000-000000000004','disabled@example.invalid');
insert into public.staff_profiles(user_id,display_name,role,enabled) values
 ('00000000-0000-4000-8000-000000000001','Test Admin','admin',true),
 ('00000000-0000-4000-8000-000000000002','Test Warden','warden',true),
 ('00000000-0000-4000-8000-000000000004','Disabled Warden','warden',false);

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
select pg_temp.check_true(private.is_staff() and private.is_admin(),'warden recognised with parity from database profile') as check_result;
select public.configure_beds(101::smallint,'[{"label":"A","cupboard_number":"101-A"},{"label":"B","cupboard_number":"101-B"}]');
select public.configure_beds(102::smallint,'[{"label":"A","cupboard_number":"102-A"},{"label":"B","cupboard_number":"102-B"},{"label":"C","cupboard_number":"102-C"}]');
select pg_temp.check_true((select count(*)=5 from public.beds where enabled),'warden can configure beds') as check_result;
select pg_temp.expect_error($q$select public.configure_beds(103::smallint,'[{"label":"A","cupboard_number":"X"},{"label":"B","cupboard_number":"X"}]')$q$,'22023','duplicate cupboards rejected') as check_result;
insert into public.residents(id,name,phone,guardian_name,guardian_phone,id_type,id_last_four) values
 ('10000000-0000-4000-8000-000000000001','Test Resident One','9000000001','Test Guardian','9000000002','aadhaar','1234'),
 ('10000000-0000-4000-8000-000000000002','Test Resident Two','9000000003','Test Guardian','9000000004','passport','5678');
select pg_temp.check_true((select count(*)=2 from public.residents),'warden can add/read residents') as check_result;
update public.residents set college_or_workplace='Test College' where id='10000000-0000-4000-8000-000000000001';
select pg_temp.check_true((select college_or_workplace='Test College' from public.residents where id='10000000-0000-4000-8000-000000000001'),'warden can edit residents') as check_result;
savepoint warden_override_check;
insert into test_ids values('warden_override_tenancy',public.start_tenancy('10000000-0000-4000-8000-000000000001',(select id from public.beds where room_id=101 and label='A'),current_date-10,100));
select pg_temp.check_true((select rent_override=100 from public.tenancies where id=(select id from test_ids where key='warden_override_tenancy')),'warden can set tenancy rent override') as check_result;
rollback to warden_override_check;
insert into test_ids values('tenancy',public.start_tenancy('10000000-0000-4000-8000-000000000001',(select id from public.beds where room_id=101 and label='A'),current_date-10));
select pg_temp.check_true((select count(*)=1 from public.bed_status where status='occupied'),'bed occupancy derived from allocation') as check_result;
select pg_temp.expect_error($q$select public.start_tenancy('10000000-0000-4000-8000-000000000002',(select id from public.beds where room_id=101 and label='A'),current_date-5)$q$,'23P01','overlapping bed allocation blocked by exclusion constraint') as check_result;
select pg_temp.check_true((select count(*)=1 from public.tenancies),'failed allocation rolls back tenancy') as check_result;
select pg_temp.expect_error($q$select public.configure_beds(101::smallint,'[{"label":"A","cupboard_number":"101-A"}]')$q$,'23514','occupied room capacity cannot silently change') as check_result;
select public.record_vacate_notice((select id from test_ids where key='tenancy'),current_date+30);
select pg_temp.check_true((select count(*)=1 from public.bed_status where status='notice_period'),'notice-period bed remains occupied') as check_result;
select pg_temp.check_true((select status='on_notice' from public.resident_status where id='10000000-0000-4000-8000-000000000001'),'resident notice status derived') as check_result;
savepoint warden_parity_check;
update public.settings set due_day=15;
select pg_temp.check_true((select due_day=15 from public.settings),'warden can update settings') as check_result;
update public.rent_rates set monthly_amount=9500 where sharing_type=3;
select pg_temp.check_true((select monthly_amount=9500 from public.rent_rates where sharing_type=3),'warden can alter rent rates') as check_result;
insert into public.rent_rates values(4,5000);
select pg_temp.check_true((select count(*)=1 from public.rent_rates where sharing_type=4),'warden can insert rates') as check_result;
select public.register_warden('00000000-0000-4000-8000-000000000003','Peer Warden');
select pg_temp.check_true((select role='warden' from public.staff_profiles where user_id='00000000-0000-4000-8000-000000000003'),'warden can register another warden') as check_result;
select public.record_deposit((select id from test_ids where key='tenancy'),10000,current_date);
select pg_temp.check_true((select count(*)=1 from public.deposits),'warden can record and read deposits') as check_result;
insert into public.notices(title,body,is_public) values('Warden Public','Safe notice',true);
select pg_temp.check_true((select count(*)=1 from public.notices where is_public),'warden can publish public notices') as check_result;
rollback to warden_parity_check;
select pg_temp.expect_error($q$update public.tenancies set rent_override=1$q$,'42501','direct rent override update denied') as check_result;
select pg_temp.expect_error($q$update public.staff_profiles set role='admin'$q$,'42501','warden cannot self-promote') as check_result;
select pg_temp.expect_error($q$insert into public.resident_identity_secrets values('10000000-0000-4000-8000-000000000001',repeat('x',60),1)$q$,'42501','direct identity insertion denied even when storage is disabled') as check_result;
insert into public.notices(title,body) values('Staff only','Private operational note');
select pg_temp.expect_error($q$insert into storage.objects(bucket_id,name) values('checklist-photos','bypass.jpg')$q$,'42501','direct upload bypass rejected') as check_result;

reset role;
insert into public.rent_dues(id,tenancy_id,period_start,period_end,due_date,amount)
 values('20000000-0000-4000-8000-000000000001',(select id from test_ids where key='tenancy'),current_date-10,current_date+20,current_date+5,12000),
 ('20000000-0000-4000-8000-000000000002',(select id from test_ids where key='tenancy'),current_date-40,current_date-10,current_date-35,12000);
insert into storage.objects(bucket_id,name) values('checklist-photos','private-test.jpg');
set local role authenticated;
select pg_temp.check_true((select status='pending' from public.due_balances where id='20000000-0000-4000-8000-000000000001'),'unpaid future due is pending') as check_result;
select pg_temp.check_true((select status='overdue' from public.due_balances where id='20000000-0000-4000-8000-000000000002'),'unpaid past due is overdue') as check_result;
insert into test_ids values('payment',(public.record_payment('20000000-0000-4000-8000-000000000001',5000,current_date,'UPI','30000000-0000-4000-8000-000000000001','TEST-REF')).id);
select pg_temp.check_true((select status='partial' and paid_amount=5000 and pending_amount=7000 from public.due_balances where id='20000000-0000-4000-8000-000000000001'),'part payment derives partial status and balance') as check_result;
select pg_temp.check_true((public.record_payment('20000000-0000-4000-8000-000000000001',5000,current_date,'UPI','30000000-0000-4000-8000-000000000001','TEST-REF')).id=(select id from test_ids where key='payment'),'payment retry is idempotent') as check_result;
select pg_temp.expect_error($q$select public.record_payment('20000000-0000-4000-8000-000000000001',5001,current_date,'UPI','30000000-0000-4000-8000-000000000001','TEST-REF')$q$,'22023','idempotency key cannot change payment details') as check_result;
select pg_temp.expect_error($q$select public.record_payment('20000000-0000-4000-8000-000000000001',7001,current_date,'cash',gen_random_uuid())$q$,'23514','overpayment blocked') as check_result;
select pg_temp.expect_error($q$select public.record_payment('20000000-0000-4000-8000-000000000001',1.001,current_date,'cash',gen_random_uuid())$q$,'22023','fractional paise rejected') as check_result;
select pg_temp.expect_error($q$select public.record_payment('20000000-0000-4000-8000-000000000001',-1,current_date,'cash',gen_random_uuid())$q$,'22023','negative payment rejected') as check_result;
select pg_temp.expect_error($q$select public.record_payment(gen_random_uuid(),1,current_date,'cash',gen_random_uuid())$q$,'22023','invalid due ID rejected') as check_result;
select pg_temp.expect_error($q$update public.payments set amount=1$q$,'42501','warden cannot edit payments') as check_result;
select pg_temp.expect_error($q$delete from public.payments$q$,'42501','warden cannot delete payments') as check_result;
savepoint warden_void_check;
select public.void_payment((select id from test_ids where key='payment'),'Warden correction');
select pg_temp.check_true((select count(*)=1 from public.payment_voids),'warden can void payments') as check_result;
rollback to warden_void_check;
select public.record_payment('20000000-0000-4000-8000-000000000001',7000,current_date,'cash','30000000-0000-4000-8000-000000000002');
select pg_temp.check_true((select status='paid' and pending_amount=0 from public.due_balances where id='20000000-0000-4000-8000-000000000001'),'full payment derives paid status') as check_result;
select pg_temp.check_true((select count(*)=0 from storage.objects),'staff cannot directly read or sign storage objects') as check_result;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
select pg_temp.check_true(private.is_admin(),'admin works without MFA when enforcement is off') as check_result;
select pg_temp.expect_error($q$update public.settings set enforce_admin_mfa=true$q$,'42501','cannot enable MFA enforcement without verified TOTP session') as check_result;
select pg_temp.expect_error($q$delete from public.payments$q$,'42501','admin cannot directly delete payments') as check_result;
select pg_temp.expect_error($q$update public.payments set amount=1$q$,'42501','admin cannot directly edit payments') as check_result;
select public.void_payment((select id from test_ids where key='payment'),'Incorrect amount recorded');
select pg_temp.check_true((select status='partial' and paid_amount=7000 and pending_amount=5000 from public.due_balances where id='20000000-0000-4000-8000-000000000001'),'admin void restores outstanding balance') as check_result;
select pg_temp.check_true((select amount=5000 from public.payments where id=(select id from test_ids where key='payment')),'void retains original payment') as check_result;
select pg_temp.expect_error($q$select public.void_payment((select id from test_ids where key='payment'),'Again')$q$,'23505','payment cannot be voided twice') as check_result;
select public.record_payment('20000000-0000-4000-8000-000000000001',5000,current_date,'cash','30000000-0000-4000-8000-000000000003');
select pg_temp.check_true((select count(*)=3 and count(distinct receipt_number)=3 from public.payments),'voided receipt number retained and never reused') as check_result;
select pg_temp.check_true((select array_agg(right(receipt_number,4) order by receipt_number)=array['0001','0002','0003'] from public.payments),'sequential receipt numbers') as check_result;
insert into test_ids values('deposit',public.record_deposit((select id from test_ids where key='tenancy'),10000,current_date-10));
select public.add_deposit_deduction((select id from test_ids where key='deposit'),1500,'Cupboard repair');
select pg_temp.check_true((select refund_amount=8500 from public.deposit_balances),'itemised deductions compute refund') as check_result;
select pg_temp.expect_error($q$select public.add_deposit_deduction((select id from test_ids where key='deposit'),9000,'Too much')$q$,'23514','deductions cannot exceed deposit') as check_result;
select pg_temp.expect_error($q$select public.settle_deposit((select id from test_ids where key='deposit'),current_date)$q$,'23514','deposit settlement requires checkout') as check_result;
insert into public.notices(title,body,is_public) values('Public announcement','Available for everyone to read.',true);
update public.settings set store_full_id_numbers=true;
select public.save_resident_identity('10000000-0000-4000-8000-000000000001',(select id_type from public.residents where id='10000000-0000-4000-8000-000000000001'),(select id_last_four from public.residents where id='10000000-0000-4000-8000-000000000001'),repeat('x',60));
select pg_temp.check_true((select count(*)=1 from public.resident_identity_secrets),'admin-only optional ciphertext storage') as check_result;
select pg_temp.expect_error($q$update public.settings set store_full_id_numbers=false$q$,'23514','disable full-ID toggle requires explicit ciphertext purge') as check_result;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
select pg_temp.check_true((select count(*)=1 from public.resident_identity_secrets),'warden can read optional full IDs with parity') as check_result;
select pg_temp.expect_error($q$insert into public.resident_identity_secrets values('10000000-0000-4000-8000-000000000002',repeat('x',60),1)$q$,'42501','direct full ID insert blocked even when toggle is on') as check_result;
select pg_temp.expect_error($q$insert into public.payments default values$q$,'42501','direct payment insertion bypass is blocked') as check_result;
select pg_temp.expect_error($q$update public.notices set created_by='00000000-0000-4000-8000-000000000001'$q$,'42501','staff cannot forge notice creator') as check_result;
select pg_temp.expect_error($q$update public.residents set id=gen_random_uuid()$q$,'42501','staff cannot rewrite resident identifiers') as check_result;

select pg_temp.check_true((select count(*)=1 from public.deposit_balances),'warden can read deposit refund view with parity') as check_result;
savepoint warden_notice_deposit_check;
update public.notices set body='Warden updated public content' where is_public;
select pg_temp.check_true((select body='Warden updated public content' from public.notices where is_public),'warden can edit public notices with parity') as check_result;
select pg_temp.expect_error($q$select public.settle_deposit((select id from test_ids where key='deposit'),current_date)$q$,'23514','deposit settlement still requires checkout for warden') as check_result;
select public.add_deposit_deduction((select id from test_ids where key='deposit'),100,'Warden check');
select pg_temp.check_true((select refund_amount=8400 from public.deposit_balances),'warden can add deposit deduction with parity') as check_result;
rollback to warden_notice_deposit_check;

set local role anon;
select set_config('request.jwt.claims','{}',true);
select pg_temp.expect_error('select * from public.residents','42501','anonymous cannot read resident data') as check_result;
select pg_temp.expect_error('select * from public.tenancies','42501','anonymous cannot read tenancies') as check_result;
select pg_temp.expect_error('select * from public.beds','42501','anonymous cannot enumerate beds') as check_result;
select pg_temp.expect_error('select * from public.payments','42501','anonymous cannot read payments') as check_result;
select pg_temp.expect_error('select * from public.resident_identity_secrets','42501','anonymous cannot read full IDs') as check_result;
select pg_temp.expect_error('select created_by from public.notices','42501','public notices do not disclose staff IDs') as check_result;
select pg_temp.check_true((select count(*)=1 from public.public_notices),'anonymous sees only public notices') as check_result;
select pg_temp.check_true((select vacant_beds=1 and monthly_rent=12000 from public.public_vacancies() where sharing_type=2),'anonymous aggregate excludes notice-period bed') as check_result;
select pg_temp.check_true((select vacant_beds=3 from public.public_vacancies() where sharing_type=3),'anonymous aggregate groups by derived sharing type') as check_result;
select pg_temp.expect_error($q$select public.configure_beds(101::smallint,'[]')$q$,'42501','anonymous cannot execute operational RPC') as check_result;
select pg_temp.check_true((select count(*)=0 from storage.objects),'anonymous cannot read private storage') as check_result;
select pg_temp.expect_error($q$insert into storage.objects(bucket_id,name) values('id-proofs','evil.svg')$q$,'42501','anonymous cannot upload objects') as check_result;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2","user_metadata":{"role":"admin"}}',true);
select pg_temp.check_true(not private.is_staff() and not private.is_admin(),'user metadata cannot forge an admin role') as check_result;
select pg_temp.check_true((select count(*)=0 from public.residents),'authenticated non-staff cannot read residents') as check_result;
select pg_temp.expect_error($q$select public.record_payment('20000000-0000-4000-8000-000000000001',1,current_date,'cash',gen_random_uuid())$q$,'42501','authenticated outsider cannot record payments') as check_result;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal2"}',true);
select pg_temp.check_true((select count(*)=0 from public.residents),'disabled staff cannot read residents') as check_result;
select pg_temp.expect_error($q$select public.configure_beds(103::smallint,'[]')$q$,'42501','disabled staff cannot call operations') as check_result;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
update public.settings set enforce_admin_mfa=true;
select pg_temp.check_true(private.is_admin(),'AAL2 admin retains access with enforcement on') as check_result;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
select pg_temp.check_true((select count(*)=0 from public.residents),'AAL1 admin blocked by MFA enforcement') as check_result;
select pg_temp.expect_error($q$select public.void_payment((select id from test_ids where key='payment'),'Cannot bypass MFA')$q$,'42501','AAL1 admin cannot invoke privileged RPC') as check_result;
select pg_temp.check_true((select count(*)=1 from public.staff_profiles),'own profile readable for MFA challenge screen') as check_result;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
select pg_temp.check_true(not private.is_staff() and (select count(*)=0 from public.residents),'staff MFA enforcement also blocks AAL1 warden') as check_result;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
select pg_temp.check_true(private.is_staff(),'AAL2 warden retains access with MFA enforcement on') as check_result;
select public.complete_move_out((select id from test_ids where key='tenancy'),current_date);
select pg_temp.check_true((select count(*)=5 from public.bed_status where status='vacant'),'checkout frees bed') as check_result;
select pg_temp.check_true((select status='moved_out' from public.resident_status where id='10000000-0000-4000-8000-000000000001'),'checkout derives moved-out resident status') as check_result;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select public.settle_deposit((select id from test_ids where key='deposit'),current_date);
select pg_temp.check_true((select status='settled' and refund_amount=8500 from public.deposit_balances),'admin settles computed refund') as check_result;
select pg_temp.expect_error($q$select public.add_deposit_deduction((select id from test_ids where key='deposit'),1,'Late change')$q$,'22023','settled deposit cannot gain deductions') as check_result;
select public.set_warden_enabled('00000000-0000-4000-8000-000000000002',false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
select pg_temp.check_true((select count(*)=0 from public.residents),'disabling warden invalidates existing JWT access immediately') as check_result;

reset role;
select pg_temp.expect_error('update public.payments set amount=1','23514','immutability trigger also blocks privileged accidental edits') as check_result;
select pg_temp.expect_error('delete from public.payment_voids','23514','void record is immutable') as check_result;
select pg_temp.expect_error('delete from public.rent_dues','23514','issued dues are immutable') as check_result;
rollback;
