begin;

-- Opting into TOTP must protect direct Data API calls as well as the UI.
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_profiles p cross join public.settings s
    where p.user_id = (select auth.uid()) and p.enabled
      and (p.role <> 'admin' or (
        not s.enforce_admin_mfa and not exists (
          select 1 from auth.mfa_factors f where f.user_id=p.user_id and f.status='verified' and f.factor_type='totp'
        )
      ) or (select auth.jwt()->>'aal') = 'aal2')
  );
$$;

-- Only the caller's authorization context is returned, including before MFA.
create function public.staff_access_context()
returns table(user_id uuid,display_name text,role text,enabled boolean,requires_mfa boolean,aal text)
language sql stable security definer set search_path = '' as $$
  select p.user_id,p.display_name,p.role,p.enabled,
    p.role='admin' and (s.enforce_admin_mfa or exists (
      select 1 from auth.mfa_factors f where f.user_id=p.user_id and f.status='verified' and f.factor_type='totp'
    )),coalesce(auth.jwt()->>'aal','aal1')
  from public.staff_profiles p cross join public.settings s where p.user_id=auth.uid();
$$;
revoke all on function public.staff_access_context() from public,anon,authenticated;
grant execute on function public.staff_access_context() to authenticated;

-- Empty daily ranges preserve same-day transfer/checkout history without counting
-- the bed twice. Exclusion constraints still reject actual overlapping stays.
alter table public.bed_allocations drop constraint bed_allocations_check;
alter table public.bed_allocations add constraint allocation_date_order check(ends_on is null or ends_on >= starts_on);

create function private.next_billing_boundary(p_anchor date,p_date date,p_cycle text) returns date
language plpgsql immutable set search_path = '' as $$
declare month_start date; candidate date; anchor_day integer;
begin
  month_start:=date_trunc('month',p_date)::date;
  if p_cycle='calendar_month' then return (month_start+interval '1 month')::date; end if;
  anchor_day:=extract(day from p_anchor)::integer;
  candidate:=month_start + (least(anchor_day,extract(day from (month_start+interval '1 month - 1 day'))::integer)-1);
  if candidate<=p_date then
    month_start:=(month_start+interval '1 month')::date;
    candidate:=month_start + (least(anchor_day,extract(day from (month_start+interval '1 month - 1 day'))::integer)-1);
  end if;
  return candidate;
end;
$$;

create function public.transfer_bed(p_tenancy_id uuid,p_bed_id uuid,p_date date) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tenancies; old_a public.bed_allocations; target_room smallint;
  new_rate numeric; sharing smallint; effective date; cfg public.settings;
begin
  perform private.require_staff();
  select * into t from public.tenancies where id=p_tenancy_id and move_out_date is null for update;
  if not found then raise exception 'Open tenancy not found' using errcode='22023'; end if;
  select * into old_a from public.bed_allocations where tenancy_id=p_tenancy_id and ends_on is null for update;
  if not found then raise exception 'Current allocation not found' using errcode='22023'; end if;
  if p_date is null or p_date<old_a.starts_on or p_date>(now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Transfer date must be between current allocation start and today' using errcode='22023';
  end if;
  if old_a.bed_id=p_bed_id then raise exception 'Select a different bed' using errcode='22023'; end if;
  select room_id into target_room from public.beds where id=p_bed_id;
  -- Always lock rooms in ascending order so opposing transfers cannot deadlock.
  perform 1 from public.rooms where id in (target_room,(select room_id from public.beds where id=old_a.bed_id)) order by id for update;
  if not exists(select 1 from public.beds where id=p_bed_id and enabled) then
    raise exception 'Enabled destination bed not found' using errcode='22023';
  end if;
  select * into cfg from public.settings;
  select count(*)::smallint into sharing from public.beds where room_id=target_room and enabled;
  select coalesce(t.rent_override,monthly_amount) into new_rate from public.rent_rates where sharing_type=sharing;
  if new_rate is null then raise exception 'Admin must configure destination sharing rent' using errcode='23514'; end if;
  effective:=case when cfg.transfer_rent_behavior='transfer_date' then p_date
    else private.next_billing_boundary(t.move_in_date,p_date,cfg.billing_cycle) end;
  if t.rent_override is null then
    if exists(select 1 from public.rent_dues where tenancy_id=t.id and period_end>effective) then
      raise exception 'Transfer rate would change an issued due; choose a later date or retain the current rate with an admin override' using errcode='23514';
    end if;
    insert into public.tenancy_rates(tenancy_id,effective_from,monthly_amount,source)
      values(t.id,effective,new_rate,'transfer')
      on conflict(tenancy_id,effective_from) do update set monthly_amount=excluded.monthly_amount,source=excluded.source;
  end if;
  update public.bed_allocations set ends_on=p_date where id=old_a.id;
  insert into public.bed_allocations(tenancy_id,bed_id,starts_on) values(t.id,p_bed_id,p_date);
end;
$$;
revoke all on function private.next_billing_boundary(date,date,text) from public,anon,authenticated;
revoke all on function public.transfer_bed(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.transfer_bed(uuid,uuid,date) to authenticated;

create view public.resident_directory with(security_invoker=true) as
select r.*,rs.status,t.id as tenancy_id,t.move_in_date,t.rent_override,
 b.id as bed_id,b.room_id,b.label as bed_label,b.cupboard_number
from public.residents r join public.resident_status rs on rs.id=r.id
left join public.tenancies t on t.resident_id=r.id and t.move_out_date is null
left join public.bed_allocations a on a.tenancy_id=t.id and a.ends_on is null
left join public.beds b on b.id=a.bed_id;
revoke all on public.resident_directory from anon,authenticated;
grant select on public.resident_directory to authenticated;

create function private.guard_identity_summary() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if (new.id_type,new.id_last_four) is distinct from (old.id_type,old.id_last_four)
     and exists(select 1 from public.resident_identity_secrets where resident_id=old.id) then
    raise exception 'Ask admin to remove the stored full ID before changing its summary' using errcode='23514';
  end if;
  return new;
end;
$$;
create trigger resident_identity_summary_guard before update on public.residents for each row execute function private.guard_identity_summary();
revoke all on function private.guard_identity_summary() from public,anon,authenticated;

commit;
