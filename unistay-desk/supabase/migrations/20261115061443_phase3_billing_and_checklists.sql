begin;

create function private.generate_month(p_month date) returns integer
language plpgsql security definer set search_path='' as $$
declare cfg public.settings; t public.tenancies; first_day date; start_day date; end_day date;
  charge_start date; charge_end date; due_day date; total numeric; added integer:=0; affected integer;
  today date:=(now() at time zone 'Asia/Kolkata')::date;
begin
  if p_month is null or p_month<'2000-01-01' or p_month>today then
    raise exception 'Choose a billing month from January 2000 through today' using errcode='22023';
  end if;
  first_day:=date_trunc('month',p_month)::date;
  select * into cfg from public.settings where id for share;
  for t in select * from public.tenancies order by id for update loop
    start_day:=first_day;
    if cfg.billing_cycle='move_in_anniversary' then
      start_day:=first_day+least(extract(day from t.move_in_date)::integer,
        extract(day from first_day+interval '1 month - 1 day')::integer)-1;
    end if;
    end_day:=private.next_billing_boundary(t.move_in_date,start_day,cfg.billing_cycle);
    if start_day>today or t.move_in_date>=end_day or coalesce(t.move_out_date,end_day)<=start_day
       or t.move_out_date=t.move_in_date then continue; end if;
    if exists(select 1 from public.rent_dues where tenancy_id=t.id and period_start=start_day) then continue; end if;
    -- Prorated periods are finalised in arrears: no immutable estimated checkout bill.
    if cfg.prorate_mid_month and end_day>today then continue; end if;
    charge_start:=case when cfg.prorate_mid_month then greatest(start_day,t.move_in_date) else start_day end;
    charge_end:=case when cfg.prorate_mid_month then least(end_day,coalesce(t.move_out_date,end_day)) else end_day end;
    select round(sum(coalesce(
      (select monthly_amount from public.tenancy_rates where tenancy_id=t.id and effective_from<=d::date order by effective_from desc limit 1),
      (select monthly_amount from public.tenancy_rates where tenancy_id=t.id order by effective_from limit 1)
    ))/(end_day-start_day),2) into total
      from generate_series(charge_start::timestamp,(charge_end-1)::timestamp,interval '1 day') d;
    if total is null then raise exception 'Tenancy has no rent rate' using errcode='23514'; end if;
    if total<=0 then continue; end if;
    due_day:=date_trunc('month',case when cfg.prorate_mid_month then end_day else start_day end)::date+cfg.due_day-1;
    if due_day<(case when cfg.prorate_mid_month then end_day else start_day end) then due_day:=(due_day+interval '1 month')::date; end if;
    insert into public.rent_dues(tenancy_id,period_start,period_end,due_date,amount,rate_snapshot)
      values(t.id,start_day,end_day,due_day,total,jsonb_build_object('billing_cycle',cfg.billing_cycle,
        'prorated',cfg.prorate_mid_month,'charge_start',charge_start,'charge_end',charge_end,'transfer_policy',cfg.transfer_rent_behavior))
      on conflict(tenancy_id,period_start) do nothing;
    get diagnostics affected=row_count;added:=added+affected;
  end loop;
  return added;
end;
$$;
create function public.generate_dues(p_month date) returns integer
language plpgsql security definer set search_path='' as $$
begin perform private.require_admin();return private.generate_month(p_month);end;
$$;
-- Cron can call this private, owner-only function without forging a user's JWT.
create function private.scheduled_dues() returns void
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Kolkata')::date;
begin
  perform private.generate_month((date_trunc('month',today)-interval '1 month')::date);
  perform private.generate_month(today);
end;
$$;

create function public.set_tenancy_override(p_tenancy_id uuid,p_amount numeric,p_effective date) returns void
language plpgsql security definer set search_path='' as $$
declare t public.tenancies;
begin
  perform private.require_admin();
  select * into t from public.tenancies where id=p_tenancy_id and move_out_date is null for update;
  if not found then raise exception 'Open tenancy not found' using errcode='22023';end if;
  if p_amount is null or p_amount<=0 or p_amount>=1000000 or p_amount<>round(p_amount,2)
    or p_amount::text in ('NaN','Infinity','-Infinity') or p_effective is null
    or p_effective<(now() at time zone 'Asia/Kolkata')::date or p_effective<t.move_in_date then
    raise exception 'Use a positive rent and an effective date today or later' using errcode='22023';end if;
  if exists(select 1 from public.rent_dues where tenancy_id=t.id and period_end>p_effective) then
    raise exception 'Override would change an issued due; choose a later date' using errcode='23514';end if;
  update public.tenancies set rent_override=p_amount where id=t.id;
  delete from public.tenancy_rates where tenancy_id=t.id and effective_from>=p_effective;
  insert into public.tenancy_rates(tenancy_id,effective_from,monthly_amount,source) values(t.id,p_effective,p_amount,'override');
end;
$$;

create function public.save_checklist(p_tenancy_id uuid,p_kind text,p_notes text,p_items jsonb,p_complete boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare cid uuid; entry jsonb;
begin
  perform private.require_staff();
  if p_kind not in ('move_in','move_out') or p_kind is null or p_complete is null
    or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)<>4 then
    raise exception 'Provide four condition items and a valid checklist kind' using errcode='22023';end if;
  if (select count(distinct x->>'item') from jsonb_array_elements(p_items) x
      where x->>'item' in ('Room walls and floor','Bed and mattress','Cupboard and lock','Keys and fittings'))<>4 then
    raise exception 'Include all required condition items' using errcode='22023';end if;
  perform 1 from public.tenancies where id=p_tenancy_id for update;
  if not found then raise exception 'Tenancy not found' using errcode='22023';end if;
  insert into public.checklists(tenancy_id,kind,notes,completed_at,completed_by)
    values(p_tenancy_id,p_kind,p_notes,case when p_complete then now() end,case when p_complete then auth.uid() end)
    on conflict(tenancy_id,kind) do update set notes=excluded.notes,completed_at=excluded.completed_at,completed_by=excluded.completed_by returning id into cid;
  for entry in select value from jsonb_array_elements(p_items) loop
    insert into public.checklist_items(checklist_id,item,condition,notes) values(cid,entry->>'item',entry->>'condition',entry->>'notes')
      on conflict(checklist_id,item) do update set condition=excluded.condition,notes=excluded.notes;
  end loop;
  return cid;
end;
$$;
create function private.validate_rules_acceptance() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.accepted_on>(now() at time zone 'Asia/Kolkata')::date
     or not exists(select 1 from public.tenancies where id=new.tenancy_id and move_in_date<=new.accepted_on and (move_out_date is null or move_out_date>=new.accepted_on))
     or not exists(select 1 from public.rules_versions where id=new.rules_version_id and effective_on<=new.accepted_on) then
    raise exception 'Acceptance must be within the tenancy and after the rules become effective' using errcode='23514';end if;
  return new;
end;
$$;
create trigger rules_acceptance_dates before insert on public.rules_acceptances for each row execute function private.validate_rules_acceptance();
revoke all on function private.generate_month(date),private.scheduled_dues(),private.validate_rules_acceptance(),
 public.generate_dues(date),public.set_tenancy_override(uuid,numeric,date),public.save_checklist(uuid,text,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.generate_dues(date),public.set_tenancy_override(uuid,numeric,date),public.save_checklist(uuid,text,text,jsonb,boolean) to authenticated;
-- Keep all checklist item changes atomic and enforce the fixed required item set.
revoke insert,update on public.checklists,public.checklist_items from authenticated;
revoke update(notes,completed_at,completed_by) on public.checklists from authenticated;
revoke update(item,condition,notes) on public.checklist_items from authenticated;
commit;
