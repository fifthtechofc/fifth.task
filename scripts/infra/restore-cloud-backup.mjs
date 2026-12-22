import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import zlib from "node:zlib"

const repoRoot = path.resolve(import.meta.dirname, "../..")
const tmpDir = path.join(repoRoot, ".migration-tmp")
const sqlDir = path.join(tmpDir, "sql")
const dumpGz = path.join(repoRoot, "db_cluster-06-09-2026@00-44-14.backup.gz")
const storageZip = path.join(repoRoot, "ryovcwvpeekcequwbpqn.storage.zip")
const clusterPath = path.join(tmpDir, "cluster.sql")
const envPath = path.join(repoRoot, "infra", "supabase", ".env")
const cloudHost = "https://ryovcwvpeekcequwbpqn.supabase.co"

const generatedColumns = new Set([
  "auth.users.confirmed_at",
  "auth.identities.email",
  "storage.objects.path_tokens",
])

function readEnvValue(name) {
  const text = fs.readFileSync(envPath, "utf8")
  const line = text.split(/\n/).find((entry) => entry.startsWith(`${name}=`))
  if (!line) throw new Error(`Missing ${name} in infra/supabase/.env`)
  return line.slice(name.length + 1).trim()
}

function dockerPsql(user, file) {
  const containerPath = `/tmp/${path.basename(file)}`
  execFileSync("docker", ["cp", file, `supabase-db:${containerPath}`], {
    stdio: "inherit",
  })
  if (user === "postgres") {
    execFileSync(
      "docker",
      [
        "exec",
        "supabase-db",
        "psql",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-f",
        containerPath,
      ],
      { stdio: "inherit" },
    )
    return
  }
  execFileSync(
    "docker",
    [
      "exec",
      "supabase-db",
      "sh",
      "-c",
      `psql "postgresql://${user}:\${POSTGRES_PASSWORD}@127.0.0.1:5432/postgres" -v ON_ERROR_STOP=1 -f ${containerPath}`,
    ],
    { stdio: "inherit" },
  )
}

function parseSections(sql) {
  const lines = sql.split(/\n/)
  const sections = []
  let current = null
  for (const line of lines) {
    const match = line.match(
      /^-- (?:Data for )?Name: (.*); Type: ([^;]+); Schema: ([^;]+); Owner: (.*)$/,
    )
    if (match) {
      if (current) sections.push(current)
      current = {
        name: match[1],
        type: match[2].trim(),
        schema: match[3].trim(),
        owner: match[4].trim(),
        lines: [],
      }
      continue
    }
    if (current) current.lines.push(line)
  }
  if (current) sections.push(current)
  return sections
}

function sectionSql(section) {
  return `${section.lines.join("\n").trim()}\n`
}

function parseCopy(section) {
  const lines = section.lines
  const start = lines.findIndex((line) => line.startsWith("COPY "))
  if (start < 0)
    throw new Error(`COPY missing for ${section.schema}.${section.name}`)
  const header = lines[start]
  const match = header.match(/^COPY\s+(\S+)\s+\((.*)\)\s+FROM stdin;/)
  if (!match) throw new Error(`Unrecognized COPY header for ${section.name}`)
  const columns = match[2]
    .split(",")
    .map((column) => column.trim().replaceAll('"', ""))
  const rows = []
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i] === "\\.") break
    rows.push(lines[i])
  }
  return { relation: match[1], columns, rows }
}

function filterCopy(relation, parsed) {
  const kept = []
  parsed.columns.forEach((column, index) => {
    if (!generatedColumns.has(`${relation}.${column}`)) kept.push(index)
  })
  const columns = kept.map((index) => parsed.columns[index])
  const rows = parsed.rows.map((row) => {
    const fields = row.split("\t")
    return kept.map((index) => fields[index] ?? "\\N").join("\t")
  })
  const quoted = columns
    .map((column) => `"${column.replaceAll('"', '""')}"`)
    .join(", ")
  return [`COPY ${relation} (${quoted}) FROM stdin;`, ...rows, "\\.", ""].join(
    "\n",
  )
}

function writeSql(name, body) {
  fs.mkdirSync(sqlDir, { recursive: true })
  const file = path.join(sqlDir, name)
  fs.writeFileSync(file, body)
  return file
}

function assertEmptyTarget() {
  const count = execFileSync(
    "docker",
    [
      "exec",
      "supabase-db",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-tAc",
      "select to_regclass('public.profiles') is not null",
    ],
    { encoding: "utf8" },
  ).trim()
  if (count === "t" && !process.argv.includes("--force")) {
    throw new Error(
      "public.profiles already exists. Re-run with --force only if you intend to load again.",
    )
  }
  if (count === "t") {
    execFileSync(
      "docker",
      [
        "exec",
        "supabase-db",
        "psql",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        "DROP SCHEMA public CASCADE; CREATE SCHEMA public AUTHORIZATION postgres; GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role; GRANT ALL ON SCHEMA public TO postgres, service_role;",
      ],
      { stdio: "inherit" },
    )
  }
}

async function restoreFiles(publicUrl) {
  const serviceKey = readEnvValue("SERVICE_ROLE_KEY")
  await fetch(
    "http://127.0.0.1:8000/storage/v1/object/avatars/restore-probe/probe.txt",
    {
      method: "DELETE",
      headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` },
    },
  )
  const staging = path.join(tmpDir, "storage-unzip")
  fs.rmSync(staging, { recursive: true, force: true })
  fs.mkdirSync(staging, { recursive: true })
  execFileSync(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      `Expand-Archive -LiteralPath '${storageZip.replaceAll("'", "''")}' -DestinationPath '${staging.replaceAll("'", "''")}' -Force`,
    ],
    { stdio: "inherit" },
  )
  const storageRoot = path.join(
    repoRoot,
    "infra",
    "supabase",
    "volumes",
    "storage",
    "stub",
    "stub",
  )
  const raw = execFileSync(
    "docker",
    [
      "exec",
      "supabase-db",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-tAc",
      "select coalesce(version,'') || '|' || bucket_id || '|' || name from storage.objects order by 1",
    ],
    { encoding: "utf8" },
  )
  let copied = 0
  for (const line of raw
    .split(/\n/)
    .map((entry) => entry.trim())
    .filter(Boolean)) {
    const versionSplit = line.indexOf("|")
    const version = line.slice(0, versionSplit)
    const rest = line.slice(versionSplit + 1)
    const bucketSplit = rest.indexOf("|")
    const bucket = rest.slice(0, bucketSplit)
    const name = rest.slice(bucketSplit + 1)
    const source = path.join(staging, "ryovcwvpeekcequwbpqn", bucket, name)
    if (!version || !fs.existsSync(source)) {
      throw new Error(`Storage file missing for ${bucket}/${name}`)
    }
    const target = path.join(storageRoot, bucket, name, version)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.copyFileSync(source, target)
    copied++
  }
  console.log("storage_files_copied", copied)
  console.log("public_storage_url", publicUrl)
}

function main() {
  const fromStorage = process.argv.includes("--from-storage")
  if (!fromStorage) assertEmptyTarget()
  fs.mkdirSync(tmpDir, { recursive: true })
  if (!fs.existsSync(clusterPath)) {
    fs.writeFileSync(clusterPath, zlib.gunzipSync(fs.readFileSync(dumpGz)))
  }
  const sections = parseSections(fs.readFileSync(clusterPath, "utf8"))
  const publicSections = sections.filter(
    (section) => section.schema === "public",
  )
  const firstData = publicSections.findIndex(
    (section) => section.type === "TABLE DATA",
  )
  if (firstData < 0) throw new Error("No public table data in backup")
  const pre = publicSections.slice(0, firstData)
  const data = publicSections.filter((section) => section.type === "TABLE DATA")
  const post = publicSections
    .slice(firstData)
    .filter(
      (section) =>
        section.type !== "TABLE DATA" && section.type !== "DEFAULT ACL",
    )
  const storagePolicies = sections.filter(
    (section) =>
      section.schema === "storage" &&
      (section.type === "POLICY" || section.type === "ROW SECURITY"),
  )

  const authUsers = sections.find(
    (section) =>
      section.schema === "auth" &&
      section.name === "users" &&
      section.type === "TABLE DATA",
  )
  const authIdentities = sections.find(
    (section) =>
      section.schema === "auth" &&
      section.name === "identities" &&
      section.type === "TABLE DATA",
  )
  const buckets = sections.find(
    (section) =>
      section.schema === "storage" &&
      section.name === "buckets" &&
      section.type === "TABLE DATA",
  )
  const objects = sections.find(
    (section) =>
      section.schema === "storage" &&
      section.name === "objects" &&
      section.type === "TABLE DATA",
  )
  for (const required of [authUsers, authIdentities, buckets, objects]) {
    if (!required) throw new Error("Backup is missing auth or storage data")
  }

  const publicUrl = readEnvValue("SUPABASE_PUBLIC_URL").replace(/\/$/, "")
  const preFile = writeSql(
    "01-public-pre.sql",
    ["SET check_function_bodies = off;", ...pre.map(sectionSql)].join("\n"),
  )
  const authFile = writeSql(
    "02-auth-data.sql",
    [
      "BEGIN;",
      filterCopy("auth.users", parseCopy(authUsers)),
      filterCopy("auth.identities", parseCopy(authIdentities)),
      "COMMIT;",
      "",
    ].join("\n"),
  )
  const dataFile = writeSql(
    "03-public-data.sql",
    data.map(sectionSql).join("\n"),
  )
  const postFile = writeSql(
    "04-public-post.sql",
    post.map(sectionSql).join("\n"),
  )
  const policyFile = writeSql(
    "05-storage-policies.sql",
    storagePolicies.map(sectionSql).join("\n"),
  )
  const storageFile = writeSql(
    "06-storage-data.sql",
    [
      "BEGIN;",
      filterCopy("storage.buckets", parseCopy(buckets)),
      filterCopy("storage.objects", parseCopy(objects)),
      "COMMIT;",
      "",
    ].join("\n"),
  )
  const rewriteFile = writeSql(
    "07-urls-and-realtime.sql",
    `
BEGIN;
UPDATE public.profiles
SET avatar_url = replace(avatar_url, '${cloudHost}', '${publicUrl}')
WHERE avatar_url LIKE '%ryovcwvpeekcequwbpqn.supabase.co%';
UPDATE public.boards
SET logo_url = replace(logo_url, '${cloudHost}', '${publicUrl}')
WHERE logo_url LIKE '%ryovcwvpeekcequwbpqn.supabase.co%';
UPDATE public.app_notifications
SET image_src = replace(image_src, '${cloudHost}', '${publicUrl}')
WHERE image_src LIKE '%ryovcwvpeekcequwbpqn.supabase.co%';
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'app_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.app_notifications;
  END IF;
END $$;
COMMIT;
`,
  )

  if (!fromStorage) {
    console.log("Applying public schema")
    dockerPsql("postgres", preFile)
    console.log("Applying auth users and identities")
    dockerPsql("supabase_auth_admin", authFile)
    console.log("Applying public data")
    dockerPsql("postgres", dataFile)
    console.log("Applying constraints, policies, grants")
    dockerPsql("postgres", postFile)
  }
  console.log("Applying storage policies")
  dockerPsql("supabase_admin", policyFile)
  console.log("Applying storage metadata")
  dockerPsql("supabase_admin", storageFile)
  console.log(
    "Rewriting stored Supabase URLs and enabling notification realtime",
  )
  dockerPsql("postgres", rewriteFile)
  console.log("Copying storage objects")
  return publicUrl
}

const publicUrl = main()
await restoreFiles(publicUrl)
console.log("Restore finished")
