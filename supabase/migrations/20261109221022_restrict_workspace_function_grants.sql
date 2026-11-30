create or replace function public.create_workspace(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
  v_name text := left(btrim(coalesce(p_name, '')), 120);
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = v_user_id and u.email_confirmed_at is not null
  ) then
    raise exception 'Confirmed email required' using errcode = '28000';
  end if;
  if exists (select 1 from public.workspace_memberships where user_id = v_user_id) then
    raise exception 'A workspace already exists for this account' using errcode = '23505';
  end if;
  if v_name = '' then v_name := 'My workspace'; end if;

  insert into public.workspaces(name) values (v_name) returning id into v_workspace_id;
  insert into public.workspace_memberships(workspace_id, user_id, role)
    values (v_workspace_id, v_user_id, 'owner');
  insert into public.workspace_store(workspace_id) values (v_workspace_id);
  return v_workspace_id;
end;
$$;

revoke all privileges on function public.create_workspace(text) from public, anon;
revoke all privileges on function public.is_workspace_member(uuid) from public, anon;
revoke all privileges on function public.replace_workspace_state(uuid, jsonb, bigint) from public, anon;

grant execute on function public.create_workspace(text) to authenticated, service_role;
grant execute on function public.is_workspace_member(uuid) to authenticated, service_role;
grant execute on function public.replace_workspace_state(uuid, jsonb, bigint) to authenticated, service_role;
