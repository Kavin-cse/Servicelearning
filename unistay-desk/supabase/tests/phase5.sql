begin;
create function pg_temp.check_true(ok boolean,label text) returns text language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %',label;end if;return 'PASS: '||label;end;$$;
create function pg_temp.expect_error(statement text,expected text,label text) returns text language plpgsql as $$
declare actual text;
begin begin execute statement;exception when others then get stacked diagnostics actual=returned_sqlstate;
 if actual=expected then return 'PASS: '||label;end if;raise exception 'FAIL: %, expected %, got %',label,expected,actual;end;
 raise exception 'FAIL: %, operation unexpectedly succeeded',label;end;$$;
grant execute on function pg_temp.check_true(boolean,text),pg_temp.expect_error(text,text,text) to anon,service_role;
set local role service_role;
select pg_temp.check_true((select count(slug)=7 from public.amenities),'server can load the seven amenities') as check_result;
set local role anon;
select pg_temp.expect_error('select name from public.amenities','42501','anonymous cannot read amenities table') as check_result;
select pg_temp.expect_error('select name from public.residents','42501','public page does not unlock resident data') as check_result;
select pg_temp.check_true((select bool_and(vacant_beds=0) from public.public_vacancies()),'unconfigured rooms do not invent vacant beds') as check_result;
select pg_temp.check_true((select array_agg(k order by k)=array['monthly_rent','sharing_type','vacant_beds'] from jsonb_object_keys((select to_jsonb(v) from public.public_vacancies() v limit 1)) k),'vacancy shape contains only safe aggregates and rates') as check_result;
select pg_temp.check_true((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid='public.public_vacancies()'::regprocedure),'public vacancy definer has fixed empty search path') as check_result;
rollback;
