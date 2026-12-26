begin;

-- Intentional owner/warden functional parity (24 December 2026).
-- Roles 'admin' (Owner) and 'warden' (Warden) stay distinct for UI labeling
-- and audit context, while both roles receive identical operational and
-- management permissions when enabled and MFA-verified (if enrolled or enforced).
--
-- Trade-off: a compromised or departing warden can void payments, read reports
-- and encrypted full IDs (when enabled with the server key), publish public
-- notices, edit rates/settings, and disable other staff accounts (never self
-- or the last enabled account). Review SECURITY.md before onboarding staff.

create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.staff_profiles p
    cross join public.settings s
    where p.user_id = (select auth.uid())
      and p.enabled
      and (
        (
          not s.enforce_admin_mfa
          and not exists (
            select 1
            from auth.mfa_factors f
            where f.user_id = p.user_id
              and f.status = 'verified'
              and f.factor_type = 'totp'
          )
        )
        or (select auth.jwt()->>'aal') = 'aal2'
      )
  );
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_staff();
$$;

create or replace function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then
    raise exception 'Active staff session required' using errcode = '42501';
  end if;
end;
$$;

-- Only the caller's authorization context is returned, including before MFA.
-- Both Owner and Warden now require AAL2 whenever global MFA enforcement is on
-- or the caller has a verified TOTP factor enrolled.
create or replace function public.staff_access_context()
returns table(user_id uuid, display_name text, role text, enabled boolean, requires_mfa boolean, aal text)
language sql stable security definer set search_path = '' as $$
  select
    p.user_id,
    p.display_name,
    p.role,
    p.enabled,
    (
      s.enforce_admin_mfa
      or exists (
        select 1
        from auth.mfa_factors f
        where f.user_id = p.user_id
          and f.status = 'verified'
          and f.factor_type = 'totp'
      )
    ),
    coalesce(auth.jwt()->>'aal', 'aal1')
  from public.staff_profiles p
  cross join public.settings s
  where p.user_id = auth.uid();
$$;

create or replace function private.guard_settings() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.enforce_admin_mfa and not old.enforce_admin_mfa and coalesce(auth.jwt()->>'aal', '') <> 'aal2' then
    raise exception 'Verify TOTP before enforcing staff MFA' using errcode = '42501';
  end if;
  if not new.store_full_id_numbers and exists (select 1 from public.resident_identity_secrets) then
    raise exception 'Purge optional full-ID ciphertext before disabling storage' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Keep the existing RPC name/signature for client compatibility while allowing
-- enabled staff (with MFA satisfied) to enable/disable other staff accounts.
-- Safety guards prevent self-disable and disabling the last enabled staff row.
create or replace function public.set_warden_enabled(p_user_id uuid, p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target_enabled boolean;
begin
  perform private.require_staff();
  if p_user_id is null or p_enabled is null then
    raise exception 'Invalid staff account request' using errcode = '22023';
  end if;

  -- Lock staff rows in deterministic order so concurrent disables cannot
  -- leave zero enabled accounts.
  perform 1 from public.staff_profiles order by user_id for update;

  select enabled into target_enabled
  from public.staff_profiles
  where user_id = p_user_id;

  if not found then
    raise exception 'Staff account not found' using errcode = '22023';
  end if;

  if not p_enabled then
    if p_user_id = (select auth.uid()) then
      raise exception 'You cannot disable your own staff account' using errcode = '23514';
    end if;
    if target_enabled and not exists (
      select 1
      from public.staff_profiles
      where enabled and user_id <> p_user_id
    ) then
      raise exception 'At least one staff account must remain enabled' using errcode = '23514';
    end if;
  end if;

  update public.staff_profiles
  set enabled = p_enabled
  where user_id = p_user_id;
end;
$$;

revoke all on function
  private.is_staff(),
  private.is_admin(),
  private.require_admin(),
  private.guard_settings(),
  public.staff_access_context(),
  public.set_warden_enabled(uuid, boolean)
from public, anon, authenticated;

grant execute on function private.is_staff(), private.is_admin() to authenticated;
grant execute on function public.staff_access_context(), public.set_warden_enabled(uuid, boolean) to authenticated;

commit;
