import 'server-only'

import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type Stripe from 'stripe'
import { db } from '@/lib/db'
import { portalSchoolData } from '@/lib/db/schema'
import { getStripe, stripeIsLiveMode } from '@/lib/stripe'

export type PortalPaymentAttempt = {
  id: string
  studentAdm: string
  feeIds: string[]
  amountPaise: number
  status: 'creating' | 'open' | 'paid' | 'failed' | 'expired' | 'refund_pending' | 'refunded'
  checkoutSessionId?: string
  checkoutUrl?: string
  paymentIntentId?: string
  refundId?: string
  createdAt: string
  paidAt?: string
  receiptNo?: string
}

type PortalFee = {
  id: string
  studentAdm: string
  month: string
  label: string
  amount: number
  paid: boolean
  paidAt?: string
  paidBy?: string
  receiptNo?: string
  issueId?: string
  category?: string
  baseFeeClassId?: string
  baseFeeKey?: string
}

type PortalServices = {
  issues: Record<string, unknown>[]
  fees: PortalFee[]
  baseFees: Record<string, unknown>
  payments: PortalPaymentAttempt[]
  [key: string]: unknown
}

function parseServices(value: unknown): PortalServices {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return {
    ...source,
    issues: Array.isArray(source.issues) ? source.issues as Record<string, unknown>[] : [],
    fees: Array.isArray(source.fees) ? source.fees as PortalFee[] : [],
    baseFees: source.baseFees && typeof source.baseFees === 'object' ? source.baseFees as Record<string, unknown> : {},
    payments: Array.isArray(source.payments) ? source.payments as PortalPaymentAttempt[] : [],
  }
}

function requirePaymentMode(session: Stripe.Checkout.Session) {
  if (session.livemode !== stripeIsLiveMode()) {
    throw new Error('The Stripe payment mode does not match this environment.')
  }
}

export async function reconcilePaidCheckout(session: Stripe.Checkout.Session) {
  if (session.status !== 'complete' || session.payment_status !== 'paid') return 'pending' as const
  requirePaymentMode(session)

  const operationId = session.metadata?.paymentOperationId
  const schoolId = session.metadata?.schoolId
  if (!operationId || !/^[0-9a-f-]{36}$/i.test(operationId) || !schoolId) return 'ignored' as const
  if (session.mode !== 'payment' || session.currency !== 'inr' || !Number.isSafeInteger(session.amount_total) || session.amount_total === null) {
    throw new Error('Stripe returned an invalid amount or currency for this fee payment.')
  }

  const paymentIntentId = typeof session.payment_intent === 'string'
    ? session.payment_intent
    : session.payment_intent?.id
  const result = await db.transaction(async tx => {
    const [row] = await tx.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, schoolId)).for('update').limit(1)
    if (!row) return { status: 'ignored' as const }

    const data = row.data
    const services = parseServices(data.services)
    const attempt = services.payments.find(payment => payment.id === operationId)
    if (!attempt || (attempt.checkoutSessionId && attempt.checkoutSessionId !== session.id) || session.client_reference_id !== attempt.id) return { status: 'ignored' as const }
    if (attempt.status === 'paid' || attempt.status === 'refunded' || attempt.status === 'failed' || attempt.status === 'expired') {
      return { status: attempt.status as 'paid' | 'refunded' | 'failed' | 'expired' }
    }
    if (attempt.amountPaise !== session.amount_total || !attempt.studentAdm || !attempt.feeIds.length) {
      throw new Error('Stripe payment details do not match the pending fee operation.')
    }
    if (attempt.status === 'refund_pending') {
      if (!attempt.paymentIntentId) throw new Error('The pending refund is missing its Stripe payment reference.')
      return { status: 'refund_pending' as const, operationId: attempt.id, paymentIntentId: attempt.paymentIntentId }
    }

    attempt.checkoutSessionId = session.id
    if (attempt.status === 'creating') attempt.status = 'open'
    const matchingFees = services.fees.filter(fee => attempt.feeIds.includes(fee.id) && fee.studentAdm === attempt.studentAdm)
    const allFeesPresent = matchingFees.length === attempt.feeIds.length
    const matchingTotalPaise = matchingFees.reduce((sum, fee) => sum + (Number.isSafeInteger(fee.amount) ? fee.amount * 100 : Number.NaN), 0)
    const allFeesMatchAmount = allFeesPresent && Number.isSafeInteger(matchingTotalPaise) && matchingTotalPaise === attempt.amountPaise
    const allFeesUnpaid = allFeesPresent && matchingFees.every(fee => !fee.paid)

    if (allFeesMatchAmount && allFeesUnpaid) {
      const paidAt = new Date().toISOString()
      const receiptNo = `RC-${paidAt.slice(0, 10).replace(/-/g, '')}-${randomUUID().slice(0, 6).toUpperCase()}`
      for (const fee of matchingFees) {
        fee.paid = true
        fee.paidAt = paidAt
        fee.paidBy = 'Stripe'
        fee.receiptNo = receiptNo
      }
      attempt.status = 'paid'
      attempt.paidAt = paidAt
      attempt.receiptNo = receiptNo
      await tx.update(portalSchoolData).set({ data: { ...data, services }, updatedAt: new Date() }).where(eq(portalSchoolData.schoolId, schoolId))
      return { status: 'paid' as const }
    }

    if (!paymentIntentId) throw new Error('Stripe did not provide a payment reference for the refund.')
    attempt.status = 'refund_pending'
    attempt.paymentIntentId = paymentIntentId
    await tx.update(portalSchoolData).set({ data: { ...data, services }, updatedAt: new Date() }).where(eq(portalSchoolData.schoolId, schoolId))
    return { status: 'refund_pending' as const, operationId: attempt.id, paymentIntentId }
  })

  if (result.status !== 'refund_pending') return result.status

  const refund = await getStripe().refunds.create(
    { payment_intent: result.paymentIntentId, reason: 'duplicate' },
    { idempotencyKey: `edusphere-fee-refund-${result.operationId}` },
  )

  await db.transaction(async tx => {
    const [row] = await tx.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, schoolId)).for('update').limit(1)
    if (!row) throw new Error('School fee data was not found while recording the refund.')
    const data = row.data
    const services = parseServices(data.services)
    const attempt = services.payments.find(payment => payment.id === result.operationId)
    if (!attempt) throw new Error('Fee payment operation was not found while recording the refund.')
    attempt.status = 'refunded'
    attempt.refundId = refund.id
    await tx.update(portalSchoolData).set({ data: { ...data, services }, updatedAt: new Date() }).where(eq(portalSchoolData.schoolId, schoolId))
  })

  return 'refunded' as const
}

export async function markCheckoutFailed(session: Stripe.Checkout.Session, status: 'failed' | 'expired') {
  const operationId = session.metadata?.paymentOperationId
  const schoolId = session.metadata?.schoolId
  if (!operationId || !schoolId) return

  await db.transaction(async tx => {
    const [row] = await tx.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, schoolId)).for('update').limit(1)
    if (!row) return
    const data = row.data
    const services = parseServices(data.services)
    const attempt = services.payments.find(payment => payment.id === operationId)
    if (!attempt || (attempt.checkoutSessionId && attempt.checkoutSessionId !== session.id) || session.client_reference_id !== attempt.id) return
    if (attempt.status !== 'creating' && attempt.status !== 'open') return
    attempt.checkoutSessionId = session.id
    attempt.status = status
    await tx.update(portalSchoolData).set({ data: { ...data, services }, updatedAt: new Date() }).where(eq(portalSchoolData.schoolId, schoolId))
  })
}
