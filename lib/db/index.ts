import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { mockDb, mockPool } from './mock-db'

type PortalGlobal = typeof globalThis & {
  portalDbPool?: Pool
  portalDbWarned?: boolean
}
const runtimeGlobal = globalThis as PortalGlobal

let pool: Pool
let db: ReturnType<typeof drizzle>

const databaseUrl = process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? process.env.POSTGRES_PRISMA_URL

if (databaseUrl) {
  try {
    pool =
      runtimeGlobal.portalDbPool ??
      new Pool({
        connectionString: databaseUrl,
        max: 10,
      })
    if (process.env.NODE_ENV !== 'production') runtimeGlobal.portalDbPool = pool
    db = drizzle(pool)
  } catch {
    if (!runtimeGlobal.portalDbWarned) {
      console.warn('[AI Studio] Database connection failed — using in-memory mock database')
      runtimeGlobal.portalDbWarned = true
    }
    pool = mockPool as unknown as Pool
    db = mockDb as unknown as ReturnType<typeof drizzle>
  }
} else {
  if (!runtimeGlobal.portalDbWarned) {
    console.warn('[AI Studio] DATABASE_URL not set — using seeded in-memory mock database')
    runtimeGlobal.portalDbWarned = true
  }
  pool = mockPool as unknown as Pool
  db = mockDb as unknown as ReturnType<typeof drizzle>
}

export { pool, db }
