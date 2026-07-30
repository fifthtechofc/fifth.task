-- Verificações pós-migration. Este arquivo é somente leitura.

-- Nenhuma equipe ativa pode ficar sem administrador.
select t.id, t.name
from public.teams t
where t.status = 'ACTIVE'
  and not exists (
    select 1 from public.team_members tm
    where tm.team_id = t.id and tm.role = 'ADMIN'
  );

-- O resultado deve ser vazio: vínculo duplicado.
select team_id, profile_id, count(*)
from public.team_members
group by team_id, profile_id
having count(*) > 1;

-- O resultado deve ser vazio: board com contexto inconsistente.
select id, title, visibility_type, team_id
from public.boards
where (visibility_type = 'GENERAL' and team_id is not null)
   or (visibility_type = 'TEAM' and team_id is null);

-- Contagem para validar preservação dos dados antigos.
select
  count(*) as total_boards,
  count(*) filter (where visibility_type = 'GENERAL') as general_boards,
  count(*) filter (where visibility_type = 'TEAM') as team_boards
from public.boards;
