import 'server-only'

import Stripe from 'stripe'

let stripeClient: Stripe | undefined

export function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) throw new Error('Stripe is not configured on the server.')
  if (!stripeClient) stripeClient = new Stripe(secretKey)
  return stripeClient
}

export function stripeIsLiveMode() {
  const secretKey = process.env.STRIPE_SECRET_KEY
  if (!secretKey) throw new Error('Stripe is not configured on the server.')
  return secretKey.startsWith('sk_live_')
}
