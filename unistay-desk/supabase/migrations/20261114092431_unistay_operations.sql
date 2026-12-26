begin;

create function public.register_warden(p_user_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  insert into public.staff_profiles(user_id, display_name, role) values (p_user_id, p_name, 'warden');
end;
$$;
create function public.set_warden_enabled(p_user_id uuid, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.staff_profiles set enabled = p_enabled where user_id = p_user_id and role = 'warden';
  if not found then raise exception 'Warden not found' using errcode = '22023'; end if;
end;
$$;

-- A room is the lock boundary for capacity changes and new allocations.
-- Existing bed IDs/history are preserved when capacity is reduced.
create function public.configure_beds(p_room_id smallint, p_beds jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare item jsonb; n integer; old_n integer;
begin
  perform private.require_staff();
  if jsonb_typeof(p_beds) is distinct from 'array' then raise exception 'Beds must be an array' using errcode = '22023'; end if;
  n := jsonb_array_length(p_beds);
  if n not between 1 and 12 then raise exception 'Configure between 1 and 12 beds' using errcode = '22023'; end if;
  perform 1 from public.rooms where id = p_room_id for update;
  if not found then raise exception 'Room not found' using errcode = '22023'; end if;
  select count(*) into old_n from public.beds where room_id = p_room_id and enabled;
  if exists (
    select 1 from public.beds b join public.bed_allocations a on a.bed_id = b.id
    where b.room_id = p_room_id and a.ends_on is null
      and (n <> old_n or not exists (select 1 from jsonb_array_elements(p_beds) j where j->>'label' = b.label))
  ) then raise exception 'Move occupants out before changing room capacity or removing their beds' using errcode = '23514'; end if;
  if (select count(distinct j->>'label') from jsonb_array_elements(p_beds) j) <> n
     or (select count(distinct j->>'cupboard_number') from jsonb_array_elements(p_beds) j) <> n then
    raise exception 'Bed labels and cupboard numbers must be unique and present' using errcode = '22023';
  end if;
  -- Drop the immediate cupboard uniqueness restriction during swaps by assigning
  -- temporary unique values. The entire change is atomic and never externally visible.
  update public.beds set enabled = false, cupboard_number = 'reserved-' || substr(id::text,1,20) where room_id = p_room_id;
  for item in select value from jsonb_array_elements(p_beds) loop
    insert into public.beds(room_id,label,cupboard_number,enabled)
    values (p_room_id,item->>'label',item->>'cupboard_number',true)
    on conflict (room_id,label) do update set cupboard_number = excluded.cupboard_number, enabled = true;
  end loop;
end;
$$;

create function public.start_tenancy(p_resident_id uuid, p_bed_id uuid, p_move_in date, p_override numeric default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare room smallint; sharing smallint; rent numeric; tid uuid;
begin
  perform private.require_staff();
  if p_override is not null then perform private.require_admin(); end if;
  if p_move_in is null or p_move_in > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Move-in must be today or earlier' using errcode = '22023';
  end if;
  select room_id into room from public.beds where id = p_bed_id;
  perform 1 from public.rooms where id = room for update;
  if not exists (select 1 from public.beds where id = p_bed_id and enabled) then
    raise exception 'Enabled bed not found' using errcode = '22023';
  end if;
  perform 1 from public.residents where id = p_resident_id for update;
  if not found then raise exception 'Resident not found' using errcode = '22023'; end if;
  select count(*)::smallint into sharing from public.beds where room_id = room and enabled;
  select coalesce(p_override,monthly_amount) into rent from public.rent_rates where sharing_type = sharing;
  if rent is null then raise exception 'Admin must configure a rent rate for this sharing type' using errcode = '23514'; end if;
  insert into public.tenancies(resident_id,move_in_date,rent_override) values(p_resident_id,p_move_in,p_override) returning id into tid;
  insert into public.bed_allocations(tenancy_id,bed_id,starts_on) values(tid,p_bed_id,p_move_in);
  insert into public.tenancy_rates(tenancy_id,effective_from,monthly_amount,source)
    values(tid,p_move_in,rent,case when p_override is null then 'room_rate' else 'override' end);
  return tid;
end;
$$;

create function public.record_vacate_notice(p_tenancy_id uuid, p_intended_date date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.require_staff();
  perform 1 from public.tenancies where id = p_tenancy_id and move_out_date is null for update;
  if not found then raise exception 'Open tenancy not found' using errcode = '22023'; end if;
  insert into public.vacate_requests(tenancy_id,notice_date,intended_move_out_date,recorded_by)
  values(p_tenancy_id,(now() at time zone 'Asia/Kolkata')::date,p_intended_date,auth.uid()) returning id into v_id;
  return v_id;
end;
$$;
create function public.cancel_vacate_notice(p_tenancy_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  perform 1 from public.tenancies where id = p_tenancy_id for update;
  update public.vacate_requests set status = 'cancelled' where tenancy_id = p_tenancy_id and status = 'open';
  if not found then raise exception 'Open notice not found' using errcode = '22023'; end if;
end;
$$;
create function public.complete_move_out(p_tenancy_id uuid, p_date date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_staff();
  if p_date is null or p_date > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Checkout cannot be future dated' using errcode = '22023';
  end if;
  perform 1 from public.tenancies where id = p_tenancy_id and move_out_date is null for update;
  if not found then raise exception 'Open tenancy not found' using errcode = '22023'; end if;
  update public.bed_allocations set ends_on = p_date where tenancy_id = p_tenancy_id and ends_on is null;
  update public.tenancies set move_out_date = p_date where id = p_tenancy_id;
  update public.vacate_requests set status = 'completed' where tenancy_id = p_tenancy_id and status = 'open';
end;
$$;

-- Explicitly protected foundation operations. Billing generation, transfers with
-- configurable rate scheduling, and rent override edits arrive in Phases 2/3.
create function public.record_payment(p_due_id uuid, p_amount numeric, p_payment_date date,
  p_mode text, p_request_id uuid, p_upi_reference text default null)
returns public.payments language plpgsql security definer set search_path = '' as $$
declare due public.rent_dues; result public.payments; paid numeric; v_prefix text; seq bigint; snapshot jsonb;
begin
  perform private.require_staff();
  if p_request_id is null then raise exception 'Request ID required' using errcode = '22023'; end if;
  -- Serialise retries before locking dues; prevents concurrent duplicate requests.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text,0));
  select * into result from public.payments where request_id = p_request_id;
  if found then
    if result.due_id is distinct from p_due_id or result.amount is distinct from p_amount
       or result.payment_date is distinct from p_payment_date or result.mode is distinct from p_mode
       or result.upi_reference is distinct from nullif(btrim(p_upi_reference),'') then
      raise exception 'Request ID already used for different payment details' using errcode = '22023';
    end if;
    return result;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount >= 1000000 or p_amount <> round(p_amount,2)
     or p_amount::text in ('NaN','Infinity','-Infinity') then
    raise exception 'Amount must be positive with at most two decimals' using errcode = '22023';
  end if;
  if p_payment_date is null or p_payment_date > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Invalid payment date' using errcode = '22023';
  end if;
  select * into due from public.rent_dues where id = p_due_id for update;
  if not found then raise exception 'Due not found' using errcode = '22023'; end if;
  select coalesce(sum(p.amount),0) into paid from public.payments p
    where p.due_id = p_due_id and not exists (select 1 from public.payment_voids v where v.payment_id = p.id);
  if paid + p_amount > due.amount then raise exception 'Payment exceeds outstanding due' using errcode = '23514'; end if;
  v_prefix := 'UNI-' || to_char(now() at time zone 'Asia/Kolkata','YYYY-MM');
  insert into public.receipt_counters(prefix,last_value) values(v_prefix,1)
    on conflict (prefix) do update set last_value = public.receipt_counters.last_value + 1
    returning last_value into seq;
  select jsonb_build_object('pg_name',s.pg_name,'resident_name',r.name,
      'period_start',due.period_start,'period_end',due.period_end,'due_amount',due.amount)
    into snapshot from public.residents r join public.tenancies t on t.resident_id = r.id
    cross join public.settings s where t.id = due.tenancy_id;
  insert into public.payments(due_id,amount,payment_date,mode,upi_reference,receipt_number,receipt_snapshot,request_id,recorded_by)
    values(p_due_id,p_amount,p_payment_date,p_mode,nullif(btrim(p_upi_reference),''),
      v_prefix || '-' || lpad(seq::text,greatest(4,length(seq::text)),'0'),snapshot,p_request_id,auth.uid()) returning * into result;
  return result;
end;
$$;
create function public.void_payment(p_payment_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare due uuid;
begin
  perform private.require_admin();
  select due_id into due from public.payments where id = p_payment_id;
  if due is null then raise exception 'Payment not found' using errcode = '22023'; end if;
  perform 1 from public.rent_dues where id = due for update;
  insert into public.payment_voids(payment_id,reason,voided_by) values(p_payment_id,p_reason,auth.uid());
end;
$$;
create function public.record_deposit(p_tenancy_id uuid,p_amount numeric,p_received_on date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare did uuid;
begin
  perform private.require_admin();
  if p_amount <> round(p_amount,2) or p_received_on > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Invalid deposit amount or date' using errcode = '22023';
  end if;
  insert into public.deposits(tenancy_id,amount_received,received_on) values(p_tenancy_id,p_amount,p_received_on) returning id into did;
  return did;
end;
$$;
create function public.add_deposit_deduction(p_deposit_id uuid,p_amount numeric,p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.deposits; total numeric; did uuid;
begin
  perform private.require_admin();
  select * into d from public.deposits where id = p_deposit_id for update;
  if not found or d.status <> 'held' then raise exception 'Held deposit not found' using errcode = '22023'; end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount,2) then raise exception 'Invalid deduction amount' using errcode = '22023'; end if;
  select coalesce(sum(amount),0) into total from public.deposit_deductions where deposit_id = p_deposit_id;
  if total + p_amount > d.amount_received then raise exception 'Deductions exceed deposit' using errcode = '23514'; end if;
  insert into public.deposit_deductions(deposit_id,amount,reason) values(p_deposit_id,p_amount,p_reason) returning id into did;
  return did;
end;
$$;
create function public.remove_deposit_deduction(p_deduction_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare did uuid;
begin
  perform private.require_admin();
  select deposit_id into did from public.deposit_deductions where id = p_deduction_id;
  perform 1 from public.deposits where id = did and status = 'held' for update;
  if not found then raise exception 'Held deposit not found' using errcode = '22023'; end if;
  delete from public.deposit_deductions where id = p_deduction_id;
end;
$$;
create function public.settle_deposit(p_deposit_id uuid,p_settled_on date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_settled_on is null or p_settled_on > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Invalid settlement date' using errcode = '22023';
  end if;
  perform 1 from public.deposits where id = p_deposit_id and status = 'held' for update;
  if not found then raise exception 'Held deposit not found' using errcode = '22023'; end if;
  if not exists (select 1 from public.deposits d join public.tenancies t on t.id = d.tenancy_id
      where d.id = p_deposit_id and t.move_out_date is not null and t.move_out_date <= p_settled_on) then
    raise exception 'Complete checkout before deposit settlement' using errcode = '23514';
  end if;
  update public.deposits set status = 'settled', settled_on = p_settled_on where id = p_deposit_id;
end;
$$;

-- Revoke PUBLIC's implicit execute grant and explicitly list every staff RPC.
revoke all on function public.register_warden(uuid,text), public.set_warden_enabled(uuid,boolean),
 public.configure_beds(smallint,jsonb),public.start_tenancy(uuid,uuid,date,numeric),
 public.record_vacate_notice(uuid,date),public.cancel_vacate_notice(uuid),public.complete_move_out(uuid,date),
 public.record_payment(uuid,numeric,date,text,uuid,text),public.void_payment(uuid,text),
 public.record_deposit(uuid,numeric,date),public.add_deposit_deduction(uuid,numeric,text),
 public.remove_deposit_deduction(uuid),public.settle_deposit(uuid,date) from public,anon,authenticated;
grant execute on function public.register_warden(uuid,text), public.set_warden_enabled(uuid,boolean),
 public.configure_beds(smallint,jsonb),public.start_tenancy(uuid,uuid,date,numeric),
 public.record_vacate_notice(uuid,date),public.cancel_vacate_notice(uuid),public.complete_move_out(uuid,date),
 public.record_payment(uuid,numeric,date,text,uuid,text),public.void_payment(uuid,text),
 public.record_deposit(uuid,numeric,date),public.add_deposit_deduction(uuid,numeric,text),
 public.remove_deposit_deduction(uuid),public.settle_deposit(uuid,date) to authenticated;

commit;
