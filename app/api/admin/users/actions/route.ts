import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/server/supabase-admin"

type ActionBody = {
  action?: "SET_PASSWORD" | "SET_ACCOUNT_STATUS" | "RESOLVE_REQUEST"
  targetProfileId?: string
  password?: string
  accountStatus?: "ACTIVE" | "DISABLED"
  requestId?: string
  decision?: "APPROVED" | "REJECTED"
  resolutionNote?: string
}

type RequestRow = {
  id: string
  target_profile_id: string
  request_type: "REQUEST_GLOBAL_ADMIN" | "RESET_PASSWORD" | "DISABLE_ACCOUNT"
  status: string
}

function bearerToken(request: Request) {
  const authorization = request.headers.get("authorization") ?? ""
  return authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : ""
}

export async function POST(request: Request) {
  try {
    const token = bearerToken(request)
    if (!token) {
      return NextResponse.json(
        { ok: false, error: "Não autenticado." },
        { status: 401 },
      )
    }

    const admin = getSupabaseAdmin()
    const { data: authData, error: authError } = await admin.auth.getUser(token)
    if (authError || !authData.user) {
      return NextResponse.json(
        { ok: false, error: "Sessão inválida." },
        { status: 401 },
      )
    }

    const actorId = authData.user.id
    const { data: actor } = await admin
      .from("profiles")
      .select("platform_role")
      .eq("id", actorId)
      .maybeSingle()
    if (actor?.platform_role !== "GLOBAL_ADMIN") {
      return NextResponse.json(
        {
          ok: false,
          error: "Somente administradores globais podem executar esta ação.",
        },
        { status: 403 },
      )
    }

    const body = (await request.json().catch(() => null)) as ActionBody | null
    if (!body?.action) {
      return NextResponse.json(
        { ok: false, error: "Ação inválida." },
        { status: 400 },
      )
    }

    let targetProfileId = body.targetProfileId?.trim() ?? ""
    let requestRow: RequestRow | null = null

    if (body.action === "RESOLVE_REQUEST") {
      if (body.decision !== "APPROVED" && body.decision !== "REJECTED") {
        return NextResponse.json(
          { ok: false, error: "Decisão inválida." },
          { status: 400 },
        )
      }
      const { data, error } = await admin
        .from("admin_access_requests")
        .select("id,target_profile_id,request_type,status")
        .eq("id", body.requestId?.trim() ?? "")
        .maybeSingle()
      if (error || !data) {
        return NextResponse.json(
          { ok: false, error: "Solicitação não encontrada." },
          { status: 404 },
        )
      }
      requestRow = data as RequestRow
      if (requestRow?.status !== "PENDING") {
        return NextResponse.json(
          { ok: false, error: "Esta solicitação já foi encerrada." },
          { status: 409 },
        )
      }
      targetProfileId = requestRow.target_profile_id

      if (body.decision === "REJECTED") {
        await admin
          .from("admin_access_requests")
          .update({
            status: "REJECTED",
            resolved_by: actorId,
            resolution_note: body.resolutionNote?.trim() || null,
            resolved_at: new Date().toISOString(),
          })
          .eq("id", requestRow.id)
          .eq("status", "PENDING")
        return NextResponse.json({ ok: true })
      }
    }

    if (!targetProfileId) {
      return NextResponse.json(
        { ok: false, error: "Usuário de destino inválido." },
        { status: 400 },
      )
    }

    const effectiveAction =
      body.action === "RESOLVE_REQUEST" ? requestRow?.request_type : body.action

    if (
      effectiveAction === "SET_PASSWORD" ||
      effectiveAction === "RESET_PASSWORD"
    ) {
      const password = body.password ?? ""
      if (password.length < 8) {
        return NextResponse.json(
          {
            ok: false,
            error: "A nova senha deve ter pelo menos 8 caracteres.",
          },
          { status: 400 },
        )
      }
      const { error } = await admin.auth.admin.updateUserById(targetProfileId, {
        password,
      })
      if (error) throw error
    } else if (
      effectiveAction === "SET_ACCOUNT_STATUS" ||
      effectiveAction === "DISABLE_ACCOUNT"
    ) {
      const status =
        effectiveAction === "DISABLE_ACCOUNT" ? "DISABLED" : body.accountStatus
      if (status !== "ACTIVE" && status !== "DISABLED") {
        return NextResponse.json(
          { ok: false, error: "Status de conta inválido." },
          { status: 400 },
        )
      }
      if (targetProfileId === actorId && status === "DISABLED") {
        return NextResponse.json(
          { ok: false, error: "Você não pode desativar sua própria conta." },
          { status: 400 },
        )
      }
      const { error: authUpdateError } = await admin.auth.admin.updateUserById(
        targetProfileId,
        { ban_duration: status === "DISABLED" ? "876000h" : "none" },
      )
      if (authUpdateError) throw authUpdateError
      const { error: profileUpdateError } = await admin
        .from("profiles")
        .update({ account_status: status })
        .eq("id", targetProfileId)
      if (profileUpdateError) throw profileUpdateError
    } else if (effectiveAction === "REQUEST_GLOBAL_ADMIN") {
      const { error } = await admin
        .from("profiles")
        .update({ platform_role: "GLOBAL_ADMIN" })
        .eq("id", targetProfileId)
      if (error) throw error
    } else {
      return NextResponse.json(
        { ok: false, error: "Ação não suportada." },
        { status: 400 },
      )
    }

    if (requestRow) {
      await admin
        .from("admin_access_requests")
        .update({
          status: "APPROVED",
          resolved_by: actorId,
          resolution_note: body.resolutionNote?.trim() || null,
          resolved_at: new Date().toISOString(),
        })
        .eq("id", requestRow.id)
        .eq("status", "PENDING")
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Falha ao executar ação.",
      },
      { status: 500 },
    )
  }
}
