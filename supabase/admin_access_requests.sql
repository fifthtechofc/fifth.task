-- Fila compartilhada de solicitações administrativas.
-- Pré-requisito: teams_roles_access_control.sql.

do $$ begin
  create type public.account_status as enum ('ACTIVE', 'DISABLED');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.admin_request_type as enum (
    'REQUEST_GLOBAL_ADMIN',
    'RESET_PASSWORD',
    'DISABLE_ACCOUNT'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.admin_request_status as enum (
    'PENDING',
    'APPROVED',
    'REJECTED'
  );
exception when duplicate_object then null;
end $$;

alter table public.profiles
  add column if not exists account_status public.account_status not null default 'ACTIVE';

-- O PostgreSQL não permite alterar as colunas OUT com CREATE OR REPLACE.
-- A função não armazena dados, portanto pode ser recriada com segurança.
drop function if exists public.list_platform_users();

create or replace function public.list_platform_users()
returns table (
  id uuid,
  email text,
  full_name text,
  avatar_url text,
  platform_role public.platform_role,
  account_status public.account_status,
  created_at timestamptz
)
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Usuario nao autenticado'; end if;

  return query
  select
    p.id,
    p.email,
    coalesce(p.full_name, p.display_name, p.name),
    p.avatar_url,
    p.platform_role,
    p.account_status,
    p.created_at
  from public.profiles p
  order by lower(coalesce(p.email, '')), p.created_at;
end;
$$;

revoke all on function public.list_platform_users() from public;
grant execute on function public.list_platform_users() to authenticated;

create table if not exists public.admin_access_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete restrict,
  target_profile_id uuid not null references public.profiles(id) on delete restrict,
  request_type public.admin_request_type not null,
  reason text,
  status public.admin_request_status not null default 'PENDING',
  resolved_by uuid references public.profiles(id) on delete restrict,
  resolution_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists admin_access_requests_status_created_idx
  on public.admin_access_requests(status, created_at desc);
create index if not exists admin_access_requests_requester_idx
  on public.admin_access_requests(requester_id, created_at desc);
create unique index if not exists admin_access_requests_one_pending_idx
  on public.admin_access_requests(requester_id, target_profile_id, request_type)
  where status = 'PENDING';

create or replace function public.create_admin_access_request(
  p_target_profile_id uuid,
  p_request_type public.admin_request_type,
  p_reason text default null
)
returns public.admin_access_requests
language plpgsql security definer set search_path = public
as $$
declare v_request public.admin_access_requests;
begin
  if auth.uid() is null then raise exception 'Usuario nao autenticado'; end if;

  -- Usuários comuns podem solicitar ações somente para a própria conta.
  if not public.is_global_admin(auth.uid()) and p_target_profile_id <> auth.uid() then
    raise exception 'Voce so pode abrir solicitacoes para sua propria conta';
  end if;

  if not exists (select 1 from public.profiles where id = p_target_profile_id) then
    raise exception 'Usuario nao encontrado';
  end if;

  insert into public.admin_access_requests(
    requester_id, target_profile_id, request_type, reason
  )
  values (
    auth.uid(), p_target_profile_id, p_request_type, nullif(trim(p_reason), '')
  )
  returning * into v_request;

  return v_request;
exception
  when unique_violation then
    raise exception 'Ja existe uma solicitacao pendente deste tipo';
end;
$$;

create or replace function public.list_admin_access_requests()
returns table (
  id uuid,
  requester_id uuid,
  requester_name text,
  requester_email text,
  target_profile_id uuid,
  target_name text,
  target_email text,
  request_type public.admin_request_type,
  reason text,
  status public.admin_request_status,
  resolved_by uuid,
  resolver_name text,
  resolution_note text,
  created_at timestamptz,
  resolved_at timestamptz
)
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Usuario nao autenticado'; end if;

  return query
  select
    r.id,
    r.requester_id,
    coalesce(requester.full_name, requester.display_name, requester.name),
    requester.email,
    r.target_profile_id,
    coalesce(target.full_name, target.display_name, target.name),
    target.email,
    r.request_type,
    r.reason,
    r.status,
    r.resolved_by,
    coalesce(resolver.full_name, resolver.display_name, resolver.name),
    r.resolution_note,
    r.created_at,
    r.resolved_at
  from public.admin_access_requests r
  join public.profiles requester on requester.id = r.requester_id
  join public.profiles target on target.id = r.target_profile_id
  left join public.profiles resolver on resolver.id = r.resolved_by
  where public.is_global_admin(auth.uid()) or r.requester_id = auth.uid()
  order by
    case when r.status = 'PENDING' then 0 else 1 end,
    r.created_at desc;
end;
$$;

revoke all on function public.create_admin_access_request(uuid, public.admin_request_type, text) from public;
revoke all on function public.list_admin_access_requests() from public;
grant execute on function public.create_admin_access_request(uuid, public.admin_request_type, text) to authenticated;
grant execute on function public.list_admin_access_requests() to authenticated;

alter table public.admin_access_requests enable row level security;

do $$
declare r record;
begin
  for r in select policyname from pg_policies
    where schemaname = 'public' and tablename = 'admin_access_requests'
  loop
    execute format(
      'drop policy if exists %I on public.admin_access_requests',
      r.policyname
    );
  end loop;
end $$;

create policy admin_requests_select_authorized
  on public.admin_access_requests for select to authenticated
  using (
    requester_id = auth.uid()
    or public.is_global_admin(auth.uid())
  );

grant select on public.admin_access_requests to authenticated;
notify pgrst, 'reload schema';
