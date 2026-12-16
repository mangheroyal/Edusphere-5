import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { portalSchoolData, portalSchools } from '@/lib/db/schema'
import { getPortalSession } from '@/lib/portal-auth'
import { guard } from '@/lib/api-guard'
import { markCheckoutFailed, reconcilePaidCheckout, type PortalPaymentAttempt } from '@/lib/portal-stripe-payments'
import { getStripe } from '@/lib/stripe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function sameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    const requestOrigin = new URL(request.url).origin
    const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim()
    const protocol = (request.headers.get('x-forwarded-proto') || new URL(request.url).protocol.replace(':', '')).split(',')[0].trim()
    const forwardedOrigin = host ? new URL(`${protocol}://${host}`).origin : ''
    return new URL(origin).origin === requestOrigin || new URL(origin).origin === forwardedOrigin
  } catch { return false }
}

async function handlePOST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403 })
  const current = await getPortalSession()
  const account = current?.account
  if (!account || account.mustChangePassword || account.role !== 'student' || !account.schoolId) {
    return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
  }

  const [school] = await db.select({ status: portalSchools.status }).from(portalSchools).where(eq(portalSchools.schoolId, account.schoolId)).limit(1)
  if (school?.status !== 'approved') return NextResponse.json({ error: 'School access is unavailable.' }, { status: 403 })

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const sessionId = body && !Array.isArray(body) && typeof body.sessionId === 'string' ? body.sessionId : ''
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId) || sessionId.length > 255) {
    return NextResponse.json({ error: 'Invalid Checkout session.' }, { status: 400 })
  }

  const session = await getStripe().checkout.sessions.retrieve(sessionId, { expand: ['payment_intent'] })
  if (session.metadata?.schoolId !== account.schoolId || !session.metadata?.paymentOperationId) {
    return NextResponse.json({ error: 'Checkout session not found.' }, { status: 404 })
  }

  const [row] = await db.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, account.schoolId)).limit(1)
  const data = row?.data ?? {}
  const rawServices = data.services && typeof data.services === 'object' ? data.services as Record<string, unknown> : {}
  const attempts = Array.isArray(rawServices.payments) ? rawServices.payments as PortalPaymentAttempt[] : []
  const attempt = attempts.find(payment => payment.id === session.metadata?.paymentOperationId)
  if (!attempt || attempt.studentAdm !== account.loginId || (attempt.checkoutSessionId && attempt.checkoutSessionId !== session.id)) {
    return NextResponse.json({ error: 'Checkout session not found.' }, { status: 404 })
  }

  if (session.status === 'expired') {
    await markCheckoutFailed(session, 'expired')
    return NextResponse.json({ status: 'expired' }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (session.payment_status === 'paid') {
    const status = await reconcilePaidCheckout(session)
    if (status === 'ignored') return NextResponse.json({ error: 'Checkout session not found.' }, { status: 404 })
    return NextResponse.json({ status }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (attempt.status === 'failed' || attempt.status === 'refunded' || attempt.status === 'expired') {
    return NextResponse.json({ status: attempt.status }, { headers: { 'Cache-Control': 'no-store' } })
  }
  return NextResponse.json({ status: 'pending' }, { headers: { 'Cache-Control': 'no-store' } })
}

export const POST = guard(handlePOST)
