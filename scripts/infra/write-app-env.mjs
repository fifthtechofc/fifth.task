import fs from "node:fs"
import path from "node:path"

const repoRoot = path.resolve(import.meta.dirname, "../..")
const infraEnv = fs.readFileSync(
  path.join(repoRoot, "infra", "supabase", ".env"),
  "utf8",
)

function value(name) {
  const line = infraEnv
    .split(/\n/)
    .find((entry) => entry.startsWith(`${name}=`))
  if (!line) throw new Error(`Missing ${name}`)
  return line.slice(name.length + 1).trim()
}

const local = [
  `NEXT_PUBLIC_SUPABASE_URL=${value("SUPABASE_PUBLIC_URL")}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${value("ANON_KEY")}`,
  `SUPABASE_SERVICE_ROLE_KEY=${value("SERVICE_ROLE_KEY")}`,
  `NEXT_PUBLIC_APP_URL=${value("SITE_URL")}`,
  "SMTP_HOST=",
  "SMTP_PORT=",
  "SMTP_USER=",
  "SMTP_PASS=",
  "SMTP_FROM=",
  "CRON_SECRET=",
  "INITIAL_GLOBAL_ADMIN_EMAIL=",
  "",
].join("\n")

fs.writeFileSync(path.join(repoRoot, ".env.local"), local)
console.log("Wrote .env.local without printing secrets.")
