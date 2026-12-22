# Fifth Tasks — infraestrutura self-hosted

A Fifth Tasks continua sendo a aplicação Next.js existente. O banco, a autenticação, o storage e o realtime passaram a rodar no computador Windows, com a distribuição oficial Docker do Supabase. O projeto original no Supabase Cloud não foi excluído.

## Arquitetura

```text
Navegador da equipe
        |
        v
Cloudflare Tunnel (nomeado, HTTPS, WebSocket)
        |
        v
Caddy em 127.0.0.1:8088
   |                         \
   | /auth /rest /realtime   \  demais caminhos
   | /storage /graphql        \
   v                          v
Envoy 127.0.0.1:8000          Next.js :3000
   |
   +-- Auth (GoTrue)
   +-- PostgREST
   +-- Realtime
   +-- Storage
   +-- Studio (somente neste endereço local, com senha)
   |
PostgreSQL 17  (sem porta publicada no Windows)
```

O Postgres e o Studio não têm porta aberta para a rede. O Studio responde em `http://127.0.0.1:8000` e exige usuário e senha. A API pública passa pelo Caddy, que não encaminha a raiz do Envoy.

Serviços de Edge Functions e o pooler Supavisor ficam desligados. A aplicação não usa Edge Functions, e o pooler publicaria a porta do Postgres.

## O que foi recuperado

Fonte: backup de 6 de setembro de 2026, arquivo `db_cluster-06-09-2026@00-44-14.backup.gz`, mais `ryovcwvpeekcequwbpqn.storage.zip`.

| Dado | Quantidade |
| --- | ---: |
| Usuários de autenticação | 9 |
| Perfis | 9 |
| Quadros | 12 |
| Tarefas | 99 |
| Comentários | 24 |
| Responsáveis | 132 |
| Notificações | 1149 |
| Buckets | 3 (`avatars`, `board-logos`, `Logo.fft`) |
| Arquivos | 22 |

Os 9 perfis apontam para usuários existentes. As 99 tarefas apontam para quadros existentes. As 19 tabelas do schema `public` estão com RLS ligado. O logo público respondeu HTTP 200 com 138145 bytes, o mesmo tamanho do arquivo no zip.

Não havia fatores MFA, tarefas de checklist nem lembretes de prazo por e-mail no backup. Não havia Edge Functions. A publicação realtime do backup não incluía tabelas do aplicativo; `public.app_notifications` foi adicionada porque a tela de notificações assina inserções nessa tabela.

As senhas continuam como hashes do backup. O segredo JWT é novo, então as sessões antigas não servem: cada pessoa entra de novo com a mesma senha. As senhas reais não foram testadas aqui. Foi testado o login de dois usuários temporários, criados e apagados em seguida.

Qualquer alteração feita na nuvem depois de 6 de setembro de 2026 não está neste backup.

## Dependências

- Windows com WSL 2
- Docker Desktop 29, já instalado. O uso gratuito do Docker Desktop vale para pessoa física, educação, código aberto não comercial e empresa com menos de 250 funcionários e menos de US$ 10 milhões de receita anual. Se a FifthTech estiver fora disso, a alternativa gratuita é o Docker Engine dentro do Ubuntu do WSL.
- Git
- Node.js 24. O projeto declara pnpm, que não está instalado; o `node_modules` já existe e `npm run dev` sobe a aplicação.
- cloudflared 2026.12.0, instalado e autenticado na conta Cloudflare
- Caddy 2.11.9, instalado e escutando só em `127.0.0.1:8088`
- Imagens oficiais copiadas do commit `6a78da9` do repositório Supabase, com Postgres `17.6.1.136`. O backup veio do Postgres 17.6.

Memória do computador: 16 GB. Disco C: ficou com cerca de 3 GB livres depois das imagens. Isso é pouco. Não instale outros stacks grandes neste disco sem liberar espaço.

## Instalação

A stack já está em `infra/supabase`. As credenciais foram geradas em `infra/supabase/.env`, que não entra no Git. Para refazer uma instalação vazia:

```powershell
node scripts/infra/generate-supabase-env.mjs
powershell -ExecutionPolicy Bypass -File scripts/infra/Start-FifthInfra.ps1
node scripts/infra/restore-cloud-backup.mjs
node scripts/infra/write-app-env.mjs
```

Não rode `infra/supabase/reset.sh`. Esse comando foi bloqueado porque apaga o volume do banco.

## Uso diário

1. Ligue o Docker Desktop e espere o motor subir.
2. Na raiz do projeto:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/infra/Start-FifthInfra.ps1
npm run dev
```

3. Abra `http://localhost:3000`.
4. Para encerrar sem apagar dados:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/infra/Stop-FifthInfra.ps1
```

Reinício, status, logs e saúde:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/infra/Restart-FifthInfra.ps1
powershell -ExecutionPolicy Bypass -File scripts/infra/Get-FifthInfraStatus.ps1
powershell -ExecutionPolicy Bypass -File scripts/infra/Get-FifthInfraLogs.ps1 -Service db
powershell -ExecutionPolicy Bypass -File scripts/infra/Test-FifthInfraHealth.ps1
```

O Docker Desktop pode iniciar com o Windows nas configurações do próprio Docker. Isso não foi alterado automaticamente.

## Endereços

| Uso | Endereço |
| --- | --- |
| Aplicação local | http://localhost:3000 |
| API local | http://127.0.0.1:8000 |
| Studio, só neste computador | http://127.0.0.1:8000 |
| Site público na Vercel | https://fifth-task-three.vercel.app |
| Endereço gerado do time, ainda protegido | https://fifth-task-fifth-tech.vercel.app |
| API pública | https://api.fifthtech.com.br |
| Equipe pela internet, com o banco local | depende da atualização das variáveis na Vercel |

O usuário do Studio é `fifth-admin`. A senha está em `DASHBOARD_PASSWORD` dentro de `infra/supabase/.env`.

O frontend público da equipe está em `https://fifth-task-three.vercel.app`. Esse endereço abre sem login da Vercel. O endereço `https://fifth-task-fifth-tech.vercel.app` continua pedindo login da Vercel porque é a URL gerada do time. A API pública responde em `https://api.fifthtech.com.br`. O site da Vercel ainda usa o projeto antigo da nuvem até as variáveis de ambiente serem atualizadas e o projeto ser publicado de novo.

O domínio `fifthtech.com.br` está ativo na Cloudflare no plano Free. A landing page continua nos registros `fifthtech.com.br` e `www.fifthtech.com.br`. No Registro.br, os nameservers são `melany.ns.cloudflare.com` e `yevgen.ns.cloudflare.com`. O túnel nomeado `fifth-tasks` aponta `api.fifthtech.com.br` para o Caddy local. O túnel rápido `trycloudflare.com` não foi usado, porque o endereço muda e não serve como URL estável da equipe. As URLs guardadas de avatar, logo e imagem de notificação apontam para `https://api.fifthtech.com.br`.

Para subir o proxy e o túnel:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/infra/Start-FifthProxy.ps1
powershell -ExecutionPolicy Bypass -File scripts/infra/Start-FifthTunnel.ps1
```

Com a API pública respondendo, atualize na Vercel, sem commitar os valores:

- `NEXT_PUBLIC_SUPABASE_URL` para `https://api.fifthtech.com.br`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` com a chave anônima desta instalação
- `SUPABASE_SERVICE_ROLE_KEY` com a chave de serviço, somente no ambiente do servidor
- `NEXT_PUBLIC_APP_URL` com `https://fifth-task-three.vercel.app`

A chave de serviço não pode ir para uma variável `NEXT_PUBLIC_`. Depois disso é preciso publicar de novo o projeto na Vercel.

## Usuários

As 9 contas existentes entram pelo login normal. Cadastro, reenvio de confirmação e recuperação de senha dependem de SMTP no `.env.local`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` e `SMTP_FROM`. Esses valores não estavam no repositório e não foram inventados. Sem eles, o login das contas já confirmadas funciona; o envio de e-mail não.

O administrador global continua sendo quem já tinha esse papel no banco. O script `pnpm admin:set-initial` só é necessário se for preciso marcar outro e-mail, usando `INITIAL_GLOBAL_ADMIN_EMAIL`.

## Backup

```powershell
powershell -ExecutionPolicy Bypass -File scripts/infra/Backup-FifthInfra.ps1
```

Cada execução cria `infra/backups/<data>/` com:

- `postgres.sql.gz`
- cópia de `volumes/storage`
- `supabase.env`, que contém senhas e não deve ser enviado por e-mail ou commitado
- `SHA256SUMS.txt`

São mantidas as 14 cópias mais recentes. Uma cópia só neste computador não protege contra falha do disco. Copie a pasta para outro disco ou para um armazenamento gratuito fora desta máquina.

## Restauração

1. Pare os serviços com `Stop-FifthInfra.ps1`.
2. Guarde a pasta `infra/supabase/volumes/db/data` atual antes de substituí-la.
3. Suba só o banco vazio se a restauração for do backup original da nuvem e rode `node scripts/infra/restore-cloud-backup.mjs`. Se `public.profiles` já existir, o script exige `--force` e recria o schema `public`.
4. Para um backup feito pelo script diário, descompacte `postgres.sql.gz` e aplique com `psql` dentro do container `supabase-db`, usando o `supabase.env` da mesma pasta.
5. Confira as contagens de usuários, tarefas e objetos de storage antes de liberar o uso.

O restore da nuvem não reaplica roles, schemas internos nem segredos do Vault. Isso evita trocar a senha do Postgres e o JWT desta instalação.

## Erros comuns

- `Docker is not running`: abra o Docker Desktop e espere o estado ficar verde.
- Banco `unhealthy` logo depois do primeiro start: a inicialização do Postgres 17 passa de um minuto. O healthcheck agora espera até cerca de três minutos.
- Disco cheio: `freeGB` abaixo de 2 GB. Apague caches ou mova imagens Docker antes de continuar.
- E-mail não sai: preencha o SMTP do `.env.local`. Não desligue confirmação de e-mail para contornar isso.
- Imagem ou avatar quebrado: confira se o arquivo está em `infra/supabase/volumes/storage/stub/stub/<bucket>/<caminho>/<version>`.
- Pessoa não vê um quadro: as políticas RLS do backup continuam valendo. Um usuário autenticado de teste viu 7 dos 12 quadros; o papel anônimo viu zero.

## Limitações

- O computador precisa ficar ligado e o Docker precisa estar aberto.
- Não há réplica nem alta disponibilidade.
- O disco do sistema está quase cheio.
- O acesso da equipe pela internet ainda depende da atualização das variáveis na Vercel e de um novo deploy. O computador precisa permanecer ligado, com Docker, Caddy e o túnel abertos.
- E-mails transacionais ainda dependem de SMTP.
- Não há monitoramento externo. Os logs dos containers giram em arquivos de 10 MB, com três arquivos por serviço.

## Rollback para a nuvem

O projeto `ryovcwvpeekcequwbpqn` não foi apagado. Para voltar a apontar a aplicação para ele, copie `.env.cloud.example` para `.env.local` e preencha as chaves no painel do Supabase. Não use as chaves desta instalação self-hosted na nuvem: o segredo JWT é outro.

Reativar o projeto pausado no plano gratuito não foi feito. O backup local é anterior a essa reativação. Se a equipe usou a nuvem depois de 6 de setembro de 2026, esse período só existe no projeto pausado.

## Servidor dedicado no futuro

Copie `infra/supabase` inteiro, inclusive `volumes/db/data`, `volumes/storage` e `.env`, para o servidor. Instale Docker Engine, suba com os mesmos scripts e troque `SITE_URL`, `SUPABASE_PUBLIC_URL` e `API_EXTERNAL_URL` para o domínio novo. Atualize também as URLs guardadas em `profiles.avatar_url`, `boards.logo_url` e `app_notifications.image_src`.
