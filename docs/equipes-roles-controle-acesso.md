# Equipes, roles e controle de acesso

## Visão geral

O Fifth Task separa o papel global do usuário de seu papel em cada equipe:

- `profiles.platform_role`: `GLOBAL_ADMIN` ou `USER`.
- `team_members.role`: `ADMIN` ou `COLLABORATOR`.

Um mesmo usuário pode ser administrador de uma equipe e colaborador de outra.
O administrador global não depende de associação para administrar recursos.

## Estrutura do banco

- `teams`: nome, descrição, status, autoria e datas de arquivamento.
- `team_members`: relação única entre equipe e perfil, com role por vínculo.
- `boards.visibility_type`: `GENERAL` ou `TEAM`.
- `boards.team_id`: obrigatório para board de equipe e nulo para board geral.
- As tarefas herdam o acesso por `board_cards.board_id`; não há `team_id`
  duplicado na tarefa.

A constraint `UNIQUE(team_id, profile_id)` impede associação duplicada. Os RPCs
`remove_team_member` e `set_team_member_role` impedem remover ou rebaixar o
último administrador.

## Matriz do MVP

| Ação | Global admin | Admin da equipe | Colaborador |
| --- | --- | --- | --- |
| Criar equipe | Sim | Não | Não |
| Editar/arquivar equipe | Sim | Na própria equipe | Não |
| Gerenciar membros e roles | Sim | Na própria equipe | Não |
| Criar board geral | Sim | Não | Não |
| Criar/administrar board de equipe | Sim | Na própria equipe | Não |
| Ver board de equipe | Sim | Sim | Sim |
| Criar e mover tarefa | Sim | Sim | Sim |
| Editar tarefa | Sim | Sim | Se criador ou responsável |
| Excluir tarefa | Sim | Sim | Não |
| Comentar | Sim | Sim | Sim |

`GENERAL` significa visível a usuários autenticados, nunca público na internet.

## Camada de autorização

O arquivo `lib/access-control.ts` expõe a API TypeScript central. As decisões
finais estão no PostgreSQL, por meio das funções:

- `is_global_admin`
- `is_team_member`
- `is_team_admin`
- `can_view_team`
- `can_manage_team`
- `can_view_board`
- `can_manage_board`
- `can_create_task`
- `can_edit_task`
- `can_delete_task`

As consultas do cliente recebem apenas linhas permitidas pelas policies RLS.
As operações administrativas de equipe usam RPCs `SECURITY DEFINER`, validam
`auth.uid()` e não confiam em role ou team enviados pelo estado do navegador.

## Fluxo de membros

1. Um admin abre `/teams?teamId=<id>`.
2. Escolhe um perfil já cadastrado e o adiciona como colaborador.
3. Pode promover ou rebaixar entre `ADMIN` e `COLLABORATOR`.
4. Remoções e rebaixamentos de administradores pedem confirmação.
5. O banco bloqueia a perda do último admin.
6. Ao remover o vínculo, a próxima consulta deixa de passar no RLS
   imediatamente. Tarefas, comentários e autoria permanecem.

## Migração

Execute `supabase/teams_roles_access_control.sql` no SQL Editor do Supabase.
Ela é idempotente e:

1. cria os enums e campos necessários;
2. reaproveita `teams` e `team_members` existentes;
3. converte `Líder/Lider/Leader/Admin` para `ADMIN` e os demais para
   `COLLABORATOR`;
4. preserva todos os boards antigos como `GENERAL`;
5. adiciona constraints e índices;
6. substitui policies permissivas das entidades Kanban por policies isoladas.

Faça backup do banco antes de aplicar em produção. Em caso de rollback da
aplicação, os campos novos são aditivos; não remova as tabelas ou colunas, pois
isso apagaria vínculos já criados.

## Primeiro administrador global

Adicione ao `.env.local`:

```env
INITIAL_GLOBAL_ADMIN_EMAIL=admin@suaempresa.com
```

As variáveis `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` também
precisam estar configuradas. Depois da migration e do cadastro do usuário:

```bash
npm run admin:set-initial
```

A service role e o e-mail inicial ficam somente no servidor/ambiente local e
nunca são enviados ao frontend.

Depois do primeiro administrador ser definido, a seção `Administração` aparece
no sidebar. Em `Administração → Usuários e permissões`, administradores globais
podem consultar os e-mails cadastrados e promover ou rebaixar outros
administradores globais. O banco impede remover o último administrador.

### Controle de contas e solicitações

Execute `supabase/admin_access_requests.sql` para instalar a fila compartilhada.
Depois disso:

- todos os usuários autenticados podem visualizar a lista de usuários;
- apenas administradores globais podem alterar roles, definir novas senhas e
  desativar ou reativar contas;
- senhas atuais nunca são consultadas ou exibidas;
- desativação preserva autoria, tarefas, comentários e demais referências;
- usuários comuns podem solicitar acesso administrativo, redefinição de senha
  ou desativação somente para a própria conta;
- todos os administradores veem a mesma fila;
- quando um administrador aprova ou rejeita, a solicitação é encerrada para
  todos.

O ícone de escudo com interrogação, ao lado das notificações, mostra as
solicitações pendentes e seu histórico.

## Teste manual

1. Crie três usuários: global admin, admin de equipe e colaborador.
2. Defina o global admin com o comando acima.
3. Como global admin, crie duas equipes e associe administradores diferentes.
4. Confirme que cada admin só edita sua própria equipe.
5. Crie um board geral e um board para cada equipe.
6. Confirme a filtragem da sidebar e o bloqueio por URL direta.
7. Como colaborador, crie e mova tarefas e publique comentários.
8. Confirme que ele não cria boards, colunas, exclui tarefas ou gerencia membros.
9. Remova o colaborador e repita a URL/API do board: o acesso deve ser negado.
10. Tente remover/rebaixar o último admin: o banco deve rejeitar a operação.

## Avisos de atualização

Todo usuário autenticado vê uma comunicação uma vez para cada versão publicada.
O controle é separado por usuário, inclusive quando várias contas usam o mesmo
navegador.

Para comunicar uma nova alteração, edite
`lib/release-announcements.ts` e adicione um item no início de
`RELEASE_ANNOUNCEMENTS`, com `version` única, título, resumo, data e lista de
mudanças. O primeiro item gera o aviso após o login e todos os itens permanecem
no histórico acessível pelo ícone ao lado das notificações. O histórico é
agrupado por dia e mantém um contador separado por usuário.

## Fora do MVP

Roles personalizados, permissões granulares, subequipes, convites por e-mail,
auditoria completa de mudanças de acesso, compartilhamento multiequipe e regras
configuráveis permanecem fora desta versão.
