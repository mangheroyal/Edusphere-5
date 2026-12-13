import { createHash, randomBytes, scrypt } from 'node:crypto'
import { cookies } from 'next/headers'
import { and, eq, gt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { portalAccounts, portalAuthSessions } from '@/lib/db/schema'

export const PORTAL_COOKIE = 'edu_portal_session'
export const PORTAL_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7

export function hashSessionToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const derived = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error)
      else resolve(key as Buffer)
    })
  })
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}

export async function getPortalSession() {
  const token = (await cookies()).get(PORTAL_COOKIE)?.value
  if (!token) return null

  const [session] = await db
    .select()
    .from(portalAuthSessions)
    .where(and(
      eq(portalAuthSessions.tokenHash, hashSessionToken(token)),
      gt(portalAuthSessions.expiresAt, new Date()),
    ))
    .limit(1)

  if (!session) return null

  const [account] = await db
    .select({
      id: portalAccounts.id,
      loginId: portalAccounts.loginId,
      displayName: portalAccounts.displayName,
      role: portalAccounts.role,
      schoolId: portalAccounts.schoolId,
      managerLoginId: portalAccounts.managerLoginId,
      active: portalAccounts.active,
      mustChangePassword: portalAccounts.mustChangePassword,
    })
    .from(portalAccounts)
    .where(and(
      sql`${portalAccounts.id}::text = ${session.accountId}`,
      eq(portalAccounts.active, true),
    ))
    .limit(1)

  if (!account) return null
  return { session, account }
}
