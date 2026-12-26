begin;

-- The server encrypts first, then submits the summary it actually checked.
-- Lock settings before the resident: disabling storage and changing a summary
-- cannot commit between this verification and the ciphertext write.
create function public.save_resident_identity(
  p_resident_id uuid, p_expected_type text, p_expected_last_four text,
  p_ciphertext text
) returns void
language plpgsql security definer set search_path = '' as $$
declare resident public.residents; enabled boolean;
begin
  perform private.require_admin();
  select store_full_id_numbers into enabled from public.settings where id for update;
  if not coalesce(enabled,false) then
    raise exception 'Full ID storage is disabled' using errcode='23514';
  end if;
  select * into resident from public.residents where id=p_resident_id for update;
  if not found then raise exception 'Resident not found' using errcode='22023'; end if;
  if (resident.id_type,resident.id_last_four) is distinct from
     (p_expected_type,p_expected_last_four) then
    raise exception 'ID summary changed; refresh the resident and try again' using errcode='23514';
  end if;
  insert into public.resident_identity_secrets(resident_id,ciphertext,key_version)
    values(p_resident_id,p_ciphertext,1)
    on conflict(resident_id) do update set ciphertext=excluded.ciphertext,key_version=1;
end;
$$;
revoke insert,update on public.resident_identity_secrets from authenticated;
revoke all on function public.save_resident_identity(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.save_resident_identity(uuid,text,text,text) to authenticated;

commit;
