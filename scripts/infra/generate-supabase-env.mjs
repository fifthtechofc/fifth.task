import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

const infraDir = path.resolve(import.meta.dirname, "../../infra/supabase")
const examplePath = path.join(infraDir, ".env.example")
const envPath = path.join(infraDir, ".env")

if (fs.existsSync(envPath) && !process.argv.includes("--force")) {
  console.log("infra/supabase/.env already exists. Refusing to rotate secrets.")
  process.exit(0)
}

function b64(bytes) {
  return crypto.randomBytes(bytes).toString("base64")
}
function hex(bytes) {
  return crypto.randomBytes(bytes).toString("hex")
}
function token(secret, role, iat, exp) {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url")
  const payload = Buffer.from(
    JSON.stringify({ role, iss: "supabase", iat, exp }),
  ).toString("base64url")
  const data = `${header}.${payload}`
  const sig = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("base64url")
  return `${data}.${sig}`
}

const jwtSecret = b64(30)
const iat = Math.floor(Date.now() / 1000)
const exp = iat + 5 * 3600 * 24 * 365
const values = {
  POSTGRES_PASSWORD: hex(16),
  JWT_SECRET: jwtSecret,
  ANON_KEY: token(jwtSecret, "anon", iat, exp),
  SERVICE_ROLE_KEY: token(jwtSecret, "service_role", iat, exp),
  SECRET_KEY_BASE: b64(48),
  REALTIME_DB_ENC_KEY: hex(8),
  VAULT_ENC_KEY: hex(16),
  PG_META_CRYPTO_KEY: b64(24),
  LOGFLARE_PUBLIC_ACCESS_TOKEN: b64(24),
  LOGFLARE_PRIVATE_ACCESS_TOKEN: b64(24),
  S3_PROTOCOL_ACCESS_KEY_ID: hex(16),
  S3_PROTOCOL_ACCESS_KEY_SECRET: hex(32),
  MINIO_ROOT_PASSWORD: hex(16),
  DASHBOARD_USERNAME: "fifth-admin",
  DASHBOARD_PASSWORD: hex(16),
  SUPABASE_PUBLIC_URL: "http://localhost:8000",
  API_EXTERNAL_URL: "http://localhost:8000/auth/v1",
  SITE_URL: "http://localhost:3000",
  ADDITIONAL_REDIRECT_URLS:
    "http://localhost:3000,http://localhost:3000/reset-password,http://localhost:3000/confirm-email,http://127.0.0.1:3000,http://127.0.0.1:3000/reset-password,http://127.0.0.1:3000/confirm-email",
  POOLER_TENANT_ID: "fifth-task",
  OPENAI_API_KEY: "",
  SMTP_ADMIN_EMAIL: "noreply@localhost",
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: "2525",
  SMTP_USER: hex(8),
  SMTP_PASS: hex(16),
  SMTP_SENDER_NAME: "Fifth Tasks",
  COMPOSE_FILE: "",
}

let text = fs.readFileSync(examplePath, "utf8")
for (const [key, value] of Object.entries(values)) {
  const pattern = new RegExp(`^${key}=.*$`, "m")
  if (!pattern.test(text)) {
    throw new Error(`Missing ${key} in .env.example`)
  }
  text = text.replace(pattern, `${key}=${value}`)
}

fs.writeFileSync(envPath, text, { encoding: "utf8" })
console.log(
  "Wrote infra/supabase/.env with new secrets. Values were not printed.",
)
