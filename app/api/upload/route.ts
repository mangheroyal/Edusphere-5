import { guard } from '@/lib/api-guard'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

const MAX_IMAGE_SIZE = 1_500_000
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

// MOCKED — in-memory blob store replacing @vercel/blob (data lost on container sleep)
type MockBlobEntry = { data: Uint8Array; contentType: string }
type BlobGlobal = typeof globalThis & { __mockBlobStore?: Map<string, MockBlobEntry> }
const blobStore = (globalThis as BlobGlobal).__mockBlobStore ?? new Map<string, MockBlobEntry>()
;(globalThis as BlobGlobal).__mockBlobStore = blobStore

async function handleGET(request: Request) {
  const pathname = new URL(request.url).searchParams.get('pathname')
  if (!pathname || !pathname.startsWith('school-media/')) {
    return NextResponse.json({ error: 'Image not found.' }, { status: 404 })
  }

  const entry = blobStore.get(pathname)
  if (!entry) return new NextResponse('Image not found.', { status: 404 })
  return new NextResponse(Buffer.from(entry.data), {
    headers: {
      'Content-Type': entry.contentType ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

async function handlePOST(request: Request) {
  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid upload form.' }, { status: 400 })
  }

  const file = formData.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Choose an image to upload.' }, { status: 400 })
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type) || file.size === 0 || file.size > MAX_IMAGE_SIZE) {
    return NextResponse.json(
      { error: 'Use a JPEG, PNG, WebP, or GIF image smaller than 1.5 MB.' },
      { status: 400 },
    )
  }

  const pathname = `school-media/${crypto.randomUUID()}`
  const bytes = new Uint8Array(await file.arrayBuffer())
  blobStore.set(pathname, { data: bytes, contentType: file.type })
  const url = `/api/upload?pathname=${encodeURIComponent(pathname)}`
  return NextResponse.json({ url })
}
export const GET = guard(handleGET)
export const POST = guard(handlePOST)
