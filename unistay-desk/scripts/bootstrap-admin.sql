-- Run once in the Supabase SQL Editor AFTER creating an email/password user
-- in Authentication > Users > Add user. Replace only the email/name below.
-- Do not put passwords or keys in this script. It is deliberately not a migration.
begin;
do $$
declare
  target_email text := 'REPLACE_WITH_OWNER_EMAIL';
  owner_name text := 'PG Owner';
  target_user uuid;
begin
  lock table public.staff_profiles in exclusive mode;
  if exists (select 1 from public.staff_profiles where role='admin') then
    raise exception 'An admin already exists; bootstrap is one-time only';
  end if;
  select id into target_user from auth.users where lower(email)=lower(target_email);
  if target_user is null then raise exception 'Create the owner Auth user first'; end if;
  insert into public.staff_profiles(user_id,display_name,role) values(target_user,owner_name,'admin');
end;
$$;
commit;
