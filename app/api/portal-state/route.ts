import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json({ error: 'This legacy endpoint is disabled.' }, { status: 410 })
}

export function PUT() {
  return NextResponse.json({ error: 'This legacy endpoint is disabled.' }, { status: 410 })
}
