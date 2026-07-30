import { supabase } from "@/lib/supabase"

export type PlatformRole = "GLOBAL_ADMIN" | "USER"
export type TeamRole = "ADMIN" | "COLLABORATOR"
export type BoardVisibility = "TEAM" | "GENERAL"

export type AccessContext = {
  userId: string
  platformRole: PlatformRole
  isGlobalAdmin: boolean
}

async function requireUserId() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) throw new Error("Usuário não autenticado.")
  return user.id
}

async function booleanRpc(
  name: string,
  params: Record<string, string>,
): Promise<boolean> {
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw new Error(error.message)
  return data === true
}

export async function getAccessContext(): Promise<AccessContext> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from("profiles")
    .select("platform_role")
    .eq("id", userId)
    .single()
  if (error) throw new Error(error.message)
  const platformRole: PlatformRole =
    data?.platform_role === "GLOBAL_ADMIN" ? "GLOBAL_ADMIN" : "USER"
  return {
    userId,
    platformRole,
    isGlobalAdmin: platformRole === "GLOBAL_ADMIN",
  }
}

export async function isGlobalAdmin(userId?: string) {
  const id = userId ?? (await requireUserId())
  return booleanRpc("is_global_admin", { p_user_id: id })
}

export async function isTeamMember(teamId: string, userId?: string) {
  const id = userId ?? (await requireUserId())
  return booleanRpc("is_team_member", {
    p_user_id: id,
    p_team_id: teamId,
  })
}

export async function isTeamAdmin(teamId: string, userId?: string) {
  const id = userId ?? (await requireUserId())
  return booleanRpc("is_team_admin", {
    p_user_id: id,
    p_team_id: teamId,
  })
}

export async function canViewBoard(boardId: string, userId?: string) {
  const id = userId ?? (await requireUserId())
  return booleanRpc("can_view_board", {
    p_user_id: id,
    p_board_id: boardId,
  })
}

export async function canManageBoard(boardId: string, userId?: string) {
  const id = userId ?? (await requireUserId())
  return booleanRpc("can_manage_board", {
    p_user_id: id,
    p_board_id: boardId,
  })
}

export async function canEditTask(cardId: string, userId?: string) {
  const id = userId ?? (await requireUserId())
  return booleanRpc("can_edit_task", {
    p_user_id: id,
    p_card_id: cardId,
  })
}

export async function canDeleteTask(cardId: string, userId?: string) {
  const id = userId ?? (await requireUserId())
  return booleanRpc("can_delete_task", {
    p_user_id: id,
    p_card_id: cardId,
  })
}
