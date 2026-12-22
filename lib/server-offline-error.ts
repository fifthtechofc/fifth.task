export const SERVER_OFFLINE_MESSAGE = "Peça para o zamp ligar o server"

const OFFLINE_HTTP_STATUSES = new Set([
  502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527, 530,
])

function errorText(error: unknown): string {
  if (typeof error === "string") return error
  if (error instanceof Error) return error.message
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message?: unknown }).message ?? "")
  }
  return String(error ?? "")
}

export function isOfflineHttpStatus(status: number): boolean {
  return OFFLINE_HTTP_STATUSES.has(status)
}

export function isServerOfflineError(error: unknown): boolean {
  const message = errorText(error).toLowerCase()
  if (!message) return false
  if (message === SERVER_OFFLINE_MESSAGE.toLowerCase()) return true
  if (message === "{}" || message === "[object object]") return true

  return (
    message.includes("failed to fetch") ||
    message.includes("fetch failed") ||
    message.includes("networkerror") ||
    message.includes("network request failed") ||
    message.includes("econnrefused") ||
    message.includes("enotfound") ||
    message.includes("econnreset") ||
    message.includes("etimedout") ||
    message.includes("socket hang up") ||
    message.includes("bad gateway") ||
    message.includes("service unavailable") ||
    message.includes("gateway timeout") ||
    message.includes("error 1033") ||
    message.includes("error code: 1033") ||
    message.includes("cloudflare")
  )
}

export function userFacingError(error: unknown, fallback: string): string {
  if (isServerOfflineError(error)) return SERVER_OFFLINE_MESSAGE
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === "string" && error.trim()) return error
  return fallback
}

function offlineResponse(): Response {
  return new Response(
    JSON.stringify({
      message: SERVER_OFFLINE_MESSAGE,
      error: SERVER_OFFLINE_MESSAGE,
      msg: SERVER_OFFLINE_MESSAGE,
      error_description: SERVER_OFFLINE_MESSAGE,
      hint: SERVER_OFFLINE_MESSAGE,
    }),
    {
      status: 503,
      headers: { "content-type": "application/json" },
    },
  )
}

export async function fetchSupabase(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  try {
    const response = await fetch(input, init)
    if (isOfflineHttpStatus(response.status)) {
      return offlineResponse()
    }
    return response
  } catch (error) {
    if (isServerOfflineError(error) || error instanceof TypeError) {
      throw new Error(SERVER_OFFLINE_MESSAGE)
    }
    throw error
  }
}
