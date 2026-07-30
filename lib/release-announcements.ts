export type ReleaseAnnouncement = {
  version: string
  title: string
  publishedAt: string
  summary: string
  changes: string[]
}

/**
 * Adicione cada nova entrega no início da lista, com versão única e data.
 * O modal usa o primeiro item; o histórico mantém todos agrupados por dia.
 */
export const RELEASE_ANNOUNCEMENTS: ReleaseAnnouncement[] = [
  {
    version: "2026.07.30-admin-requests",
    title: "Solicitações e controle de contas",
    publishedAt: "2026-07-30",
    summary:
      "O gerenciamento de usuários ganhou controles de conta e uma fila compartilhada de aprovações.",
    changes: [
      "Administradores podem definir uma nova senha sem visualizar a senha atual.",
      "Contas podem ser desativadas e reativadas sem apagar autoria ou histórico.",
      "Usuários comuns podem visualizar a lista e solicitar ações para a própria conta.",
      "Nova caixa de solicitações compartilhada entre todos os administradores.",
      "Quando um administrador decide, a solicitação é encerrada para todos.",
    ],
  },
  {
    version: "2026.07.30-updates-history",
    title: "Histórico de atualizações",
    publishedAt: "2026-07-30",
    summary:
      "Foi adicionado um espaço para acompanhar as alterações realizadas no sistema.",
    changes: [
      "Novo ícone de atualizações ao lado das notificações.",
      "Contador para indicar atualizações ainda não visualizadas.",
      "Histórico organizado pelo dia em que cada mudança foi realizada.",
    ],
  },
  {
    version: "2026.07.30-platform-admin",
    title: "Administração de usuários",
    publishedAt: "2026-07-30",
    summary:
      "Administradores globais agora possuem uma área exclusiva para gerenciar usuários e permissões.",
    changes: [
      "Nova seção Administração disponível exclusivamente no sidebar dos administradores.",
      "Visualização e busca dos nomes e e-mails cadastrados na plataforma.",
      "Promoção de usuários para administrador global.",
      "Remoção segura do acesso administrativo global.",
      "Proteção para impedir a remoção do último administrador global.",
    ],
  },
  {
    version: "2026.07.30-teams-access",
    title: "Equipes e controle de acesso",
    publishedAt: "2026-07-30",
    summary:
      "O sistema passou a contar com equipes, papéis e controles de acesso.",
    changes: [
      "Criação e administração de equipes.",
      "Papéis de administrador e colaborador por equipe.",
      "Boards gerais ou vinculados a uma equipe.",
      "Proteção de ações administrativas no banco de dados.",
      "Remoção imediata do acesso quando um membro deixa a equipe.",
    ],
  },
]

export const CURRENT_RELEASE_ANNOUNCEMENT = RELEASE_ANNOUNCEMENTS[0]
