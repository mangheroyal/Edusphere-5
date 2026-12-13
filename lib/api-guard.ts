import { NextResponse } from 'next/server'

type Handler = (request: Request) => Promise<Response> | Response

// Guarantees every API response has a JSON body, so the client never hits
// "Unexpected end of JSON input" when a database or runtime error occurs.
export function guard(handler: Handler): Handler {
  return async (request) => {
    try {
      return await handler(request)
    } catch (error) {
      console.error('[portal-api] unhandled error:', error)
      return NextResponse.json(
        { error: 'The server could not complete this request. Please try again in a moment.' },
        { status: 500, headers: { 'Cache-Control': 'no-store' } },
      )
    }
  }
}
