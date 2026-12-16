import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { guard } from '@/lib/api-guard'
import { markCheckoutFailed, reconcilePaidCheckout } from '@/lib/portal-stripe-payments'
import { getStripe, stripeIsLiveMode } from '@/lib/stripe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function handlePOST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  if (!webhookSecret) {
    return NextResponse.json({ error: 'Stripe webhook signing secret is not configured.' }, { status: 503 })
  }

  const stripe = getStripe()
  const signature = request.headers.get('stripe-signature')
  if (!signature) return NextResponse.json({ error: 'Missing Stripe signature.' }, { status: 400 })

  let event: Stripe.Event
  try {
    const rawBody = await request.text()
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch {
    return NextResponse.json({ error: 'Invalid Stripe webhook signature or payload.' }, { status: 400 })
  }

  if (event.livemode !== stripeIsLiveMode()) {
    return NextResponse.json({ error: 'Stripe event mode does not match this environment.' }, { status: 400 })
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const eventSession = event.data.object as Stripe.Checkout.Session
    const session = await stripe.checkout.sessions.retrieve(eventSession.id, { expand: ['payment_intent'] })
    await reconcilePaidCheckout(session)
  } else if (event.type === 'checkout.session.async_payment_failed' || event.type === 'checkout.session.expired') {
    const eventSession = event.data.object as Stripe.Checkout.Session
    const session = await stripe.checkout.sessions.retrieve(eventSession.id)
    await markCheckoutFailed(session, event.type === 'checkout.session.expired' ? 'expired' : 'failed')
  }

  return NextResponse.json({ received: true })
}

export const POST = guard(handlePOST)
