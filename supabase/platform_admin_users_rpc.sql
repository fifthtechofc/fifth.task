-- Administração global de usuários.
-- Pré-requisito: executar teams_roles_access_control.sql ao menos uma vez.
-- Este arquivo pode ser executado isoladamente para instalar/atualizar a área
-- Administração -> Usuários e permissões.

do $$ begin
  create type public.account_status as enum ('ACTIVE', 'DISABLED');
exception when duplicate_object then null;
end $$;

alter table public.profiles
  add column if not exists account_status public.account_status not null default 'ACTIVE';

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
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Usuario nao autenticado';
  end if;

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

create or replace function public.set_platform_user_role(
  p_profile_id uuid,
  p_role public.platform_role
)
returns table (
  id uuid,
  email text,
  platform_role public.platform_role
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current public.platform_role;
begin
  if auth.uid() is null or not public.is_global_admin(auth.uid()) then
    raise exception 'Somente administradores globais podem alterar o papel global';
  end if;

  select p.platform_role
  into v_current
  from public.profiles p
  where p.id = p_profile_id
  for update;

  if v_current is null then
    raise exception 'Usuario nao encontrado';
  end if;

  if v_current = 'GLOBAL_ADMIN' and p_role = 'USER' and (
    select count(*)
    from public.profiles p
    where p.platform_role = 'GLOBAL_ADMIN'
  ) <= 1 then
    raise exception 'Nao e possivel remover o ultimo administrador global';
  end if;

  update public.profiles p
  set platform_role = p_role, updated_at = now()
  where p.id = p_profile_id;

  return query
  select p.id, p.email, p.platform_role
  from public.profiles p
  where p.id = p_profile_id;
end;
$$;

revoke all on function public.list_platform_users() from public;
revoke all on function public.set_platform_user_role(uuid, public.platform_role) from public;
grant execute on function public.list_platform_users() to authenticated;
grant execute on function public.set_platform_user_role(uuid, public.platform_role) to authenticated;

-- Solicita ao PostgREST/Supabase a recarga imediata das funções expostas.
notify pgrst, 'reload schema';
