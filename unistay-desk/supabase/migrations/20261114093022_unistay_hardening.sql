begin;
-- Restrict direct edits to business fields; attribution and identifiers cannot
-- be rewritten by a staff client. RPCs handle lifecycle and financial writes.
revoke update on public.residents,public.checklists,public.checklist_items,public.notices from authenticated;
grant update(name,phone,guardian_name,guardian_phone,college_or_workplace,id_type,id_last_four) on public.residents to authenticated;
grant update(notes,completed_at,completed_by) on public.checklists to authenticated;
grant update(item,condition,notes) on public.checklist_items to authenticated;
grant update(title,body,pinned,is_public) on public.notices to authenticated;

create function private.guard_completion() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.completed_by is not null and new.completed_by is distinct from auth.uid() then
    raise exception 'Completion must be attributed to current staff' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger checklist_completion_guard before insert or update on public.checklists
for each row execute function private.guard_completion();
revoke all on function private.guard_completion() from public,anon,authenticated;

-- Explicit server grants for the future authenticated image-processing route.
-- Neither anon nor authenticated can bypass this route through the Storage API.
grant select,insert,delete on public.checklist_photos to service_role;
grant select on public.checklists,public.staff_profiles,public.settings to service_role;

-- Index foreign-key lookups not already covered by a leading index column.
do $$
declare fk record;
begin
  for fk in
    select c.conrelid,n.nspname,t.relname,a.attname,a.attnum
    from pg_constraint c join pg_class t on t.oid=c.conrelid
      join pg_namespace n on n.oid=t.relnamespace
      join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
    where c.contype='f' and n.nspname='public' and cardinality(c.conkey)=1
      and not exists (select 1 from pg_index i where i.indrelid=c.conrelid and i.indkey[0]=a.attnum)
  loop
    execute format('create index %I on %I.%I(%I)',fk.relname || '_' || fk.attname || '_idx',fk.nspname,fk.relname,fk.attname);
  end loop;
end;
$$;
commit;
