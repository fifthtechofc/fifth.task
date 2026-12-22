/** Public logo used in transactional email. Follows the active Supabase URL. */
export function brandLogoUrl() {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "")
  if (!base) return ""
  return `${base}/storage/v1/object/public/Logo.fft/logo.png`
}
