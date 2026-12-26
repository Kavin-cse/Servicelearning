begin;

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
revoke create on schema public from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

create table public.settings (
  id boolean primary key default true check (id),
  pg_name text not null default 'Unistay Boys PG' check (length(pg_name) between 1 and 120),
  billing_cycle text not null default 'calendar_month' check (billing_cycle in ('calendar_month', 'move_in_anniversary')),
  due_day smallint not null default 5 check (due_day between 1 and 28),
  prorate_mid_month boolean not null default false,
  transfer_rent_behavior text not null default 'next_due_month' check (transfer_rent_behavior in ('next_due_month', 'transfer_date')),
  store_full_id_numbers boolean not null default false,
  enforce_admin_mfa boolean not null default false,
  timezone text not null default 'Asia/Kolkata' check (timezone = 'Asia/Kolkata')
);

create table public.staff_profiles (
  user_id uuid primary key references auth.users(id),
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  role text not null check (role in ('admin', 'warden')),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

-- A disabled profile loses access immediately, even with an unexpired JWT.
-- Never trust user-editable JWT metadata for role assignment.
create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_profiles p cross join public.settings s
    where p.user_id = (select auth.uid()) and p.enabled
      and (p.role <> 'admin' or not s.enforce_admin_mfa or (select auth.jwt()->>'aal') = 'aal2')
  );
$$;
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_staff() and exists (
    select 1 from public.staff_profiles where user_id = (select auth.uid()) and role = 'admin'
  );
$$;
create function private.require_staff() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'Active staff session required' using errcode = '42501'; end if;
end;
$$;
create function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admin session required' using errcode = '42501'; end if;
end;
$$;

create table public.rent_rates (
  sharing_type smallint primary key check (sharing_type between 1 and 12),
  monthly_amount numeric(12,2) not null check (monthly_amount > 0 and monthly_amount < 1000000)
);
create table public.amenities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (length(name) between 1 and 100),
  description text not null check (length(description) <= 500),
  quantity smallint check (quantity > 0),
  floor smallint check (floor between 1 and 6),
  display_order smallint not null default 0
);
create table public.rooms (
  id smallint primary key,
  floor smallint not null check (floor between 1 and 6),
  check (id between floor * 100 + 1 and floor * 100 + 8)
);
create table public.beds (
  id uuid primary key default gen_random_uuid(),
  room_id smallint not null references public.rooms(id),
  label text not null check (length(btrim(label)) between 1 and 20),
  cupboard_number text not null check (length(btrim(cupboard_number)) between 1 and 30),
  enabled boolean not null default true,
  unique (room_id, label),
  unique (room_id, cupboard_number)
);
create table public.residents (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  phone text not null check (phone ~ '^\+?[0-9]{10,15}$'),
  guardian_name text not null check (length(btrim(guardian_name)) between 1 and 120),
  guardian_phone text not null check (guardian_phone ~ '^\+?[0-9]{10,15}$'),
  college_or_workplace text check (length(college_or_workplace) <= 200),
  id_type text not null check (id_type in ('aadhaar', 'passport', 'driving_licence', 'voter_id', 'other')),
  id_last_four text not null check (id_last_four ~ '^[A-Za-z0-9]{4}$'),
  created_at timestamptz not null default now()
);
-- Optional ciphertext only; Phase 2 encrypts/decrypts with a server-held AES-GCM key.
-- No plaintext ID column and no resident photo column.
create table public.resident_identity_secrets (
  resident_id uuid primary key references public.residents(id),
  ciphertext text not null check (length(ciphertext) between 40 and 2000),
  key_version smallint not null default 1 check (key_version > 0)
);
create table public.tenancies (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents(id),
  move_in_date date not null,
  move_out_date date,
  rent_override numeric(12,2) check (rent_override > 0 and rent_override < 1000000),
  created_at timestamptz not null default now(),
  check (move_out_date is null or move_out_date >= move_in_date)
);
create unique index one_open_tenancy_per_resident on public.tenancies(resident_id) where move_out_date is null;
create table public.bed_allocations (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null references public.tenancies(id),
  bed_id uuid not null references public.beds(id),
  starts_on date not null,
  ends_on date,
  check (ends_on is null or ends_on > starts_on),
  exclude using gist (bed_id with =, daterange(starts_on, ends_on, '[)') with &&),
  exclude using gist (tenancy_id with =, daterange(starts_on, ends_on, '[)') with &&)
);
create index allocations_tenancy_idx on public.bed_allocations(tenancy_id);
create index allocations_bed_idx on public.bed_allocations(bed_id);
-- Billing rate schedule, separate from allocation history. Future rate changes do
-- not rewrite issued dues. All writes go through admin/operational functions.
create table public.tenancy_rates (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null references public.tenancies(id),
  effective_from date not null,
  monthly_amount numeric(12,2) not null check (monthly_amount > 0 and monthly_amount < 1000000),
  source text not null check (source in ('room_rate', 'override', 'transfer', 'rate_change')),
  unique (tenancy_id, effective_from)
);
create table public.vacate_requests (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null references public.tenancies(id),
  notice_date date not null,
  intended_move_out_date date not null,
  status text not null default 'open' check (status in ('open', 'cancelled', 'completed')),
  recorded_by uuid not null references public.staff_profiles(user_id),
  check (intended_move_out_date >= notice_date)
);
create unique index one_open_notice on public.vacate_requests(tenancy_id) where status = 'open';
create index vacate_tenancy_idx on public.vacate_requests(tenancy_id);
create table public.rent_dues (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null references public.tenancies(id),
  period_start date not null,
  period_end date not null,
  due_date date not null,
  amount numeric(12,2) not null check (amount > 0 and amount < 1000000),
  rate_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(rate_snapshot) = 'object'),
  created_at timestamptz not null default now(),
  check (period_end > period_start),
  unique (tenancy_id, period_start),
  exclude using gist (tenancy_id with =, daterange(period_start, period_end, '[)') with &&)
);
create index dues_due_date_idx on public.rent_dues(due_date);
create table public.receipt_counters (
  prefix text primary key check (prefix ~ '^UNI-[0-9]{4}-[0-9]{2}$'),
  last_value bigint not null check (last_value > 0)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  due_id uuid not null references public.rent_dues(id),
  amount numeric(12,2) not null check (amount > 0 and amount < 1000000),
  payment_date date not null,
  mode text not null check (mode in ('UPI', 'cash')),
  upi_reference text check (length(btrim(upi_reference)) between 1 and 150),
  receipt_number text not null unique check (receipt_number ~ '^UNI-[0-9]{4}-[0-9]{2}-[0-9]{4,}$'),
  receipt_snapshot jsonb not null check (jsonb_typeof(receipt_snapshot) = 'object'),
  request_id uuid not null unique,
  recorded_by uuid not null references public.staff_profiles(user_id),
  created_at timestamptz not null default now(),
  check (mode = 'UPI' or upi_reference is null)
);
create index payments_due_idx on public.payments(due_id);
-- A void is a financial correction record, never an edit to a payment.
create table public.payment_voids (
  payment_id uuid primary key references public.payments(id),
  reason text not null check (length(btrim(reason)) between 3 and 500),
  voided_by uuid not null references public.staff_profiles(user_id),
  voided_at timestamptz not null default now()
);
create table public.deposits (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null unique references public.tenancies(id),
  amount_received numeric(12,2) not null check (amount_received >= 0 and amount_received < 1000000),
  received_on date not null,
  status text not null default 'held' check (status in ('held', 'settled')),
  settled_on date,
  check ((status = 'held' and settled_on is null) or (status = 'settled' and settled_on >= received_on))
);
create table public.deposit_deductions (
  id uuid primary key default gen_random_uuid(),
  deposit_id uuid not null references public.deposits(id),
  amount numeric(12,2) not null check (amount > 0 and amount < 1000000),
  reason text not null check (length(btrim(reason)) between 3 and 500)
);
create index deductions_deposit_idx on public.deposit_deductions(deposit_id);
create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null references public.tenancies(id),
  kind text not null check (kind in ('move_in', 'move_out')),
  notes text check (length(notes) <= 4000),
  completed_at timestamptz,
  completed_by uuid references public.staff_profiles(user_id),
  unique (tenancy_id, kind),
  check ((completed_at is null) = (completed_by is null))
);
create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.checklists(id),
  item text not null check (length(btrim(item)) between 1 and 100),
  condition text not null check (condition in ('good', 'damaged', 'missing', 'not_applicable')),
  notes text check (length(notes) <= 1000),
  unique (checklist_id, item)
);
create table public.checklist_photos (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.checklists(id),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null check (byte_size between 1 and 5242880),
  uploaded_by uuid not null references public.staff_profiles(user_id),
  created_at timestamptz not null default now(),
  check (storage_path ~ ('^' || checklist_id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$'))
);
create index checklist_photos_checklist_idx on public.checklist_photos(checklist_id);
create table public.rules_versions (
  id uuid primary key default gen_random_uuid(),
  version text not null unique check (length(btrim(version)) between 1 and 30),
  content text not null check (length(btrim(content)) between 1 and 30000),
  effective_on date not null,
  created_at timestamptz not null default now()
);
create table public.rules_acceptances (
  id uuid primary key default gen_random_uuid(),
  tenancy_id uuid not null references public.tenancies(id),
  rules_version_id uuid not null references public.rules_versions(id),
  accepted_on date not null,
  recorded_by uuid not null default auth.uid() references public.staff_profiles(user_id),
  unique (tenancy_id, rules_version_id)
);
create index rules_acceptances_version_idx on public.rules_acceptances(rules_version_id);
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 150),
  body text not null check (length(btrim(body)) between 1 and 10000),
  pinned boolean not null default false,
  is_public boolean not null default false,
  created_by uuid not null default auth.uid() references public.staff_profiles(user_id),
  created_at timestamptz not null default now()
);

-- RLS is also enabled on counter and optional-secret tables.
do $$
declare t text;
begin
  foreach t in array array['settings','staff_profiles','rent_rates','amenities','rooms','beds',
    'residents','resident_identity_secrets','tenancies','bed_allocations','tenancy_rates',
    'vacate_requests','rent_dues','receipt_counters','payments','payment_voids','deposits',
    'deposit_deductions','checklists','checklist_items','checklist_photos','rules_versions',
    'rules_acceptances','notices']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end;
$$;

grant select on public.staff_profiles to authenticated;
create policy staff_read_profiles on public.staff_profiles for select to authenticated
using (user_id = (select auth.uid()) or (select private.is_admin()));
-- Profile writes are RPC-only, preventing self-promotion and last-admin removal.

do $$
declare t text;
begin
  foreach t in array array['settings','rent_rates','amenities','rooms','beds','residents','tenancies',
    'bed_allocations','tenancy_rates','vacate_requests','rent_dues','payments','payment_voids',
    'checklists','checklist_items','checklist_photos','rules_versions','rules_acceptances','notices']
  loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy staff_read on public.%I for select to authenticated using ((select private.is_staff()))', t);
  end loop;
  foreach t in array array['resident_identity_secrets','deposits','deposit_deductions','receipt_counters']
  loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy admin_read on public.%I for select to authenticated using ((select private.is_admin()))', t);
  end loop;
  foreach t in array array['rent_rates','amenities','resident_identity_secrets']
  loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy admin_insert on public.%I for insert to authenticated with check ((select private.is_admin()))', t);
    execute format('create policy admin_update on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format('create policy admin_delete on public.%I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
  foreach t in array array['residents','checklists','checklist_items']
  loop
    execute format('grant insert, update on public.%I to authenticated', t);
    execute format('create policy staff_insert on public.%I for insert to authenticated with check ((select private.is_staff()))', t);
    execute format('create policy staff_update on public.%I for update to authenticated using ((select private.is_staff())) with check ((select private.is_staff()))', t);
  end loop;
end;
$$;
grant update on public.settings to authenticated;
create policy admin_update_settings on public.settings for update to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
grant insert on public.rules_versions to authenticated;
create policy admin_create_rules on public.rules_versions for insert to authenticated with check ((select private.is_admin()));
grant insert on public.rules_acceptances to authenticated;
create policy staff_accept_rules on public.rules_acceptances for insert to authenticated
with check ((select private.is_staff()) and recorded_by = (select auth.uid()));
grant insert, update, delete on public.notices to authenticated;
create policy staff_insert_notice on public.notices for insert to authenticated
with check ((select private.is_staff()) and created_by = (select auth.uid()) and (not is_public or (select private.is_admin())));
create policy staff_update_notice on public.notices for update to authenticated
using ((select private.is_staff()) and (not is_public or (select private.is_admin())))
with check ((select private.is_staff()) and (not is_public or (select private.is_admin())));
create policy staff_delete_notice on public.notices for delete to authenticated
using ((select private.is_staff()) and (not is_public or (select private.is_admin())));
-- Public notices are intentionally non-aggregate content. Use a column-limited,
-- security-invoker view, NOT a SECURITY DEFINER function returning staff records.
grant select (id, title, body, pinned, is_public, created_at) on public.notices to anon;
create policy anonymous_public_notices on public.notices for select to anon using (is_public);
create view public.public_notices with (security_invoker = true, security_barrier = true) as
select id, title, body, pinned, created_at from public.notices where is_public;
grant select on public.public_notices to anon, authenticated;

create function private.reject_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'Immutable record: updates and deletes are forbidden' using errcode = '23514'; end;
$$;
do $$
declare t text;
begin
  foreach t in array array['payments','payment_voids','rent_dues','rules_versions','rules_acceptances'] loop
    execute format('create trigger immutable_record before update or delete on public.%I for each row execute function private.reject_mutation()', t);
  end loop;
end;
$$;
create function private.guard_settings() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.enforce_admin_mfa and not old.enforce_admin_mfa and coalesce(auth.jwt()->>'aal','') <> 'aal2' then
    raise exception 'Verify TOTP before enforcing admin MFA' using errcode = '42501';
  end if;
  if not new.store_full_id_numbers and exists (select 1 from public.resident_identity_secrets) then
    raise exception 'Purge optional full-ID ciphertext before disabling storage' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger settings_guard before update on public.settings for each row execute function private.guard_settings();
create function private.guard_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((select store_full_id_numbers from public.settings), false) then
    raise exception 'Full ID storage is disabled' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger identity_guard before insert or update on public.resident_identity_secrets for each row execute function private.guard_identity();

create view public.bed_status with (security_invoker = true) as
select b.id, b.room_id, b.label, b.cupboard_number, b.enabled,
  a.tenancy_id,
  case when a.id is null then 'vacant'
       when exists (select 1 from public.vacate_requests v where v.tenancy_id = a.tenancy_id and v.status = 'open') then 'notice_period'
       else 'occupied' end as status
from public.beds b left join public.bed_allocations a on a.bed_id = b.id
  and a.starts_on <= (now() at time zone 'Asia/Kolkata')::date
  and (a.ends_on is null or a.ends_on > (now() at time zone 'Asia/Kolkata')::date);
create view public.resident_status with (security_invoker = true) as
select r.id,
  case when t.id is null and exists (select 1 from public.tenancies history where history.resident_id = r.id) then 'moved_out'
       when exists (select 1 from public.vacate_requests v where v.tenancy_id = t.id and v.status = 'open') then 'on_notice'
       else 'active' end as status
from public.residents r left join public.tenancies t on t.resident_id = r.id and t.move_out_date is null;
create view public.due_balances with (security_invoker = true) as
select d.*, coalesce(p.paid,0)::numeric(12,2) as paid_amount,
  (d.amount - coalesce(p.paid,0))::numeric(12,2) as pending_amount,
  case when coalesce(p.paid,0) >= d.amount then 'paid'
       when d.due_date < (now() at time zone 'Asia/Kolkata')::date then 'overdue'
       when coalesce(p.paid,0) > 0 then 'partial' else 'pending' end as status
from public.rent_dues d left join lateral (
  select sum(p.amount) as paid from public.payments p
  where p.due_id = d.id and not exists (select 1 from public.payment_voids v where v.payment_id = p.id)
) p on true;
create view public.deposit_balances with (security_invoker = true) as
select d.*, coalesce(x.total,0)::numeric(12,2) as deductions,
  (d.amount_received - coalesce(x.total,0))::numeric(12,2) as refund_amount
from public.deposits d left join lateral (
  select sum(amount) as total from public.deposit_deductions x where x.deposit_id = d.id
) x on true;
grant select on public.bed_status, public.resident_status, public.due_balances, public.deposit_balances to authenticated;

-- This is the ONLY anonymous-callable application function. No IDs, floor/room
-- numbers, personal data, notice dates, or configurable query parameters escape.
create function public.public_vacancies()
returns table (sharing_type smallint, monthly_rent numeric, vacant_beds bigint)
language sql stable security definer set search_path = '' as $$
  with capacity as (
    select room_id, count(*)::smallint as sharing_type from public.beds where enabled group by room_id
  ), vacancies as (
    select c.sharing_type, count(*) as vacant_beds
    from public.beds b join capacity c on c.room_id = b.room_id
    where b.enabled and not exists (
      select 1 from public.bed_allocations a where a.bed_id = b.id
        and a.starts_on <= (now() at time zone 'Asia/Kolkata')::date
        and (a.ends_on is null or a.ends_on > (now() at time zone 'Asia/Kolkata')::date)
    ) group by c.sharing_type
  )
  select r.sharing_type, r.monthly_amount, coalesce(v.vacant_beds,0)
  from public.rent_rates r left join vacancies v using (sharing_type) order by r.sharing_type;
$$;

-- All files are private. Direct browser uploads and signing are denied: later
-- server routes validate staff JWT, decode/re-encode images (EXIF stripped),
-- validate ownership, and issue signed URLs with a fixed 60-second lifetime.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('checklist-photos','checklist-photos',false,5242880,array['image/jpeg','image/png','image/webp']),
       ('id-proofs','id-proofs',false,5242880,array['image/jpeg','image/png','image/webp']);
do $$
begin
  alter table storage.objects enable row level security;
exception
  when insufficient_privilege then null;
end $$;
-- No object policies are intentionally granted to anon/authenticated. This also
-- prevents bypassing EXIF stripping or minting arbitrary long-lived signed URLs.

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_staff(), private.is_admin() to authenticated;
revoke all on function public.public_vacancies() from public, anon, authenticated;
grant execute on function public.public_vacancies() to anon, authenticated;

commit;
