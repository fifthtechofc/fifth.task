-- Fifth Task: equipes, roles e isolamento de acesso (MVP)
-- Execute este arquivo inteiro no Supabase SQL Editor.
-- A migration e idempotente e preserva boards existentes como GENERAL.

create extension if not exists pgcrypto;

do $$ begin
  create type public.platform_role as enum ('GLOBAL_ADMIN', 'USER');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.team_member_role as enum ('ADMIN', 'COLLABORATOR');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.team_status as enum ('ACTIVE', 'ARCHIVED');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.board_visibility_type as enum ('TEAM', 'GENERAL');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.account_status as enum ('ACTIVE', 'DISABLED');
exception when duplicate_object then null;
end $$;

alter table public.profiles
  add column if not exists platform_role public.platform_role not null default 'USER',
  add column if not exists account_status public.account_status not null default 'ACTIVE';

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  status public.team_status not null default 'ACTIVE',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

alter table public.teams add column if not exists description text;
alter table public.teams add column if not exists status public.team_status not null default 'ACTIVE';
alter table public.teams add column if not exists updated_at timestamptz not null default now();
alter table public.teams add column if not exists archived_at timestamptz;

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete restrict,
  role public.team_member_role not null default 'COLLABORATOR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.team_members add column if not exists id uuid default gen_random_uuid();
alter table public.team_members add column if not exists created_at timestamptz not null default now();
alter table public.team_members add column if not exists updated_at timestamptz not null default now();

-- Converte roles legados ("Lider", "Líder", "Membro") antes de tipar a coluna.
alter table public.team_members alter column role drop default;
alter table public.team_members
  alter column role type public.team_member_role
  using (
    case
      when upper(translate(coalesce(role::text, ''), 'íÍ', 'iI')) in ('ADMIN', 'LIDER', 'LEADER')
        then 'ADMIN'::public.team_member_role
      else 'COLLABORATOR'::public.team_member_role
    end
  );
alter table public.team_members alter column role set default 'COLLABORATOR';
alter table public.team_members alter column role set not null;

create unique index if not exists team_members_team_profile_uidx
  on public.team_members(team_id, profile_id);
create index if not exists team_members_profile_idx
  on public.team_members(profile_id, team_id);
create index if not exists team_members_team_role_idx
  on public.team_members(team_id, role);
create index if not exists teams_status_idx on public.teams(status);

alter table public.boards
  add column if not exists visibility_type public.board_visibility_type not null default 'GENERAL',
  add column if not exists team_id uuid references public.teams(id) on delete restrict,
  add column if not exists archived_at timestamptz;

-- Compatibilidade: tudo que existia antes desta migration continua visivel
-- para usuarios autenticados como board geral interno.
update public.boards
set visibility_type = 'GENERAL', team_id = null
where visibility_type is null;

alter table public.boards drop constraint if exists boards_visibility_team_check;
alter table public.boards add constraint boards_visibility_team_check check (
  (visibility_type = 'GENERAL' and team_id is null)
  or (visibility_type = 'TEAM' and team_id is not null)
);
create index if not exists boards_team_idx on public.boards(team_id)
  where team_id is not null;
create index if not exists boards_visibility_idx
  on public.boards(visibility_type, archived_at);

create or replace function public.is_global_admin(p_user_id uuid default auth.uid())
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user_id and p.platform_role = 'GLOBAL_ADMIN'
  );
$$;

create or replace function public.is_team_member(p_user_id uuid, p_team_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.team_members tm
    join public.teams t on t.id = tm.team_id
    where tm.profile_id = p_user_id
      and tm.team_id = p_team_id
      and t.status = 'ACTIVE'
  );
$$;

create or replace function public.is_team_admin(p_user_id uuid, p_team_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_global_admin(p_user_id) or exists (
    select 1 from public.team_members tm
    join public.teams t on t.id = tm.team_id
    where tm.profile_id = p_user_id
      and tm.team_id = p_team_id
      and tm.role = 'ADMIN'
      and t.status = 'ACTIVE'
  );
$$;

create or replace function public.can_view_team(p_user_id uuid, p_team_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_global_admin(p_user_id)
    or public.is_team_member(p_user_id, p_team_id);
$$;

create or replace function public.can_manage_team(p_user_id uuid, p_team_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_global_admin(p_user_id)
    or public.is_team_admin(p_user_id, p_team_id);
$$;

create or replace function public.can_view_board(p_user_id uuid, p_board_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.boards b
    where b.id = p_board_id
      and b.archived_at is null
      and (
        public.is_global_admin(p_user_id)
        or b.visibility_type = 'GENERAL'
        or (
          b.visibility_type = 'TEAM'
          and public.is_team_member(p_user_id, b.team_id)
        )
      )
  );
$$;

create or replace function public.can_manage_board(p_user_id uuid, p_board_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.boards b
    where b.id = p_board_id
      and b.archived_at is null
      and (
        public.is_global_admin(p_user_id)
        or (
          b.visibility_type = 'TEAM'
          and public.is_team_admin(p_user_id, b.team_id)
        )
      )
  );
$$;

create or replace function public.can_create_task(p_user_id uuid, p_board_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_view_board(p_user_id, p_board_id);
$$;

create or replace function public.can_edit_task(p_user_id uuid, p_card_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.board_cards c
    where c.id = p_card_id
      and public.can_view_board(p_user_id, c.board_id)
      and (
        public.can_manage_board(p_user_id, c.board_id)
        or c.created_by = p_user_id
        or c.assigned_to = p_user_id
        or exists (
          select 1 from public.card_assignees ca
          where ca.card_id = c.id and ca.profile_id = p_user_id
        )
      )
  );
$$;

create or replace function public.can_delete_task(p_user_id uuid, p_card_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.board_cards c
    where c.id = p_card_id
      and public.can_manage_board(p_user_id, c.board_id)
  );
$$;

-- RPCs administrativas: validam o usuario do JWT e nao confiam em role/team do cliente.
create or replace function public.create_team(
  p_name text,
  p_description text default null,
  p_first_admin_id uuid default null
)
returns public.teams
language plpgsql security definer set search_path = public
as $$
declare
  v_team public.teams;
  v_admin uuid := coalesce(p_first_admin_id, auth.uid());
begin
  if auth.uid() is null then raise exception 'Usuario nao autenticado'; end if;
  if not public.is_global_admin(auth.uid()) then
    raise exception 'Somente administradores globais podem criar equipes';
  end if;
  if nullif(trim(p_name), '') is null then raise exception 'Nome da equipe e obrigatorio'; end if;
  if not exists (select 1 from public.profiles where id = v_admin) then
    raise exception 'Administrador inicial invalido';
  end if;

  insert into public.teams(name, description, created_by)
  values (trim(p_name), nullif(trim(p_description), ''), auth.uid())
  returning * into v_team;

  insert into public.team_members(team_id, profile_id, role)
  values (v_team.id, v_admin, 'ADMIN');
  return v_team;
end;
$$;

create or replace function public.update_team(
  p_team_id uuid,
  p_name text,
  p_description text default null
)
returns public.teams
language plpgsql security definer set search_path = public
as $$
declare v_team public.teams;
begin
  if not public.can_manage_team(auth.uid(), p_team_id) then
    raise exception 'Voce nao possui permissao para editar esta equipe';
  end if;
  if nullif(trim(p_name), '') is null then raise exception 'Nome da equipe e obrigatorio'; end if;
  update public.teams
  set name = trim(p_name), description = nullif(trim(p_description), ''), updated_at = now()
  where id = p_team_id returning * into v_team;
  return v_team;
end;
$$;

create or replace function public.add_team_member(
  p_team_id uuid,
  p_profile_id uuid,
  p_role public.team_member_role default 'COLLABORATOR'
)
returns public.team_members
language plpgsql security definer set search_path = public
as $$
declare v_member public.team_members;
begin
  if not public.can_manage_team(auth.uid(), p_team_id) then
    raise exception 'Voce nao possui permissao para administrar membros';
  end if;
  insert into public.team_members(team_id, profile_id, role)
  values (p_team_id, p_profile_id, p_role)
  on conflict (team_id, profile_id) do update
    set role = excluded.role, updated_at = now()
  returning * into v_member;
  return v_member;
end;
$$;

create or replace function public.remove_team_member(p_team_id uuid, p_profile_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_role public.team_member_role;
begin
  if not public.can_manage_team(auth.uid(), p_team_id) then
    raise exception 'Voce nao possui permissao para administrar membros';
  end if;
  select role into v_role from public.team_members
  where team_id = p_team_id and profile_id = p_profile_id for update;
  if v_role = 'ADMIN' and (
    select count(*) from public.team_members
    where team_id = p_team_id and role = 'ADMIN'
  ) <= 1 then
    raise exception 'Voce nao pode remover o ultimo administrador da equipe';
  end if;
  delete from public.team_members
  where team_id = p_team_id and profile_id = p_profile_id;
end;
$$;

create or replace function public.set_team_member_role(
  p_team_id uuid,
  p_profile_id uuid,
  p_role public.team_member_role
)
returns public.team_members
language plpgsql security definer set search_path = public
as $$
declare v_current public.team_member_role; v_member public.team_members;
begin
  if not public.can_manage_team(auth.uid(), p_team_id) then
    raise exception 'Voce nao possui permissao para alterar roles';
  end if;
  select role into v_current from public.team_members
  where team_id = p_team_id and profile_id = p_profile_id for update;
  if v_current is null then raise exception 'Membro nao encontrado'; end if;
  if v_current = 'ADMIN' and p_role = 'COLLABORATOR' and (
    select count(*) from public.team_members
    where team_id = p_team_id and role = 'ADMIN'
  ) <= 1 then
    raise exception 'Voce nao pode rebaixar o ultimo administrador da equipe';
  end if;
  update public.team_members set role = p_role, updated_at = now()
  where team_id = p_team_id and profile_id = p_profile_id
  returning * into v_member;
  return v_member;
end;
$$;

create or replace function public.archive_team(p_team_id uuid)
returns public.teams
language plpgsql security definer set search_path = public
as $$
declare v_team public.teams;
begin
  if not public.can_manage_team(auth.uid(), p_team_id) then
    raise exception 'Voce nao possui permissao para arquivar esta equipe';
  end if;
  update public.teams
  set status = 'ARCHIVED', archived_at = now(), updated_at = now()
  where id = p_team_id returning * into v_team;
  return v_team;
end;
$$;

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
language plpgsql security definer set search_path = public
as $$
declare v_current public.platform_role;
begin
  if auth.uid() is null or not public.is_global_admin(auth.uid()) then
    raise exception 'Somente administradores globais podem alterar o papel global';
  end if;

  select p.platform_role into v_current
  from public.profiles p
  where p.id = p_profile_id
  for update;

  if v_current is null then raise exception 'Usuario nao encontrado'; end if;

  if v_current = 'GLOBAL_ADMIN' and p_role = 'USER' and (
    select count(*) from public.profiles p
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

revoke all on function public.create_team(text, text, uuid) from public;
revoke all on function public.update_team(uuid, text, text) from public;
revoke all on function public.add_team_member(uuid, uuid, public.team_member_role) from public;
revoke all on function public.remove_team_member(uuid, uuid) from public;
revoke all on function public.set_team_member_role(uuid, uuid, public.team_member_role) from public;
revoke all on function public.archive_team(uuid) from public;
revoke all on function public.list_platform_users() from public;
revoke all on function public.set_platform_user_role(uuid, public.platform_role) from public;
grant execute on function public.create_team(text, text, uuid) to authenticated;
grant execute on function public.update_team(uuid, text, text) to authenticated;
grant execute on function public.add_team_member(uuid, uuid, public.team_member_role) to authenticated;
grant execute on function public.remove_team_member(uuid, uuid) to authenticated;
grant execute on function public.set_team_member_role(uuid, uuid, public.team_member_role) to authenticated;
grant execute on function public.archive_team(uuid) to authenticated;
grant execute on function public.list_platform_users() to authenticated;
grant execute on function public.set_platform_user_role(uuid, public.platform_role) to authenticated;

notify pgrst, 'reload schema';

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.boards enable row level security;
alter table public.board_columns enable row level security;
alter table public.board_cards enable row level security;
alter table public.card_tasks enable row level security;
alter table public.card_assignees enable row level security;
alter table public.card_comments enable row level security;
alter table public.board_members enable row level security;

-- Remove policies antigas dessas tabelas para nao deixar um bypass permissivo.
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in (
        'teams','team_members','boards','board_columns','board_cards','card_tasks',
        'card_assignees','card_comments','board_members'
      )
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

create policy teams_select_authorized on public.teams for select to authenticated
  using (public.can_view_team(auth.uid(), id));
create policy team_members_select_authorized on public.team_members for select to authenticated
  using (public.can_view_team(auth.uid(), team_id));

create policy boards_select_authorized on public.boards for select to authenticated
  using (
    archived_at is null and (
      public.is_global_admin(auth.uid())
      or visibility_type = 'GENERAL'
      or public.is_team_member(auth.uid(), team_id)
    )
  );
create policy boards_insert_authorized on public.boards for insert to authenticated
  with check (
    created_by = auth.uid() and (
      (visibility_type = 'GENERAL' and public.is_global_admin(auth.uid()))
      or (visibility_type = 'TEAM' and public.is_team_admin(auth.uid(), team_id))
    )
  );
create policy boards_update_authorized on public.boards for update to authenticated
  using (public.can_manage_board(auth.uid(), id))
  with check (
    (visibility_type = 'GENERAL' and team_id is null and public.is_global_admin(auth.uid()))
    or (visibility_type = 'TEAM' and public.is_team_admin(auth.uid(), team_id))
  );
create policy boards_delete_authorized on public.boards for delete to authenticated
  using (public.can_manage_board(auth.uid(), id));

create policy board_columns_select_authorized on public.board_columns for select to authenticated
  using (public.can_view_board(auth.uid(), board_id));
create policy board_columns_insert_authorized on public.board_columns for insert to authenticated
  with check (public.can_manage_board(auth.uid(), board_id));
create policy board_columns_update_authorized on public.board_columns for update to authenticated
  using (public.can_manage_board(auth.uid(), board_id))
  with check (public.can_manage_board(auth.uid(), board_id));
create policy board_columns_delete_authorized on public.board_columns for delete to authenticated
  using (public.can_manage_board(auth.uid(), board_id));

create policy board_cards_select_authorized on public.board_cards for select to authenticated
  using (public.can_view_board(auth.uid(), board_id));
create policy board_cards_insert_authorized on public.board_cards for insert to authenticated
  with check (created_by = auth.uid() and public.can_create_task(auth.uid(), board_id));
create policy board_cards_update_authorized on public.board_cards for update to authenticated
  using (
    public.can_manage_board(auth.uid(), board_id)
    or created_by = auth.uid()
    or assigned_to = auth.uid()
    or exists (
      select 1 from public.card_assignees ca
      where ca.card_id = board_cards.id and ca.profile_id = auth.uid()
    )
  )
  with check (public.can_view_board(auth.uid(), board_id));
create policy board_cards_delete_authorized on public.board_cards for delete to authenticated
  using (public.can_delete_task(auth.uid(), id));

create policy card_tasks_select_authorized on public.card_tasks for select to authenticated
  using (exists (
    select 1 from public.board_cards c
    where c.id = card_tasks.card_id and public.can_view_board(auth.uid(), c.board_id)
  ));
create policy card_tasks_insert_authorized on public.card_tasks for insert to authenticated
  with check (public.can_edit_task(auth.uid(), card_id));
create policy card_tasks_update_authorized on public.card_tasks for update to authenticated
  using (public.can_edit_task(auth.uid(), card_id))
  with check (public.can_edit_task(auth.uid(), card_id));
create policy card_tasks_delete_authorized on public.card_tasks for delete to authenticated
  using (public.can_edit_task(auth.uid(), card_id));

create policy card_assignees_select_authorized on public.card_assignees for select to authenticated
  using (exists (
    select 1 from public.board_cards c
    where c.id = card_assignees.card_id
      and public.can_view_board(auth.uid(), c.board_id)
  ));
create policy card_assignees_insert_authorized on public.card_assignees for insert to authenticated
  with check (public.can_edit_task(auth.uid(), card_id));
create policy card_assignees_delete_authorized on public.card_assignees for delete to authenticated
  using (public.can_edit_task(auth.uid(), card_id));

create policy card_comments_select_authorized on public.card_comments for select to authenticated
  using (exists (
    select 1 from public.board_cards c
    where c.id = card_comments.card_id
      and public.can_view_board(auth.uid(), c.board_id)
  ));
create policy card_comments_insert_authorized on public.card_comments for insert to authenticated
  with check (
    author_id = auth.uid() and exists (
      select 1 from public.board_cards c
      where c.id = card_comments.card_id
        and public.can_view_board(auth.uid(), c.board_id)
    )
  );
create policy card_comments_delete_authorized on public.card_comments for delete to authenticated
  using (author_id = auth.uid());

create policy board_members_select_authorized on public.board_members for select to authenticated
  using (public.can_view_board(auth.uid(), board_id));
create policy board_members_insert_authorized on public.board_members for insert to authenticated
  with check (public.can_manage_board(auth.uid(), board_id));
create policy board_members_delete_authorized on public.board_members for delete to authenticated
  using (public.can_manage_board(auth.uid(), board_id));

grant select on public.teams, public.team_members to authenticated;
grant select, insert, update, delete on public.boards, public.board_columns,
  public.board_cards, public.card_tasks to authenticated;
grant select, insert, delete on public.card_assignees, public.card_comments,
  public.board_members to authenticated;

-- Primeiro administrador global: configure INITIAL_GLOBAL_ADMIN_EMAIL no ambiente
-- e execute manualmente, uma unica vez, substituindo o valor:
-- update public.profiles
-- set platform_role = 'GLOBAL_ADMIN'
-- where lower(email) = lower('admin@suaempresa.com');
