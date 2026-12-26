begin;

create or replace function public.transfer_bed(p_tenancy_id uuid,p_bed_id uuid,p_date date) returns void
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
  new_rate:=coalesce(t.rent_override,(select monthly_amount from public.rent_rates where sharing_type=sharing));
  if new_rate is null then raise exception 'Admin must configure destination sharing rent' using errcode='23514'; end if;
  effective:=case when cfg.transfer_rent_behavior='transfer_date' then p_date
    else private.next_billing_boundary(t.move_in_date,p_date,cfg.billing_cycle) end;
  if t.rent_override is null then
    if exists(select 1 from public.rent_dues where tenancy_id=t.id and period_end>effective) then
      raise exception 'Transfer rate would change an issued due; choose a later date or retain the current rate with an admin override' using errcode='23514';
    end if;
    -- A policy change must not leave a superseded future transfer rate behind.
    delete from public.tenancy_rates where tenancy_id=t.id and source='transfer' and effective_from>=effective;
    insert into public.tenancy_rates(tenancy_id,effective_from,monthly_amount,source)
      values(t.id,effective,new_rate,'transfer')
      on conflict(tenancy_id,effective_from) do update set monthly_amount=excluded.monthly_amount,source=excluded.source;
  end if;
  update public.bed_allocations set ends_on=p_date where id=old_a.id;
  insert into public.bed_allocations(tenancy_id,bed_id,starts_on) values(t.id,p_bed_id,p_date);
end;
$$;

-- A safe billing-cycle transition with issued periods belongs to Phase 3.
-- Until then, refuse the change instead of allowing ambiguous period boundaries.
create function private.guard_billing_cycle_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.billing_cycle is distinct from old.billing_cycle
     and exists(select 1 from public.rent_dues) then
    raise exception 'Billing cycle cannot change after dues have been issued; a reviewed period transition is required' using errcode='23514';
  end if;
  return new;
end;
$$;
create trigger billing_cycle_change_guard before update on public.settings
  for each row execute function private.guard_billing_cycle_change();
revoke all on function private.guard_billing_cycle_change() from public,anon,authenticated;

commit;
