import { guard } from '@/lib/api-guard'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { portalAccounts, portalAuthAttempts, portalAuthSessions, portalSchools } from '@/lib/db/schema'
import { getPortalSession, hashPassword, hashSessionToken, PORTAL_COOKIE, PORTAL_SESSION_TTL_SECONDS } from '@/lib/portal-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const adminRoles = ['super_admin', 'main_admin', 'sub_admin'] as const
const scryptAsync = (password: string, salt: Buffer) => new Promise<Buffer>((resolve, reject) => {
  scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
    if (error) reject(error)
    else resolve(key as Buffer)
  })
})

async function verifyPassword(password: string, storedHash: string) {
  const [scheme, saltHex, digestHex, extra] = storedHash.split('$')
  if (scheme !== 'scrypt' || extra !== undefined || !/^[a-f0-9]{32}$/i.test(saltHex ?? '') || !/^[a-f0-9]{128}$/i.test(digestHex ?? '')) return false

  try {
    const expected = Buffer.from(digestHex, 'hex')
    const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'))
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

function safeAccount(account: {
  id: string
  loginId: string
  displayName: string
  role: string
  schoolId: string | null
  mustChangePassword: boolean
}) {
  return {
    id: account.id,
    loginId: account.loginId,
    displayName: account.displayName,
    role: account.role,
    schoolId: account.schoolId,
    mustChangePassword: account.mustChangePassword,
  }
}

async function handleGET() {
  const current = await getPortalSession()
  if (!current) return NextResponse.json({ account: null }, { status: 401, headers: { 'Cache-Control': 'no-store' } })

  return NextResponse.json({ account: safeAccount(current.account) }, {
    headers: { 'Cache-Control': 'no-store' },
  })
}

async function handlePOST(request: Request) {
  let body: { action?: string; loginId?: string; password?: string; currentPassword?: string; schoolId?: string; accountType?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  if (body.action === 'change-password') {
    const current = await getPortalSession()
    const newPassword = body.password
    if (!current) return NextResponse.json({ error: 'Sign in again before changing your password.' }, { status: 401 })
    if (typeof body.currentPassword === 'string' || !current.account.mustChangePassword) {
      if (typeof body.currentPassword !== 'string' || !body.currentPassword) {
        return NextResponse.json({ error: 'Enter your current password.' }, { status: 400 })
      }
      const [acctRow] = await db
        .select({ passwordHash: portalAccounts.passwordHash })
        .from(portalAccounts)
        .where(eq(portalAccounts.id, current.account.id))
        .limit(1)
      const ok = acctRow ? await verifyPassword(body.currentPassword, acctRow.passwordHash) : false
      if (!ok) return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 })
    }
    if (typeof newPassword !== 'string' || newPassword.length < 4 || newPassword.length > 256) {
      return NextResponse.json({ error: 'Use a password between 4 and 256 characters.' }, { status: 400 })
    }
    await db.update(portalAccounts).set({
      passwordHash: await hashPassword(newPassword),
      mustChangePassword: false,
      updatedAt: new Date(),
    }).where(eq(portalAccounts.id, current.account.id))
    await db.delete(portalAuthSessions).where(and(
      eq(portalAuthSessions.accountId, current.account.id),
      sql`${portalAuthSessions.tokenHash} <> ${current.session.tokenHash}`,
    ))
    return NextResponse.json({ changed: true }, { headers: { 'Cache-Control': 'no-store' } })
  }

  if (body.action === 'logout') {
    const current = await getPortalSession()
    if (current) {
      await db.delete(portalAuthSessions).where(eq(portalAuthSessions.tokenHash, current.session.tokenHash))
    }
    const response = NextResponse.json({ signedOut: true })
    const secureCookie = new URL(request.url).protocol === 'https:'
    response.cookies.set(PORTAL_COOKIE, '', { httpOnly: true, secure: secureCookie, sameSite: secureCookie ? 'none' : 'lax', path: '/', maxAge: 0 })
    return response
  }

  const loginId = body.loginId?.trim().slice(0, 120)
  const password = body.password
  const schoolId = body.schoolId?.trim().toLowerCase().slice(0, 120)
  const accountType = body.accountType
  if (!loginId || typeof password !== 'string' || password.length < 1 || password.length > 256) {
    return NextResponse.json({ error: 'Enter a valid login ID and password.' }, { status: 400 })
  }

  const adminLogin = accountType === 'admin'
  if (!adminLogin && (!schoolId || !['faculty', 'student'].includes(accountType ?? ''))) {
    return NextResponse.json({ error: 'Verify your school and choose an account type.' }, { status: 400 })
  }

  const attemptKey = createHash('sha256')
    .update(`${adminLogin ? 'admin' : schoolId}|${loginId.toLowerCase()}`)
    .digest('hex')
  const [attempt] = await db.select().from(portalAuthAttempts)
    .where(eq(portalAuthAttempts.attemptKey, attemptKey)).limit(1)
  if (attempt?.lockedUntil && attempt.lockedUntil > new Date()) {
    return NextResponse.json({ error: 'Too many sign-in attempts. Try again later.' }, { status: 429, headers: { 'Retry-After': '900' } })
  }

  const roleFilter = adminLogin ? [...adminRoles] : accountType === 'student' ? ['student'] : ['principal', 'teacher', 'librarian', 'accountant']
  const conditions = [
    sql`lower(${portalAccounts.loginId}) = lower(${loginId})`,
    eq(portalAccounts.active, true),
    inArray(portalAccounts.role, roleFilter),
    adminLogin ? isNull(portalAccounts.schoolId) : eq(portalAccounts.schoolId, schoolId!),
  ]
  const [account] = await db.select().from(portalAccounts).where(and(...conditions)).limit(1)

  if (!account || !(await verifyPassword(password, account.passwordHash))) {
    await db.insert(portalAuthAttempts).values({ attemptKey, attempts: 1, windowStartedAt: new Date(), lockedUntil: null })
      .onConflictDoUpdate({
        target: portalAuthAttempts.attemptKey,
        set: {
          attempts: sql`CASE WHEN ${portalAuthAttempts.windowStartedAt} < NOW() - INTERVAL '15 minutes' THEN 1 ELSE ${portalAuthAttempts.attempts} + 1 END`,
          windowStartedAt: sql`CASE WHEN ${portalAuthAttempts.windowStartedAt} < NOW() - INTERVAL '15 minutes' THEN NOW() ELSE ${portalAuthAttempts.windowStartedAt} END`,
          lockedUntil: sql`CASE WHEN (CASE WHEN ${portalAuthAttempts.windowStartedAt} < NOW() - INTERVAL '15 minutes' THEN 1 ELSE ${portalAuthAttempts.attempts} + 1 END) >= 8 THEN NOW() + INTERVAL '15 minutes' ELSE ${portalAuthAttempts.lockedUntil} END`,
        },
      })
    const [updatedAttempt] = await db.select().from(portalAuthAttempts)
      .where(eq(portalAuthAttempts.attemptKey, attemptKey)).limit(1)
    if (updatedAttempt?.lockedUntil && updatedAttempt.lockedUntil > new Date()) {
      return NextResponse.json({ error: 'Too many sign-in attempts. Try again later.' }, { status: 429, headers: { 'Retry-After': '900' } })
    }
    return NextResponse.json({ error: 'The login ID or password is incorrect.' }, { status: 401 })
  }

  await db.delete(portalAuthAttempts).where(eq(portalAuthAttempts.attemptKey, attemptKey))

  if (account.schoolId) {
    const [school] = await db.select({ status: portalSchools.status })
      .from(portalSchools)
      .where(eq(portalSchools.schoolId, account.schoolId))
      .limit(1)
    if (!school || school.status !== 'approved') {
      return NextResponse.json({ error: 'This school is not currently approved for portal access.' }, { status: 403 })
    }
  }

  const token = randomBytes(32).toString('base64url')
  const tokenHash = hashSessionToken(token)
  const expiresAt = new Date(Date.now() + PORTAL_SESSION_TTL_SECONDS * 1000)

  await db.insert(portalAuthSessions).values({
    tokenHash,
    accountId: account.id,
    schoolId: account.schoolId ?? '',
    role: account.role,
    profileId: account.loginId,
    displayName: account.displayName,
    expiresAt,
  })

  const response = NextResponse.json({ account: safeAccount(account) }, { headers: { 'Cache-Control': 'no-store' } })
  const secureCookie = new URL(request.url).protocol === 'https:'
  response.cookies.set(PORTAL_COOKIE, token, {
    httpOnly: true,
    secure: secureCookie,
    sameSite: secureCookie ? 'none' : 'lax',
    path: '/',
    maxAge: PORTAL_SESSION_TTL_SECONDS,
  })
  return response
}
export const GET = guard(handleGET)
export const POST = guard(handlePOST)
