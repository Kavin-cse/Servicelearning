-- A due belongs to the first bed actually occupied in its billing period.
-- An empty (same-day) allocation records history but never occupies a day.
create view public.rent_directory with (security_invoker = true) as
select d.*, p.name as resident_name, location.room_id, location.floor, location.bed_label
from public.due_balances d
join public.tenancies t on t.id = d.tenancy_id
join public.residents p on p.id = t.resident_id
left join lateral (
  select b.room_id, r.floor, b.label as bed_label
  from public.bed_allocations a
  join public.beds b on b.id = a.bed_id
  join public.rooms r on r.id = b.room_id
  where a.tenancy_id = d.tenancy_id
    and daterange(a.starts_on, a.ends_on, '[)') && daterange(d.period_start, d.period_end, '[)')
  order by a.starts_on, a.id
  limit 1
) location on true;

revoke all on public.rent_directory from public, anon, authenticated;
grant select on public.rent_directory to authenticated;

create function private.snapshot_receipt_location() returns trigger
language plpgsql set search_path = '' as $$
declare context jsonb;
begin
  select jsonb_build_object('room', d.room_id::text, 'bed', d.bed_label, 'staff_name', staff.display_name)
    into strict context
    from public.rent_directory d join public.staff_profiles staff on staff.user_id = new.recorded_by
    where d.id = new.due_id;
  new.receipt_snapshot := new.receipt_snapshot || context;
  return new;
end;
$$;
revoke all on function private.snapshot_receipt_location() from public, anon, authenticated;
create trigger capture_receipt_context before insert on public.payments
for each row execute function private.snapshot_receipt_location();
