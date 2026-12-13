import { guard } from '@/lib/api-guard'
import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { portalAccounts, portalAuthSessions } from '@/lib/db/schema'
import { getPortalSession, hashPassword } from '@/lib/portal-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function handlePOST(request: Request) {
  const current = await getPortalSession()
  if (!current || current.account.mustChangePassword) return NextResponse.json({ error: 'Sign in and change your initial password before creating an account.' }, { status: 401 })

  let body: { loginId?: string; displayName?: string; password?: string; role?: string; managerLoginId?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const loginId = body.loginId?.trim().slice(0, 120)
  const displayName = body.displayName?.trim().slice(0, 160)
  const password = body.password
  const requestedRole = body.role
  let role = ''
  let schoolId: string | null = null
  let managerLoginId: string | null = null

  if (current.account.role === 'principal' && ['teacher', 'student', 'librarian', 'accountant'].includes(requestedRole ?? '')) {
    role = requestedRole!
    schoolId = current.account.schoolId
  } else if (current.account.role === 'super_admin' && ['main_admin', 'sub_admin'].includes(requestedRole ?? '')) {
    role = requestedRole!
    managerLoginId = requestedRole === 'sub_admin' ? body.managerLoginId?.trim().slice(0, 120) ?? null : null
  } else if (current.account.role === 'main_admin' && requestedRole === 'sub_admin') {
    role = 'sub_admin'
    managerLoginId = current.account.loginId
  } else {
    return NextResponse.json({ error: 'Your role is not allowed to create this account.' }, { status: 403 })
  }

  if (!loginId || !displayName || typeof password !== 'string' || password.length < 4 || password.length > 256) {
    return NextResponse.json({ error: 'Enter a login ID, display name, and a password of at least 4 characters.' }, { status: 400 })
  }
  if (current.account.role === 'super_admin' && role === 'sub_admin') {
    const [manager] = managerLoginId ? await db.select({ id: portalAccounts.id }).from(portalAccounts).where(and(
      eq(portalAccounts.loginId, managerLoginId),
      eq(portalAccounts.role, 'main_admin'),
      eq(portalAccounts.active, true),
      isNull(portalAccounts.schoolId),
    )).limit(1) : []
    if (!manager) return NextResponse.json({ error: 'Choose an active main admin for this sub-admin.' }, { status: 400 })
  }

  const [existing] = await db.select({ id: portalAccounts.id }).from(portalAccounts).where(and(
    sql`coalesce(${portalAccounts.schoolId}, '') = coalesce(${schoolId}, '')`,
    sql`lower(${portalAccounts.loginId}) = lower(${loginId})`,
  )).limit(1)
  if (existing) return NextResponse.json({ error: 'That login ID is already in use for this account scope.' }, { status: 409 })

  try {
    await db.insert(portalAccounts).values({
      id: randomUUID(),
      loginId,
      displayName,
      role,
      schoolId,
      managerLoginId,
      createdByLogin: current.account.loginId,
      passwordHash: await hashPassword(password),
      active: true,
      mustChangePassword: true,
    })
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      return NextResponse.json({ error: 'That login ID is already in use for this account scope.' }, { status: 409 })
    }
    throw error
  }

  return NextResponse.json({ created: true, loginId, role }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}

async function getManagedAccount(loginId: string, actor: NonNullable<Awaited<ReturnType<typeof getPortalSession>>>['account']) {
  const scope = actor.role === 'principal' && actor.schoolId
    ? eq(portalAccounts.schoolId, actor.schoolId)
    : isNull(portalAccounts.schoolId)
  const [target] = await db.select().from(portalAccounts).where(and(
    sql`lower(${portalAccounts.loginId}) = lower(${loginId})`,
    scope,
  )).limit(1)
  if (!target || target.id === actor.id) return null

  if (actor.role === 'principal') {
    return target.schoolId === actor.schoolId && ['teacher', 'student', 'librarian', 'accountant'].includes(target.role) ? target : null
  }
  if (actor.role === 'super_admin') {
    return ['main_admin', 'sub_admin'].includes(target.role) ? target : null
  }
  if (actor.role === 'main_admin') {
    return target.role === 'sub_admin' && target.managerLoginId === actor.loginId ? target : null
  }
  return null
}

async function handlePATCH(request: Request) {
  const current = await getPortalSession()
  if (!current || current.account.mustChangePassword) return NextResponse.json({ error: 'Sign in and change your initial password before managing accounts.' }, { status: 401 })
  let body: { loginId?: string; action?: string; displayName?: string; password?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
  const loginId = body.loginId?.trim()
  const target = loginId ? await getManagedAccount(loginId, current.account) : null
  if (!target) return NextResponse.json({ error: 'This account is outside your management scope.' }, { status: 403 })

  if (body.action === 'rename') {
    const displayName = body.displayName?.trim().slice(0, 160)
    if (!displayName) return NextResponse.json({ error: 'Enter a display name.' }, { status: 400 })
    await db.update(portalAccounts).set({ displayName, updatedAt: new Date() }).where(eq(portalAccounts.id, target.id))
    return NextResponse.json({ updated: true })
  }

  if (body.action === 'reset-password') {
    if (typeof body.password !== 'string' || body.password.length < 4 || body.password.length > 256) {
      return NextResponse.json({ error: 'Use a password between 4 and 256 characters.' }, { status: 400 })
    }
    await db.update(portalAccounts).set({ passwordHash: await hashPassword(body.password), mustChangePassword: true, updatedAt: new Date() })
      .where(eq(portalAccounts.id, target.id))
    await db.delete(portalAuthSessions).where(eq(portalAuthSessions.accountId, target.id))
    return NextResponse.json({ updated: true, mustChangePassword: true })
  }

  return NextResponse.json({ error: 'Unsupported account action.' }, { status: 400 })
}

async function handleDELETE(request: Request) {
  const current = await getPortalSession()
  if (!current || current.account.mustChangePassword) return NextResponse.json({ error: 'Sign in and change your initial password before managing accounts.' }, { status: 401 })
  const loginId = new URL(request.url).searchParams.get('loginId')?.trim()
  const target = loginId ? await getManagedAccount(loginId, current.account) : null
  if (!target) return NextResponse.json({ error: 'This account is outside your management scope.' }, { status: 403 })

  await db.update(portalAccounts).set({ active: false, updatedAt: new Date() }).where(eq(portalAccounts.id, target.id))
  await db.delete(portalAuthSessions).where(eq(portalAuthSessions.accountId, target.id))
  return NextResponse.json({ deactivated: true })
}
export const POST = guard(handlePOST)
export const PATCH = guard(handlePATCH)
export const DELETE = guard(handleDELETE)
