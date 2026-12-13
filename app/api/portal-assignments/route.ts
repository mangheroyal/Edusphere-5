import { NextResponse } from 'next/server'
import { and, desc, eq, lt } from 'drizzle-orm'
import { db } from '@/lib/db'
import { portalAssignments, portalSchoolData } from '@/lib/db/schema'
import { getPortalSession } from '@/lib/portal-auth'
import { guard } from '@/lib/api-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

type Record_ = Record<string, unknown>

async function loadSchoolRecords(schoolId: string) {
  const [stored] = await db.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, schoolId)).limit(1)
  const data = (stored?.data ?? {}) as Record_
  const list = (key: string) => (Array.isArray(data[key]) ? (data[key] as Record_[]) : [])
  return { classes: list('classes'), teachers: list('teachers'), students: list('students') }
}

function toClient(row: typeof portalAssignments.$inferSelect) {
  return {
    id: row.id,
    schoolId: row.schoolId,
    classId: row.classId,
    subjectCode: row.subjectCode,
    subjectName: row.subjectName,
    title: row.title,
    description: row.description,
    dueDate: row.dueDate,
    maxMarks: row.maxMarks,
    attachmentUrl: row.attachmentUrl,
    teacherLoginId: row.teacherLoginId,
    teacherName: row.teacherName,
    createdAt: row.createdAt.toISOString(),
  }
}

async function handleGET() {
  const current = await getPortalSession()
  if (!current || current.account.mustChangePassword || !current.account.schoolId) {
    return NextResponse.json({ error: 'Sign in to view assignments.' }, { status: 401, headers: noStore })
  }
  const { account } = current
  const schoolId = account.schoolId!
  const expiredBefore = new Date()
  expiredBefore.setUTCDate(expiredBefore.getUTCDate() - 2)
  const expiredBeforeDate = expiredBefore.toISOString().slice(0, 10)

  if (account.role === 'teacher') {
    await db.delete(portalAssignments).where(and(
      eq(portalAssignments.schoolId, schoolId),
      eq(portalAssignments.teacherLoginId, account.loginId),
      lt(portalAssignments.dueDate, expiredBeforeDate),
    ))
  } else if (account.role === 'principal') {
    await db.delete(portalAssignments).where(and(
      eq(portalAssignments.schoolId, schoolId),
      lt(portalAssignments.dueDate, expiredBeforeDate),
    ))
  }

  let rows: (typeof portalAssignments.$inferSelect)[] = []
  if (account.role === 'student') {
    const { students } = await loadSchoolRecords(schoolId)
    const me = students.find((s) => s.adm === account.loginId || s.id === account.loginId)
    const classId = typeof me?.classId === 'string' ? me.classId : null
    if (classId) {
      rows = await db.select().from(portalAssignments)
        .where(and(eq(portalAssignments.schoolId, schoolId), eq(portalAssignments.classId, classId)))
        .orderBy(desc(portalAssignments.createdAt))
    }
  } else if (account.role === 'teacher') {
    rows = await db.select().from(portalAssignments)
      .where(and(eq(portalAssignments.schoolId, schoolId), eq(portalAssignments.teacherLoginId, account.loginId)))
      .orderBy(desc(portalAssignments.createdAt))
  } else if (account.role === 'principal') {
    rows = await db.select().from(portalAssignments)
      .where(eq(portalAssignments.schoolId, schoolId))
      .orderBy(desc(portalAssignments.createdAt))
  }

  return NextResponse.json({ assignments: rows.filter((row) => row.dueDate >= expiredBeforeDate).map(toClient) }, { headers: noStore })
}

async function handlePOST(request: Request) {
  const current = await getPortalSession()
  if (!current || current.account.mustChangePassword || !current.account.schoolId) {
    return NextResponse.json({ error: 'Sign in to publish assignments.' }, { status: 401, headers: noStore })
  }
  const { account } = current
  if (account.role !== 'teacher') {
    return NextResponse.json({ error: 'Only teachers can publish assignments.' }, { status: 403, headers: noStore })
  }

  let body: Record_
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers: noStore })
  }

  const subjectCode = typeof body.subjectCode === 'string' ? body.subjectCode.trim() : ''
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : ''
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 4000) : ''
  const dueDate = typeof body.dueDate === 'string' ? body.dueDate.trim() : ''
  const attachmentUrl = typeof body.attachmentUrl === 'string' && /^https?:\/\//.test(body.attachmentUrl) ? body.attachmentUrl.slice(0, 1000) : null
  const maxMarksRaw = Number(body.maxMarks)
  const maxMarks = Number.isFinite(maxMarksRaw) && maxMarksRaw > 0 && maxMarksRaw <= 1000 ? Math.round(maxMarksRaw) : null

  if (!subjectCode || !title || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return NextResponse.json({ error: 'Choose a subject, enter a title, and pick a due date.' }, { status: 400, headers: noStore })
  }

  const schoolId = account.schoolId!
  const { classes, teachers } = await loadSchoolRecords(schoolId)
  const profile = teachers.find((t) => t.id === account.loginId)
  const requestedClassId = typeof body.classId === 'string' ? body.classId : ''
  const classId = typeof profile?.assignedClassId === 'string' ? profile.assignedClassId : ''
  if (!classId || (requestedClassId && requestedClassId !== classId)) {
    return NextResponse.json({ error: 'You can only publish assignments for your assigned class.' }, { status: 403, headers: noStore })
  }

  const cls = classes.find((c) => c.id === classId)
  const subjects = Array.isArray(cls?.subjects) ? (cls!.subjects as Record_[]) : []
  const subject = subjects.find((s) => s.code === subjectCode)
  if (!subject) {
    return NextResponse.json({ error: 'That subject is not part of your class.' }, { status: 400, headers: noStore })
  }

  const [created] = await db.insert(portalAssignments).values({
    schoolId,
    classId,
    subjectCode,
    subjectName: String(subject.name ?? subjectCode),
    title,
    description,
    dueDate,
    maxMarks,
    attachmentUrl,
    teacherLoginId: account.loginId,
    teacherName: account.displayName,
  }).returning()

  return NextResponse.json({ assignment: toClient(created) }, { status: 201, headers: noStore })
}

async function handleDELETE(request: Request) {
  const current = await getPortalSession()
  if (!current || current.account.mustChangePassword || !current.account.schoolId) {
    return NextResponse.json({ error: 'Sign in to manage assignments.' }, { status: 401, headers: noStore })
  }
  const { account } = current
  if (account.role !== 'teacher' && account.role !== 'principal') {
    return NextResponse.json({ error: 'You cannot remove assignments.' }, { status: 403, headers: noStore })
  }
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid assignment.' }, { status: 400, headers: noStore })
  }

  const scope = account.role === 'teacher'
    ? and(eq(portalAssignments.id, id), eq(portalAssignments.schoolId, account.schoolId!), eq(portalAssignments.teacherLoginId, account.loginId))
    : and(eq(portalAssignments.id, id), eq(portalAssignments.schoolId, account.schoolId!))
  const removed = await db.delete(portalAssignments).where(scope).returning({ id: portalAssignments.id })
  if (removed.length === 0) {
    return NextResponse.json({ error: 'Assignment not found.' }, { status: 404, headers: noStore })
  }
  return NextResponse.json({ deleted: true }, { headers: noStore })
}

export const GET = guard(handleGET)
export const POST = guard(handlePOST)
export const DELETE = guard(handleDELETE)
