import { createClient } from "@supabase/supabase-js"

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
const email = process.env.INITIAL_GLOBAL_ADMIN_EMAIL?.trim().toLowerCase()

if (!url || !serviceRole || !email) {
  throw new Error(
    "Configure NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e INITIAL_GLOBAL_ADMIN_EMAIL.",
  )
}

const admin = createClient(url, serviceRole, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const { data: profile, error: findError } = await admin
  .from("profiles")
  .select("id,email")
  .ilike("email", email)
  .maybeSingle()

if (findError) throw findError
if (!profile) {
  throw new Error(`Nenhum perfil cadastrado foi encontrado para ${email}.`)
}

const { error: updateError } = await admin
  .from("profiles")
  .update({ platform_role: "GLOBAL_ADMIN" })
  .eq("id", profile.id)

if (updateError) throw updateError
console.log(`Administrador global configurado: ${profile.email}`)
