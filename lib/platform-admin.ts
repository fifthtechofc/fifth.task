import type { PlatformRole } from "@/lib/access-control"
import { supabase } from "@/lib/supabase"

export type PlatformUser = {
  id: string
  email: string | null
  full_name: string | null
  avatar_url: string | null
  platform_role: PlatformRole
  account_status: "ACTIVE" | "DISABLED"
  created_at: string
}

function platformAdminError(message: string) {
  const normalized = message.toLowerCase()
  if (
    normalized.includes("list_platform_users") ||
    normalized.includes("set_platform_user_role") ||
    normalized.includes("schema cache")
  ) {
    return new Error(
      "A administração de usuários ainda não foi instalada no Supabase. Execute o arquivo supabase/platform_admin_users_rpc.sql.",
    )
  }
  return new Error(message)
}

export async function fetchPlatformUsers(): Promise<PlatformUser[]> {
  const { data, error } = await supabase.rpc("list_platform_users")
  if (error) throw platformAdminError(error.message)
  return (data ?? []) as PlatformUser[]
}

export async function setPlatformUserRole(
  profileId: string,
  role: PlatformRole,
) {
  const { data, error } = await supabase.rpc("set_platform_user_role", {
    p_profile_id: profileId,
    p_role: role,
  })
  if (error) throw platformAdminError(error.message)
  return (
    (data ?? []) as Array<{
      id: string
      email: string | null
      platform_role: PlatformRole
    }>
  )[0]
}
