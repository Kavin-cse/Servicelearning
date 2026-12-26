-- Called only by the guarded local runner after creating two Auth users.
begin;
set local timezone = 'Asia/Kolkata';
lock table public.residents, public.beds, public.staff_profiles in access exclusive mode;
select set_config('unistay.demo_admin', :'admin_id', true);
select set_config('unistay.demo_warden', :'warden_id', true);
do $$ begin
 if exists(select 1 from public.residents) or exists(select 1 from public.beds) or exists(select 1 from public.staff_profiles)
 or exists(select 1 from auth.users where id not in(current_setting('unistay.demo_admin')::uuid,current_setting('unistay.demo_warden')::uuid)) then
 raise exception 'Database changed after preflight';end if;
 if not exists(select 1 from auth.users where id=current_setting('unistay.demo_admin')::uuid and email='demo-admin@unistay.invalid')
 or not exists(select 1 from auth.users where id=current_setting('unistay.demo_warden')::uuid and email='demo-warden@unistay.invalid') then raise exception 'Demo Auth identity mismatch';end if;
end $$;
create schema unistay_demo;
revoke all on schema unistay_demo from public,anon,authenticated,service_role;
create table unistay_demo.marker(id boolean primary key default true check(id), admin_id uuid not null, warden_id uuid not null, original_mfa boolean not null, created_at timestamptz not null default now());
alter table unistay_demo.marker enable row level security;
insert into unistay_demo.marker(admin_id,warden_id,original_mfa)
select :'admin_id',:'warden_id',enforce_admin_mfa from public.settings;
insert into public.staff_profiles(user_id,display_name,role) values(:'admin_id','Demo Admin','admin'),(:'warden_id','Demo Warden','warden');
-- Only an empty, explicitly disposable local database may receive this change.
update public.settings set enforce_admin_mfa=false;
select set_config('request.jwt.claims',jsonb_build_object('sub',:'admin_id','role','authenticated','aal','aal1')::text,true);
do $$
declare room smallint; count_beds integer; index integer; resident uuid; bed uuid; tenancy uuid;
begin
 for room in select id from public.rooms where floor in(1,2) order by id loop
   count_beds:=case when room%2=1 then 2 else 3 end;
   perform public.configure_beds(room,(select jsonb_agg(jsonb_build_object('label',chr(64+n),'cupboard_number','DEMO-'||room||'-'||chr(64+n)) order by n) from generate_series(1,count_beds) n));
 end loop;
 for index in 1..29 loop
   resident:=('d3000000-0000-4000-8000-'||lpad(index::text,12,'0'))::uuid;
   insert into public.residents(id,name,phone,guardian_name,guardian_phone,id_type,id_last_four,college_or_workplace)
   values(resident,'Demo Resident '||lpad(index::text,2,'0'),(9000000000+index)::text,'Demo Guardian '||lpad(index::text,2,'0'),(9100000000+index)::text,'other','DEMO','Fictional Demo College');
   select b.id into bed from public.beds b where b.enabled and not exists(select 1 from public.bed_allocations a where a.bed_id=b.id and a.ends_on is null) order by b.room_id,b.label limit 1;
   tenancy:=public.start_tenancy(resident,bed,current_date-20);
 end loop;
 select id into tenancy from public.tenancies where resident_id='d3000000-0000-4000-8000-000000000001';
 select b.id into bed from public.beds b where b.room_id=208 and b.label='C';
 perform public.transfer_bed(tenancy,bed,current_date-3);
 select id into tenancy from public.tenancies where resident_id='d3000000-0000-4000-8000-000000000002';
 perform public.record_vacate_notice(tenancy,current_date+10);
 select id into tenancy from public.tenancies where resident_id='d3000000-0000-4000-8000-000000000029';
 perform public.complete_move_out(tenancy,current_date-1);
end $$;
commit;
