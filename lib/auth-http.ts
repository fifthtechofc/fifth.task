type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string }

import {
  isOfflineHttpStatus,
  isServerOfflineError,
  SERVER_OFFLINE_MESSAGE,
  userFacingError,
} from "@/lib/server-offline-error"
import { supabase } from "@/lib/supabase"

async function postJson<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  let res: Response
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  } catch (error) {
    return {
      ok: false,
      error: userFacingError(error, SERVER_OFFLINE_MESSAGE),
    }
  }

  const json = (await res.json().catch(() => null)) as any
  if (!res.ok || !json?.ok) {
    const rawError = json?.error
    if (
      isOfflineHttpStatus(res.status) ||
      isServerOfflineError(rawError) ||
      (!json && res.status >= 500)
    ) {
      return { ok: false, error: SERVER_OFFLINE_MESSAGE }
    }
    return {
      ok: false,
      error: String(rawError ?? "Não foi possível concluir."),
    }
  }
  return { ok: true, data: json.data as T }
}

export async function httpSignInWithEmail(email: string, password: string) {
  const result = await postJson<any>("/api/auth/signin", { email, password })
  if (!result.ok) return result

  const session = result.data?.session
  if (session?.access_token && session?.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    })
    if (error) {
      return {
        ok: false as const,
        error: userFacingError(error, error.message),
      }
    }
  }

  return result
}

export async function httpSignUpWithEmail(
  email: string,
  password: string,
  name: string,
  jobTitle: string,
) {
  const result = await postJson<any>("/api/auth/signup", {
    email,
    password,
    name,
    jobTitle,
  })
  if (!result.ok) return result

  return result
}

export async function httpRequestPasswordReset(
  email: string,
  redirectTo: string,
) {
  return postJson("/api/auth/forgot-password", { email, redirectTo })
}
