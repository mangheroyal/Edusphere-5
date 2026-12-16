import { randomUUID } from 'node:crypto'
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

class CheckoutError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

function servicesFrom(value: unknown) {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return {
    ...data,
    fees: Array.isArray(data.fees) ? data.fees as { id: string; studentAdm: string; month: string; label: string; amount: number; paid: boolean }[] : [],
    payments: Array.isArray(data.payments) ? data.payments as PortalPaymentAttempt[] : [],
  }
}

function sameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    const requestOrigin = new URL(request.url).origin
    const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim()
    const protocol = (request.headers.get('x-forwarded-proto') || new URL(request.url).protocol.replace(':', '')).split(',')[0].trim()
    const forwardedOrigin = host ? new URL(`${protocol}://${host}`).origin : ''
    return new URL(origin).origin === requestOrigin || new URL(origin).origin === forwardedOrigin
  } catch {
    return false
  }
}

function appOrigin(request: Request) {
  const configured = process.env.NEXT_PUBLIC_APP_URL
  if (configured) return new URL(configured).origin
  const deploymentHost = process.env.VERCEL_URL
  if (deploymentHost) return new URL(deploymentHost.startsWith('http') ? deploymentHost : `https://${deploymentHost}`).origin
  const requestUrl = new URL(request.url)
  if (requestUrl.hostname === 'localhost' || requestUrl.hostname === '127.0.0.1') return requestUrl.origin
  return requestUrl.origin
}

async function handlePOST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403 })

  const current = await getPortalSession()
  const account = current?.account
  if (!account || account.mustChangePassword || account.role !== 'student' || !account.schoolId) {
    return NextResponse.json({ error: 'Only an active student account can start checkout.' }, { status: 403 })
  }

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const rawIds = body && !Array.isArray(body) && Array.isArray(body.feeIds) ? body.feeIds : null
  if (!rawIds || rawIds.length < 1 || rawIds.length > 50 || rawIds.some(id => typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id))) {
    return NextResponse.json({ error: 'Choose between 1 and 50 valid fee items.' }, { status: 400 })
  }
  const feeIds = [...new Set(rawIds as string[])].sort()
  if (feeIds.length !== rawIds.length) return NextResponse.json({ error: 'Duplicate fee items are not allowed.' }, { status: 400 })

  const [school] = await db.select({ status: portalSchools.status }).from(portalSchools).where(eq(portalSchools.schoolId, account.schoolId)).limit(1)
  if (school?.status !== 'approved') return NextResponse.json({ error: 'School access is unavailable.' }, { status: 403 })

  const prepared = await db.transaction(async tx => {
    await tx.insert(portalSchoolData).values({ schoolId: account.schoolId!, data: {} }).onConflictDoNothing()
    const [row] = await tx.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, account.schoolId!)).for('update').limit(1)
    const data = row.data
    const services = servicesFrom(data.services)
    const selectedFees = services.fees.filter(fee => feeIds.includes(fee.id) && fee.studentAdm === account.loginId && !fee.paid)
    if (selectedFees.length !== feeIds.length) throw new CheckoutError('One or more selected fees are no longer due. Refresh the fee list and try again.', 409)

    const activeAttempts = services.payments.filter(payment => ['creating', 'open', 'refund_pending'].includes(payment.status))
    const matchingAttempt = activeAttempts.find(payment => payment.studentAdm === account.loginId && payment.feeIds.length === feeIds.length && payment.feeIds.every((id, index) => id === feeIds[index]))
    if (matchingAttempt?.status === 'open' && matchingAttempt.checkoutUrl) {
      return { attempt: matchingAttempt, fees: selectedFees, reuse: true as const }
    }
    if (matchingAttempt?.status === 'refund_pending') throw new CheckoutError('A previous payment is being reconciled. Try again after Stripe confirms its refund.', 409)
    if (activeAttempts.some(payment => payment.studentAdm === account.loginId && payment.id !== matchingAttempt?.id)) {
      throw new CheckoutError('Another checkout is already open for your account. Finish or close it before starting another.', 409)
    }
    if (matchingAttempt?.status === 'creating') return { attempt: matchingAttempt, fees: selectedFees, reuse: false as const }

    if (selectedFees.some(fee => !Number.isSafeInteger(fee.amount) || fee.amount < 1)) {
      throw new CheckoutError('One or more fee amounts are invalid. Contact the school accountant.', 400)
    }
    const totalRupees = selectedFees.reduce((sum, fee) => sum + fee.amount, 0)
    if (!Number.isSafeInteger(totalRupees) || totalRupees < 1 || totalRupees > 999_999) {
      throw new CheckoutError('The total due is outside Stripe’s supported INR payment range.', 400)
    }
    const attempt: PortalPaymentAttempt = {
      id: randomUUID(),
      studentAdm: account.loginId,
      feeIds,
      amountPaise: totalRupees * 100,
      status: 'creating',
      createdAt: new Date().toISOString(),
    }
    services.payments.push(attempt)
    if (services.payments.length > 5000) {
      services.payments = services.payments.filter(payment => payment.status === 'creating' || payment.status === 'open' || payment.createdAt > new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()).slice(-5000)
    }
    await tx.update(portalSchoolData).set({ data: { ...data, services }, updatedAt: new Date() }).where(eq(portalSchoolData.schoolId, account.schoolId!))
    return { attempt, fees: selectedFees, reuse: false as const }
  })

  if (prepared.reuse && prepared.attempt.checkoutSessionId) {
    const existingSession = await getStripe().checkout.sessions.retrieve(prepared.attempt.checkoutSessionId, { expand: ['payment_intent'] })
    if (existingSession.status === 'expired') {
      await markCheckoutFailed(existingSession, 'expired')
      return NextResponse.json({ error: 'This checkout expired. Click again to start a new one.' }, { status: 409 })
    }
    if (existingSession.status === 'complete' && existingSession.payment_status === 'paid') {
      const status = await reconcilePaidCheckout(existingSession)
      return NextResponse.json({ status }, { headers: { 'Cache-Control': 'no-store' } })
    }
    if (existingSession.status !== 'open' || !existingSession.url) {
      return NextResponse.json({ status: 'pending' }, { headers: { 'Cache-Control': 'no-store' } })
    }
    return NextResponse.json({ url: existingSession.url, status: 'open' }, { headers: { 'Cache-Control': 'no-store' } })
  }

  if (prepared.attempt.status === 'creating' && prepared.attempt.checkoutSessionId && prepared.attempt.checkoutUrl) {
    return NextResponse.json({ url: prepared.attempt.checkoutUrl, status: 'open' }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const totalPaise = prepared.attempt.amountPaise
  const origin = appOrigin(request)
  const session = await getStripe().checkout.sessions.create({
    mode: 'payment',
    line_items: [{
      price_data: {
        currency: 'inr',
        product_data: { name: 'School fees', description: `${prepared.attempt.feeIds.length} fee item${prepared.attempt.feeIds.length === 1 ? '' : 's'}` },
        unit_amount: totalPaise,
      },
      quantity: 1,
    }],
    client_reference_id: prepared.attempt.id,
    metadata: { paymentOperationId: prepared.attempt.id, schoolId: account.schoolId },
    payment_intent_data: { metadata: { paymentOperationId: prepared.attempt.id, schoolId: account.schoolId } },
    success_url: `${origin}/portal.html?checkout_session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/portal.html?payment=cancelled&operation_id=${prepared.attempt.id}`,
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
  }, { idempotencyKey: `edusphere-student-checkout-${prepared.attempt.id}` })

  if (!session.url || session.status !== 'open') {
    throw new CheckoutError('Stripe did not return an active Checkout page. Please try again.', 502)
  }

  const recordedStatus = await db.transaction(async tx => {
    const [row] = await tx.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, account.schoolId!)).for('update').limit(1)
    if (!row) throw new CheckoutError('School fee data was not found.', 409)
    const data = row.data
    const services = servicesFrom(data.services)
    const attempt = services.payments.find(payment => payment.id === prepared.attempt.id)
    if (!attempt) throw new CheckoutError('Checkout operation was not found.', 409)
    attempt.checkoutSessionId = session.id
    attempt.checkoutUrl = session.url!
    if (attempt.status === 'creating') attempt.status = 'open'
    await tx.update(portalSchoolData).set({ data: { ...data, services }, updatedAt: new Date() }).where(eq(portalSchoolData.schoolId, account.schoolId!))
    return attempt.status
  })

  if (['paid', 'refunded', 'failed', 'expired'].includes(recordedStatus)) {
    return NextResponse.json({ status: recordedStatus }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (recordedStatus === 'refund_pending') {
    return NextResponse.json({ status: 'pending' }, { headers: { 'Cache-Control': 'no-store' } })
  }
  return NextResponse.json({ url: session.url, status: 'open' }, { headers: { 'Cache-Control': 'no-store' } })
}

export const POST = guard(async request => {
  try {
    return await handlePOST(request)
  } catch (error) {
    if (error instanceof CheckoutError) return NextResponse.json({ error: error.message }, { status: error.status })
    throw error
  }
})
