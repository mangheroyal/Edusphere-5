import { guard } from '@/lib/api-guard'
import { NextResponse } from 'next/server'
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { portalAccounts, portalSchoolData, portalSchools } from '@/lib/db/schema'
import { getPortalSession } from '@/lib/portal-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const emptyData = { classes: [], teachers: [], students: [], notices: [], lectures: [] }
const roleNames: Record<string, string> = {
  super_admin: 'super',
  main_admin: 'main',
  sub_admin: 'sub',
  principal: 'principal',
  teacher: 'teacher',
  student: 'student',
  librarian: 'librarian',
  accountant: 'accountant',
}

function toSchool(row: typeof portalSchools.$inferSelect) {
  return {
    id: row.schoolId,
    name: row.schoolName,
    address: row.address,
    phone: row.phone,
    email: row.email,
    principalId: row.principalLoginId ?? '',
    principalName: row.principalName ?? '',
    status: row.status,
    addedByMainId: row.requestedByLogin,
    addedBySubId: null,
    createdAt: row.createdAt.toISOString().slice(0, 10),
  }
}

function mapAccount(account: Pick<typeof portalAccounts.$inferSelect, 'loginId' | 'displayName' | 'role' | 'managerLoginId' | 'schoolId' | 'active' | 'mustChangePassword'>) {
  return {
    id: account.loginId,
    name: account.displayName,
    role: roleNames[account.role] ?? account.role,
    parentMainId: account.managerLoginId,
    schoolId: account.schoolId,
    active: account.active,
    mustChangePassword: account.mustChangePassword,
  }
}

function containsSecret(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some(containsSecret)
  return Object.entries(value).some(([key, child]) => /password|secret|token|credential/i.test(key) || containsSecret(child))
}

function validSchoolRecords(value: unknown, schoolId: string): value is Record<string, unknown>[] {
  if (!Array.isArray(value) || value.length > 5000) return false
  return value.every((record) => {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return false
    const id = (record as Record<string, unknown>).schoolId
    return id === undefined || id === schoolId
  })
}

async function handleGET() {
  const current = await getPortalSession()
  if (current?.account.mustChangePassword) {
    return NextResponse.json({ error: 'Change your initial password before using the portal.', code: 'PASSWORD_CHANGE_REQUIRED' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
  }
  if (!current) {
    const approved = await db.select({ schoolId: portalSchools.schoolId, schoolName: portalSchools.schoolName, status: portalSchools.status })
      .from(portalSchools).where(eq(portalSchools.status, 'approved'))
    return NextResponse.json({ data: {
      admins: [],
      schools: approved.map((school) => ({ id: school.schoolId, name: school.schoolName, status: school.status })),
      ...emptyData,
    } }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  }

  const { account } = current
  if (['super_admin', 'main_admin', 'sub_admin'].includes(account.role)) {
    let visibleSchools: typeof portalSchools.$inferSelect[]
    if (account.role === 'super_admin') {
      visibleSchools = await db.select().from(portalSchools)
    } else if (account.role === 'main_admin') {
      const subs = await db.select({ loginId: portalAccounts.loginId }).from(portalAccounts)
        .where(and(eq(portalAccounts.role, 'sub_admin'), eq(portalAccounts.managerLoginId, account.loginId)))
      const submitters = [account.loginId, ...subs.map((sub) => sub.loginId)]
      visibleSchools = await db.select().from(portalSchools).where(inArray(portalSchools.requestedByLogin, submitters))
    } else {
      visibleSchools = await db.select().from(portalSchools).where(eq(portalSchools.requestedByLogin, account.loginId))
    }

    const adminConditions = account.role === 'super_admin'
      ? inArray(portalAccounts.role, ['super_admin', 'main_admin', 'sub_admin'])
      : account.role === 'main_admin'
        ? or(eq(portalAccounts.loginId, account.loginId), eq(portalAccounts.managerLoginId, account.loginId))
        : eq(portalAccounts.loginId, account.loginId)
    const admins = await db.select().from(portalAccounts).where(and(adminConditions, eq(portalAccounts.active, true)))
    const submitterIds = Array.from(new Set(visibleSchools.map((school) => school.requestedByLogin)))
    const requesters = submitterIds.length
      ? await db.select({ loginId: portalAccounts.loginId, role: portalAccounts.role, managerLoginId: portalAccounts.managerLoginId })
          .from(portalAccounts).where(inArray(portalAccounts.loginId, submitterIds))
      : []
    const requesterByLogin = new Map(requesters.map((requester) => [requester.loginId, requester]))
    const adminSchools = visibleSchools.map((school) => {
      const requester = requesterByLogin.get(school.requestedByLogin)
      const isSubRequest = requester?.role === 'sub_admin'
      return {
        ...toSchool(school),
        addedByMainId: isSubRequest ? requester.managerLoginId : school.requestedByLogin,
        addedBySubId: isSubRequest ? requester.loginId : null,
      }
    })
    return NextResponse.json({ data: { admins: admins.map(mapAccount), schools: adminSchools, ...emptyData } }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  }

  if (!account.schoolId) return NextResponse.json({ error: 'School access is not configured.' }, { status: 403 })

  const [school] = await db.select().from(portalSchools).where(eq(portalSchools.schoolId, account.schoolId)).limit(1)
  if (!school || school.status !== 'approved') return NextResponse.json({ error: 'School access is unavailable.' }, { status: 403 })

  const [stored] = await db.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, account.schoolId)).limit(1)
  const saved = stored?.data ?? emptyData
  const accounts = await db.select().from(portalAccounts).where(and(
    eq(portalAccounts.schoolId, account.schoolId),
    eq(portalAccounts.active, true),
  ))
  const savedTeachers = Array.isArray(saved.teachers) ? saved.teachers as Record<string, unknown>[] : []
  const savedStudents = Array.isArray(saved.students) ? saved.students as Record<string, unknown>[] : []
  const savedClasses = Array.isArray(saved.classes) ? saved.classes as Record<string, unknown>[] : []
  const safeProfile = (profile: Record<string, unknown> | undefined) => {
    if (!profile) return {}
    return Object.fromEntries(Object.entries(profile).filter(([key]) => !/password|secret|token|credential|role|active|parentMainId|mustChangePassword|loginId/i.test(key)))
  }
  const ownTeacherProfile = savedTeachers.find((profile) => profile.id === account.loginId)
  const ownStudentProfile = savedStudents.find((profile) => profile.adm === account.loginId || profile.id === account.loginId)
  const teacherAccounts = accounts.filter((item) => item.role === 'teacher' && (account.role === 'principal' || item.loginId === account.loginId))
  const teacherClassId = ownTeacherProfile?.assignedClassId
  const studentAccounts = accounts.filter((item) => item.role === 'student' && (
    account.role === 'principal' || item.loginId === account.loginId ||
    (account.role === 'teacher' && savedStudents.some((profile) =>
      (profile.adm === item.loginId || profile.id === item.loginId) && profile.classId === teacherClassId
    ))
  ))
  const teachers = teacherAccounts.map((item) => ({
    ...mapAccount(item),
    ...safeProfile(savedTeachers.find((profile) => profile.id === item.loginId)),
    id: item.loginId,
    name: item.displayName,
    schoolId: item.schoolId,
  }))
  const students = studentAccounts.map((item) => ({
    ...mapAccount(item),
    ...safeProfile(savedStudents.find((profile) => profile.adm === item.loginId || profile.id === item.loginId)),
    id: item.loginId,
    adm: item.loginId,
    name: item.displayName,
    schoolId: item.schoolId,
  }))
  const allowedClassId = account.role === 'teacher'
    ? ownTeacherProfile?.assignedClassId
    : account.role === 'student' ? ownStudentProfile?.classId : null
  const classes = account.role === 'principal'
    ? savedClasses
    : allowedClassId ? savedClasses.filter((item) => item.id === allowedClassId) : []

  const data = {
    admins: [],
    schools: [toSchool(school)],
    classes,
    teachers,
    students,
    notices: Array.isArray(saved.notices)
      ? saved.notices.filter((notice) => account.role !== 'student' || !notice || typeof notice !== 'object' ||
          !('targetAudience' in notice) || notice.targetAudience === 'ALL' || notice.targetAudience === ownStudentProfile?.classId)
      : [],
    lectures: (Array.isArray(saved.lectures) ? saved.lectures as Record<string, unknown>[] : [])
      .filter((lecture) => account.role === 'principal' || (allowedClassId && lecture.classId === allowedClassId)),
  }
  return NextResponse.json({ data, account: { ...mapAccount(account), role: roleNames[account.role], schoolId: account.schoolId } }, {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}

async function handlePUT(request: Request) {
  const current = await getPortalSession()
  if (!current) return NextResponse.json({ error: 'Sign in to save school data.' }, { status: 401 })
  if (!['principal', 'teacher'].includes(current.account.role) || !current.account.schoolId) {
    return NextResponse.json({ error: 'Your role cannot update school records.' }, { status: 403 })
  }

  let body: { data?: Record<string, unknown> }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 })
  }
  const data = body?.data
  const schoolId = current.account.schoolId
  if (!data || typeof data !== 'object' || Array.isArray(data) || containsSecret(data) ||
      JSON.stringify(data).length > 1_000_000 ||
      !validSchoolRecords(data.classes, schoolId) ||
      !validSchoolRecords(data.teachers, schoolId) ||
      !validSchoolRecords(data.students, schoolId) ||
      !validSchoolRecords(data.notices, schoolId) ||
      (data.lectures !== undefined && !validSchoolRecords(data.lectures, schoolId))) {
    return NextResponse.json({ error: 'School data is invalid or contains protected fields.' }, { status: 400 })
  }

  const [stored] = await db.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, schoolId)).limit(1)
  const incomingLectures = Array.isArray(data.lectures) ? data.lectures as Record<string, unknown>[] : null
  let nextData: Record<string, unknown> = { classes: data.classes, teachers: data.teachers, students: data.students, notices: data.notices }
  if (incomingLectures) nextData.lectures = incomingLectures
  if (current.account.role === 'teacher') {
    const previous = stored?.data ?? emptyData
    const previousTeachers = Array.isArray(previous.teachers) ? previous.teachers as Record<string, unknown>[] : []
    const teacherProfile = previousTeachers.find((profile) => profile.id === current.account.loginId)
    const assignedClassId = teacherProfile?.assignedClassId
    if (typeof assignedClassId !== 'string' || !Array.isArray(data.classes) || data.classes.some((record) => record.id !== assignedClassId) ||
        !Array.isArray(data.teachers) || data.teachers.some((record) => record.id !== current.account.loginId)) {
      return NextResponse.json({ error: 'Teacher updates must stay within the assigned class.' }, { status: 403 })
    }

    const existingClasses = Array.isArray(previous.classes) ? previous.classes as Record<string, unknown>[] : []
    const existingStudents = Array.isArray(previous.students) ? previous.students : []
    const incomingNotices = data.notices as Record<string, unknown>[]
    const incomingTeachers = data.teachers as Record<string, unknown>[]
    const isTeacherAuthor = (author: unknown) => author === current.account.displayName || author === `${current.account.displayName} (Faculty)`
    if (incomingNotices.some((notice) => !isTeacherAuthor(notice.author))) {
      return NextResponse.json({ error: 'Teachers may only publish or update their own notices.' }, { status: 403 })
    }
    const notices = new Map<string, Record<string, unknown>>()
    const incomingNoticeIds = new Set(incomingNotices.filter((notice) => typeof notice.id === 'string').map((notice) => notice.id as string))
    for (const notice of Array.isArray(previous.notices) ? previous.notices as Record<string, unknown>[] : []) {
      if (typeof notice.id === 'string' && (isTeacherAuthor(notice.author) ? incomingNoticeIds.has(notice.id) : true)) {
        notices.set(notice.id, notice)
      }
    }
    for (const notice of incomingNotices) {
      if (typeof notice.id !== 'string') return NextResponse.json({ error: 'Every notice must have an ID.' }, { status: 400 })
      const existing = notices.get(notice.id)
      if (existing && !isTeacherAuthor(existing.author)) {
        return NextResponse.json({ error: 'Teachers cannot modify another author’s notice.' }, { status: 403 })
      }
      notices.set(notice.id, notice)
    }
    nextData = {
      classes: [...existingClasses.filter((record) => record.id !== assignedClassId), ...data.classes],
      teachers: previousTeachers.map((profile) => profile.id === current.account.loginId ? incomingTeachers[0] : profile),
      students: existingStudents,
      notices: Array.from(notices.values()),
    }
    if (incomingLectures) {
      if (incomingLectures.some((lecture) => lecture.classId !== assignedClassId)) {
        return NextResponse.json({ error: 'Teachers may only schedule lectures for the assigned class.' }, { status: 403 })
      }
      const previousLectures = Array.isArray(previous.lectures) ? previous.lectures as Record<string, unknown>[] : []
      nextData.lectures = [...previousLectures.filter((lecture) => lecture.classId !== assignedClassId), ...incomingLectures]
    }
  }

  await db.insert(portalSchoolData).values({ schoolId, data: nextData, updatedAt: new Date() })
    .onConflictDoUpdate({ target: portalSchoolData.schoolId, set: { data: sql`${portalSchoolData.data} || ${JSON.stringify(nextData)}::jsonb`, updatedAt: new Date() } })

  return NextResponse.json({ saved: true }, { headers: { 'Cache-Control': 'no-store' } })
}
export const GET = guard(handleGET)
export const PUT = guard(handlePUT)
