begin;
create function public.monthly_report(p_month date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare first_day date:=date_trunc('month',p_month)::date; last_day date; result jsonb;
begin
 perform private.require_admin();
 if p_month is null or p_month<'2000-01-01' or p_month>'2100-12-31' then raise exception 'Invalid report month' using errcode='22023';end if;
 last_day:=(first_day+interval '1 month')::date;
 with dues as (
   select d.id,d.tenancy_id,r.name as resident,d.period_start,d.period_end,d.due_date,d.amount,d.paid_amount,d.pending_amount,d.status
   from public.due_balances d join public.tenancies t on t.id=d.tenancy_id join public.residents r on r.id=t.resident_id
   where d.period_start>=first_day and d.period_start<last_day
 ), receipts as (
   select p.id,p.receipt_number,p.due_id,p.amount,p.payment_date,p.mode,p.upi_reference,
     p.receipt_snapshot->>'resident_name' as resident,v.reason as void_reason,v.voided_at
   from public.payments p left join public.payment_voids v on v.payment_id=p.id
   where p.payment_date>=first_day and p.payment_date<last_day
 ), trend as (
   select to_char(m,'YYYY-MM') as month,coalesce((select sum(p.amount) from public.payments p
     where p.payment_date>=m::date and p.payment_date<(m+interval '1 month')::date
     and not exists(select 1 from public.payment_voids v where v.payment_id=p.id)),0) as collected
   from generate_series(first_day-interval '5 months',first_day,interval '1 month') m
 ), capacity as (select count(*) as beds,count(*) filter(where status<>'vacant') as occupied from public.bed_status where enabled)
 select jsonb_build_object('month',to_char(first_day,'YYYY-MM'),'as_of',now(),'pg_name',(select pg_name from public.settings),
   'collected',coalesce((select sum(amount) from receipts where void_reason is null),0),
   'billed',coalesce((select sum(amount) from dues),0),'pending',coalesce((select sum(pending_amount) from dues),0),
   'beds',capacity.beds,'occupied',capacity.occupied,'vacant',capacity.beds-capacity.occupied,
   'occupancy',case when capacity.beds=0 then 0 else round(100.0*capacity.occupied/capacity.beds,1) end,
   'dues',coalesce((select jsonb_agg(to_jsonb(dues) order by period_start,resident,id) from dues),'[]'::jsonb),
   'payments',coalesce((select jsonb_agg(to_jsonb(receipts) order by payment_date,receipt_number) from receipts),'[]'::jsonb),
   'trend',(select jsonb_agg(to_jsonb(trend) order by month) from trend)) into result from capacity;
 return result;
end;
$$;
create function public.notice_authors() returns table(user_id uuid,display_name text)
language plpgsql stable security definer set search_path='' as $$
begin perform private.require_staff();return query select distinct p.user_id,p.display_name from public.staff_profiles p join public.notices n on n.created_by=p.user_id;end;
$$;
revoke all on function public.monthly_report(date),public.notice_authors() from public,anon,authenticated;
grant execute on function public.monthly_report(date),public.notice_authors() to authenticated;
commit;
