-- INVORA's first hosted data model: one versioned state document per business.
-- Every workspace row is isolated with PostgreSQL Row Level Security.
create extension if not exists pgcrypto;

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text not null unique default ('ws-' || substr(gen_random_uuid()::text, 1, 12)),
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_memberships (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index if not exists workspace_memberships_user_idx
  on public.workspace_memberships(user_id, workspace_id);

create table if not exists public.workspace_store (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  version bigint not null default 0,
  state jsonb not null default '{"products":[],"orders":[],"purchaseOrders":[],"movements":[],"suppliers":[],"migrationComplete":false}'::jsonb
    check (jsonb_typeof(state) = 'object'),
  updated_at timestamptz not null default now()
);

-- Gemini keys are stored as ciphertext and are accessible only to trusted server code.
-- Do not grant browser roles access to this table.
create table if not exists public.workspace_secrets (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  gemini_key_ciphertext text not null,
  updated_at timestamptz not null default now()
);

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_memberships m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
  );
$$;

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

create or replace function public.replace_workspace_state(
  p_workspace_id uuid,
  p_state jsonb,
  p_expected_version bigint
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if jsonb_typeof(p_state) <> 'object' then
    raise exception 'Workspace state must be a JSON object' using errcode = '22023';
  end if;
  if octet_length(p_state::text) > 50000000 then
    raise exception 'Workspace state is too large' using errcode = '22023';
  end if;

  update public.workspace_store
     set state = p_state, version = version + 1, updated_at = now()
   where workspace_id = p_workspace_id
     and version = p_expected_version;
  return found;
end;
$$;

alter table public.workspaces enable row level security;
alter table public.workspace_memberships enable row level security;
alter table public.workspace_store enable row level security;
alter table public.workspace_secrets enable row level security;

create policy "members can read their workspaces"
  on public.workspaces for select to authenticated
  using (public.is_workspace_member(id));

create policy "members can read their memberships"
  on public.workspace_memberships for select to authenticated
  using (user_id = (select auth.uid()));

create policy "members can read workspace data"
  on public.workspace_store for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "members can update workspace data"
  on public.workspace_store for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

grant select on public.workspaces, public.workspace_memberships, public.workspace_store to authenticated;
grant update on public.workspace_store to authenticated;

revoke all privileges on function public.create_workspace(text) from public, anon;
revoke all privileges on function public.is_workspace_member(uuid) from public, anon;
revoke all privileges on function public.replace_workspace_state(uuid, jsonb, bigint) from public, anon;
grant execute on function public.create_workspace(text) to authenticated, service_role;
grant execute on function public.is_workspace_member(uuid) to authenticated, service_role;
grant execute on function public.replace_workspace_state(uuid, jsonb, bigint) to authenticated, service_role;
