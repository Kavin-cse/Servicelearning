begin;

-- Admin toggle for room-level vs per-floor/sharing aggregate public availability.
alter table public.settings
  add column show_room_availability boolean not null default true;

-- Narrowly scoped anonymous-callable function for the public landing page and 3D tour.
-- Never returns resident names, tenancy rows, cupboard numbers, bed IDs, dates, or rent overrides.
create function public.public_room_availability()
returns table (
  granularity text,
  floor smallint,
  room_number smallint,
  sharing_type smallint,
  bed_count integer,
  free_beds bigint,
  rent_per_bed numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with today_ist as (
    select (now() at time zone 'Asia/Kolkata')::date as d
  ),
  room_beds as (
    select
      b.room_id,
      r.floor,
      count(*)::integer as bed_count,
      count(*) filter (
        where not exists (
          select 1
          from public.bed_allocations a
          where a.bed_id = b.id
            and (
              (
                a.starts_on <= (select d from today_ist)
                and (a.ends_on is null or a.ends_on > (select d from today_ist))
              )
              or (
                a.ends_on is null
                and exists (
                  select 1
                  from public.vacate_requests v
                  where v.tenancy_id = a.tenancy_id
                    and v.status = 'open'
                )
              )
            )
        )
      )::bigint as free_beds
    from public.beds b
    join public.rooms r on r.id = b.room_id
    where b.enabled
    group by b.room_id, r.floor
  ),
  room_summary as (
    select
      rb.floor,
      rb.room_id as room_number,
      rb.bed_count::smallint as sharing_type,
      rb.bed_count,
      rb.free_beds,
      rr.monthly_amount as rent_per_bed
    from room_beds rb
    left join public.rent_rates rr
      on rr.sharing_type = rb.bed_count::smallint
  ),
  cfg as (
    select coalesce((select s.show_room_availability from public.settings s limit 1), true) as show_rooms
  )
  select
    'room'::text as granularity,
    rs.floor,
    rs.room_number,
    rs.sharing_type,
    rs.bed_count,
    rs.free_beds,
    rs.rent_per_bed
  from room_summary rs
  where (select show_rooms from cfg)
  union all
  select
    'aggregate'::text as granularity,
    rs.floor,
    null::smallint as room_number,
    rs.sharing_type,
    sum(rs.bed_count)::integer as bed_count,
    sum(rs.free_beds)::bigint as free_beds,
    rs.rent_per_bed
  from room_summary rs
  where not (select show_rooms from cfg)
  group by rs.floor, rs.sharing_type, rs.rent_per_bed
  order by floor, room_number nulls last, sharing_type;
$$;

revoke all on function public.public_room_availability() from public, anon, authenticated;
grant execute on function public.public_room_availability() to anon, authenticated;

commit;
