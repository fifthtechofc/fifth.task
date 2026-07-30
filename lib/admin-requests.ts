import { supabase } from "@/lib/supabase"

export type AdminRequestType =
  | "REQUEST_GLOBAL_ADMIN"
  | "RESET_PASSWORD"
  | "DISABLE_ACCOUNT"

export type AdminRequest = {
  id: string
  requester_id: string
  requester_name: string | null
  requester_email: string | null
  target_profile_id: string
  target_name: string | null
  target_email: string | null
  request_type: AdminRequestType
  reason: string | null
  status: "PENDING" | "APPROVED" | "REJECTED"
  resolved_by: string | null
  resolver_name: string | null
  resolution_note: string | null
  created_at: string
  resolved_at: string | null
}

export async function fetchAdminRequests(): Promise<AdminRequest[]> {
  const { data, error } = await supabase.rpc("list_admin_access_requests")
  if (error) {
    if (
      error.message.includes("list_admin_access_requests") ||
      error.message.toLowerCase().includes("schema cache")
    ) {
      throw new Error(
        "A fila de solicitações ainda não foi instalada. Execute supabase/admin_access_requests.sql.",
      )
    }
    throw new Error(error.message)
  }
  return (data ?? []) as AdminRequest[]
}

export async function createAdminRequest(params: {
  targetProfileId: string
  requestType: AdminRequestType
  reason?: string
}) {
  const { data, error } = await supabase.rpc("create_admin_access_request", {
    p_target_profile_id: params.targetProfileId,
    p_request_type: params.requestType,
    p_reason: params.reason?.trim() || null,
  })
  if (error) throw new Error(error.message)
  return data
}

async function adminAction(body: Record<string, unknown>) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error("Usuário não autenticado.")
  const response = await fetch("/api/admin/users/actions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  })
  const result = (await response.json().catch(() => null)) as {
    ok?: boolean
    error?: string
  } | null
  if (!response.ok || !result?.ok) {
    throw new Error(result?.error || "Falha ao executar ação administrativa.")
  }
}

export function setUserPassword(targetProfileId: string, password: string) {
  return adminAction({ action: "SET_PASSWORD", targetProfileId, password })
}

export function setUserAccountStatus(
  targetProfileId: string,
  accountStatus: "ACTIVE" | "DISABLED",
) {
  return adminAction({
    action: "SET_ACCOUNT_STATUS",
    targetProfileId,
    accountStatus,
  })
}

export function resolveAdminRequest(params: {
  requestId: string
  decision: "APPROVED" | "REJECTED"
  password?: string
  resolutionNote?: string
}) {
  return adminAction({
    action: "RESOLVE_REQUEST",
    requestId: params.requestId,
    decision: params.decision,
    password: params.password,
    resolutionNote: params.resolutionNote,
  })
}
