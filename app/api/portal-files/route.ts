import { guard } from '@/lib/api-guard'
import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { getPortalSession } from '@/lib/portal-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BYTES = 4_000_000
const ALLOWED: Record<string, string> = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'image/gif': 'image',
  'application/pdf': 'pdf',
}
const UPLOADERS = ['principal', 'teacher', 'librarian', 'accountant']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function handleGET(request: Request) {
  const current = await getPortalSession()
  if (!current?.account.schoolId) return NextResponse.json({ error: 'Sign in to view this file.' }, { status: 401 })
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!UUID.test(id)) return NextResponse.json({ error: 'File not found.' }, { status: 404 })
  const { rows } = await pool.query(
    'SELECT name, content_type, data FROM portal_files WHERE id = $1 AND school_id = $2 LIMIT 1',
    [id, current.account.schoolId],
  )
  const file = rows[0]
  if (!file) return NextResponse.json({ error: 'File not found.' }, { status: 404 })
  const safeName = String(file.name).replace(/[^\w.\- ]+/g, '_')
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      'Content-Type': file.content_type,
      'Content-Disposition': `inline; filename="${safeName}"`,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

async function handlePOST(request: Request) {
  const current = await getPortalSession()
  const account = current?.account
  if (!account?.schoolId || account.mustChangePassword || !UPLOADERS.includes(account.role)) {
    return NextResponse.json({ error: 'Your role cannot upload files.' }, { status: 403 })
  }
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid upload.' }, { status: 400 })
  }
  const file = form.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose a file to upload.' }, { status: 400 })
  const kind = ALLOWED[file.type]
  if (!kind || file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Use a JPEG, PNG, WebP, GIF or PDF file under 4 MB.' }, { status: 400 })
  }
  const bytes = Buffer.from(await file.arrayBuffer())
  const name = (file.name || (kind === 'pdf' ? 'document.pdf' : 'photo')).slice(0, 120)
  const { rows } = await pool.query(
    'INSERT INTO portal_files (school_id, name, content_type, size, data, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
    [account.schoolId, name, file.type, bytes.length, bytes, account.loginId],
  )
  return NextResponse.json({ id: rows[0].id, url: `/api/portal-files?id=${rows[0].id}`, name, kind })
}

export const GET = guard(handleGET)
export const POST = guard(handlePOST)
