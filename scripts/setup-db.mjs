import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import pg from 'pg'

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!connectionString) throw new Error('DATABASE_URL is not set')

const pool = new pg.Pool({ connectionString })

const statements = [
  `CREATE TABLE IF NOT EXISTS portal_accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    login_id text NOT NULL,
    display_name text NOT NULL,
    role text NOT NULL,
    school_id text,
    manager_login_id text,
    created_by_login text,
    password_hash text NOT NULL,
    active boolean NOT NULL,
    must_change_password boolean NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS portal_accounts_scope_login_idx
    ON portal_accounts ((coalesce(school_id, '')), (lower(login_id)))`,
  `CREATE TABLE IF NOT EXISTS portal_auth_sessions (
    token_hash text PRIMARY KEY,
    school_id text NOT NULL,
    account_id text NOT NULL,
    role text NOT NULL,
    profile_id text NOT NULL,
    display_name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS portal_schools (
    school_id text PRIMARY KEY,
    school_name text NOT NULL,
    address text NOT NULL,
    phone text NOT NULL,
    email text NOT NULL,
    principal_name text,
    principal_login_id text,
    status text NOT NULL,
    requested_by_login text NOT NULL,
    requested_by_role text NOT NULL,
    approved_by_login text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS portal_school_data (
    school_id text PRIMARY KEY,
    data jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS portal_auth_attempts (
    attempt_key text PRIMARY KEY,
    attempts integer NOT NULL,
    window_started_at timestamptz NOT NULL,
    locked_until timestamptz
  )`,
  `CREATE TABLE IF NOT EXISTS portal_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id text NOT NULL,
    class_id text NOT NULL,
    subject_code text NOT NULL,
    subject_name text NOT NULL,
    title text NOT NULL,
    description text NOT NULL DEFAULT '',
    due_date text NOT NULL,
    max_marks integer,
    attachment_url text,
    teacher_login_id text NOT NULL,
    teacher_name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS portal_assignments_school_class_idx ON portal_assignments (school_id, class_id)`,
  `CREATE TABLE IF NOT EXISTS portal_files (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id text NOT NULL,
    name text NOT NULL,
    content_type text NOT NULL,
    size integer NOT NULL,
    data bytea NOT NULL,
    uploaded_by text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS portal_files_school_idx ON portal_files (school_id)`,
]

function hashPassword(password) {
  const salt = randomBytes(16)
  const derived = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}

try {
  for (const statement of statements) await pool.query(statement)

  const { rows } = await pool.query(`SELECT 1 FROM portal_accounts WHERE role = 'super_admin' LIMIT 1`)
  if (rows.length === 0) {
    await pool.query(
      `INSERT INTO portal_accounts (id, login_id, display_name, role, school_id, password_hash, active, must_change_password, created_by_login)
       VALUES ($1, 'sup', 'Super Admin', 'super_admin', NULL, $2, true, false, 'setup')`,
      [randomUUID(), hashPassword('99882')],
    )
    console.log('Seeded super admin: loginId=sup')
  }
  console.log('Database ready.')
} finally {
  await pool.end()
}
