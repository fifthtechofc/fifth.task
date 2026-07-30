import type { TeamRole } from "@/lib/access-control"
import { supabase } from "@/lib/supabase"

export type Team = {
  id: string
  name: string
  description: string | null
  status: "ACTIVE" | "ARCHIVED"
  created_by: string
  created_at: string
  updated_at: string
  archived_at: string | null
}

export type TeamMembership = {
  id: string
  team_id: string
  profile_id: string
  role: TeamRole
  created_at: string
  updated_at: string
}

function unwrap<T>(data: T | null, error: { message: string } | null): T {
  if (error) throw new Error(error.message)
  if (!data) throw new Error("A operação não retornou dados.")
  return data
}

export async function fetchTeams(): Promise<Team[]> {
  const { data, error } = await supabase.from("teams").select("*").order("name")
  if (error) throw new Error(error.message)
  return (data ?? []) as Team[]
}

export async function createTeam(params: {
  name: string
  description?: string
  firstAdminId?: string
}) {
  const { data, error } = await supabase.rpc("create_team", {
    p_name: params.name,
    p_description: params.description || null,
    p_first_admin_id: params.firstAdminId || null,
  })
  return unwrap(data as Team | null, error)
}

export async function updateTeam(params: {
  teamId: string
  name: string
  description?: string
}) {
  const { data, error } = await supabase.rpc("update_team", {
    p_team_id: params.teamId,
    p_name: params.name,
    p_description: params.description || null,
  })
  return unwrap(data as Team | null, error)
}

export async function addTeamMember(params: {
  teamId: string
  profileId: string
  role?: TeamRole
}) {
  const { data, error } = await supabase.rpc("add_team_member", {
    p_team_id: params.teamId,
    p_profile_id: params.profileId,
    p_role: params.role ?? "COLLABORATOR",
  })
  return unwrap(data as TeamMembership | null, error)
}

export async function removeTeamMember(teamId: string, profileId: string) {
  const { error } = await supabase.rpc("remove_team_member", {
    p_team_id: teamId,
    p_profile_id: profileId,
  })
  if (error) throw new Error(error.message)
}

export async function setTeamMemberRole(
  teamId: string,
  profileId: string,
  role: TeamRole,
) {
  const { data, error } = await supabase.rpc("set_team_member_role", {
    p_team_id: teamId,
    p_profile_id: profileId,
    p_role: role,
  })
  return unwrap(data as TeamMembership | null, error)
}

export async function archiveTeam(teamId: string) {
  const { data, error } = await supabase.rpc("archive_team", {
    p_team_id: teamId,
  })
  return unwrap(data as Team | null, error)
}
