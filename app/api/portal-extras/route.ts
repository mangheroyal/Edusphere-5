import { guard } from '@/lib/api-guard'
import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { portalSchoolData, portalSchools } from '@/lib/db/schema'
import { getPortalSession } from '@/lib/portal-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Rec = Record<string, unknown>
type Extras = {
  classwork: Rec[]
  classes: Rec[]
  leaves: Rec[]
  profileRequests: Rec[]
  transport: Record<string, Rec>
  drivers: Rec[]
  elibrary: Rec[]
  exams: Rec[]
  results: Rec[]
  notifications: Rec[]
  messages: Rec[]
  genders: Record<string, string>
  attendanceSubmissions: Rec[]
  subscription: Rec[]
  onlineTests: Rec[]
  testAttempts: Rec[]
}

const emptyExtras = (): Extras => ({ classwork: [], classes: [], leaves: [], profileRequests: [], transport: {}, drivers: [], elibrary: [], exams: [], results: [], notifications: [], messages: [], genders: {}, attendanceSubmissions: [], subscription: [], onlineTests: [], testAttempts: [] })
function extrasFrom(value: unknown): Extras {
  const base = emptyExtras()
  if (!value || typeof value !== 'object') return base
  const v = value as Partial<Extras>
  return {
    classwork: Array.isArray(v.classwork) ? v.classwork : base.classwork,
    classes: Array.isArray(v.classes) ? v.classes : base.classes,
    leaves: Array.isArray(v.leaves) ? v.leaves : base.leaves,
    profileRequests: Array.isArray(v.profileRequests) ? v.profileRequests : base.profileRequests,
    transport: v.transport && typeof v.transport === 'object' && !Array.isArray(v.transport) ? v.transport : base.transport,
    drivers: Array.isArray(v.drivers) ? v.drivers : base.drivers,
    elibrary: Array.isArray(v.elibrary) ? v.elibrary : base.elibrary,
    exams: Array.isArray(v.exams) ? v.exams : base.exams,
    results: Array.isArray(v.results) ? v.results : base.results,
    notifications: Array.isArray(v.notifications) ? v.notifications : base.notifications,
    messages: Array.isArray(v.messages) ? v.messages : base.messages,
    genders: v.genders && typeof v.genders === 'object' && !Array.isArray(v.genders) ? v.genders : base.genders,
    attendanceSubmissions: Array.isArray(v.attendanceSubmissions) ? v.attendanceSubmissions : base.attendanceSubmissions,
    subscription: Array.isArray(v.subscription) ? v.subscription : base.subscription,
    onlineTests: Array.isArray(v.onlineTests) ? v.onlineTests : base.onlineTests,
    testAttempts: Array.isArray(v.testAttempts) ? v.testAttempts : base.testAttempts,
  }
}

const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}
const safeTrackingUrl = (value: unknown) => {
  const raw = text(value, 600)
  if (!raw) return ''
  try {
    const parsed = new URL(raw)
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.toString() : null
  } catch {
    return null
  }
}
const normalizeStops = (value: unknown) => {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is Rec => !!item && typeof item === 'object')
    .slice(0, 20)
    .map((item) => ({
      name: text(item.name, 100),
      time: text(item.time, 20),
    }))
    .filter((item) => item.name)
}
const fileUrl = (value: unknown) => typeof value === 'string' && /^\/api\/portal-files\?id=[0-9a-f-]{36}$/i.test(value)
const fileList = (value: unknown, max: number) =>
  Array.isArray(value)
    ? value
        .filter((item): item is Rec => !!item && typeof item === 'object' && fileUrl((item as Rec).url))
        .slice(0, max)
        .map((item) => ({ url: item.url as string, name: text(item.name, 120) || 'File' }))
    : []

type Scope = { role: string; loginId: string; displayName: string; schoolId: string; classId: string | null }

async function resolveScope() {
  const current = await getPortalSession()
  const account = current?.account
  if (!account?.schoolId || account.mustChangePassword) return null
  const [school] = await db.select({ status: portalSchools.status }).from(portalSchools).where(eq(portalSchools.schoolId, account.schoolId)).limit(1)
  if (school?.status !== 'approved') return null
  const [row] = await db.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, account.schoolId)).limit(1)
  const data = (row?.data ?? {}) as Rec
  const teachers = Array.isArray(data.teachers) ? (data.teachers as Rec[]) : []
  const students = Array.isArray(data.students) ? (data.students as Rec[]) : []
  let classId: string | null = null
  if (account.role === 'teacher') classId = (teachers.find((t) => t.id === account.loginId)?.assignedClassId as string) ?? null
  if (account.role === 'student') classId = (students.find((s) => s.adm === account.loginId || s.id === account.loginId)?.classId as string) ?? null
  const scope: Scope = { role: account.role, loginId: account.loginId, displayName: account.displayName, schoolId: account.schoolId, classId }
  return { scope, data, students }
}

async function handleGET() {
  const resolved = await resolveScope()
  if (!resolved) return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
  const { scope, data, students } = resolved
  const ex = extrasFrom(data.extras)
  const classStudentIds = new Set(
    students.filter((s) => scope.classId && s.classId === scope.classId).map((s) => String(s.adm ?? s.id)),
  )
  const schoolClasses = Array.isArray(data.classes) ? data.classes as Rec[] : []
  let out: Extras
  if (scope.role === 'principal') {
    out = { ...ex, classes: schoolClasses, onlineTests: [], testAttempts: [] }
  } else if (scope.role === 'teacher') {
    out = {
      exams: ex.exams.filter((exam) => exam.classId === scope.classId),
      results: ex.results.filter((result) => result.classId === scope.classId),
      classwork: ex.classwork,
      classes: schoolClasses,
      drivers: ex.drivers.map((driver) => ({
        id: driver.id,
        vanName: driver.vanName || driver.vehicle || driver.name,
        name: driver.name,
        phone: driver.phone || '',
        vehicle: driver.vehicle,
        routeName: driver.routeName || '',
        stops: Array.isArray(driver.stops) ? driver.stops : [],
        trackingUrl: driver.trackingUrl || '',
      })),
      leaves: ex.leaves.filter((l) => l.classId === scope.classId),
      profileRequests: ex.profileRequests.filter((r) => r.classId === scope.classId),
      transport: Object.fromEntries(Object.entries(ex.transport).filter(([adm]) => classStudentIds.has(adm))),
      elibrary: ex.elibrary,
      notifications: [],
      messages: ex.messages.filter((message) => message.classId === scope.classId),
      genders: { [scope.loginId]: ex.genders[scope.loginId] ?? '' },
      attendanceSubmissions: ex.attendanceSubmissions.filter((item) => item.classId === scope.classId),
      subscription: [],
      onlineTests: ex.onlineTests.filter((test) => test.classId === scope.classId),
      testAttempts: [],
    }
  } else if (scope.role === 'accountant') {
    out = {
      ...emptyExtras(),
      classes: schoolClasses.map((item) => ({ id: text(item.id, 120), name: text(item.name, 120), section: text(item.section, 80) })),
      drivers: ex.drivers,
      transport: ex.transport,
    }
  } else if (scope.role === 'student') {
    const publishedResults = ex.results.filter((result) => result.studentAdm === scope.loginId && result.published === true)
    const visibleExamIds = new Set(publishedResults.map((result) => result.examId))
    const myTransport = ex.transport[scope.loginId]
    const matchedDriver = myTransport?.driverId ? ex.drivers.find((d) => d.id === myTransport.driverId) : null
    out = {
      exams: ex.exams.filter((exam) => visibleExamIds.has(exam.id)),
      results: publishedResults,
      classwork: ex.classwork.filter((c) => c.classId === scope.classId),
      leaves: ex.leaves.filter((l) => l.studentAdm === scope.loginId),
      profileRequests: ex.profileRequests.filter((r) => r.studentAdm === scope.loginId),
      transport: myTransport ? { [scope.loginId]: myTransport } : {},
      drivers: matchedDriver ? [matchedDriver] : [],
      classes: [],
      elibrary: ex.elibrary,
      notifications: ex.notifications.filter((n) => n.studentAdm === scope.loginId),
      messages: ex.messages.filter((message) => message.classId === scope.classId),
      genders: { [scope.loginId]: ex.genders[scope.loginId] ?? '' },
      attendanceSubmissions: [],
      subscription: [],
      onlineTests: ex.onlineTests.filter((test) => test.classId === scope.classId && test.published === true).map((test) => ({
        ...test,
        questions: test.type === 'mcq' && Array.isArray(test.questions) ? (test.questions as Rec[]).map(({ correctIndex: _correctIndex, ...question }) => question) : [],
      })),
      testAttempts: ex.testAttempts.filter((attempt) => attempt.studentAdm === scope.loginId),
    }
  } else {
    out = { ...emptyExtras(), elibrary: ex.elibrary, genders: { [scope.loginId]: ex.genders[scope.loginId] ?? '' } }
  }
  // Student profiles saved by the principal can carry a gender too; expose it for own-session fallback.
  return NextResponse.json({ ...out, me: { loginId: scope.loginId, role: scope.role } }, { headers: { 'Cache-Control': 'no-store' } })
}

async function handlePOST(request: Request) {
  const resolved = await resolveScope()
  if (!resolved) return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
  const { scope } = resolved
  let body: Rec
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const action = text(body.action)
  const { role, schoolId } = scope

  try {
    await db.transaction(async (tx) => {
      await tx.insert(portalSchoolData).values({ schoolId, data: {} }).onConflictDoNothing()
      const [row] = await tx.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, schoolId)).for('update')
      const data = row.data as Rec
      const ex = extrasFrom(data.extras)
      const students = Array.isArray(data.students) ? (data.students as Rec[]) : []
      const studentProfile = (adm: string) => students.find((s) => s.adm === adm || s.id === adm)
      const now = new Date().toISOString()

      if (action === 'create-online-test' && role === 'teacher') {
        const classId = scope.classId
        const classes = Array.isArray(data.classes) ? data.classes as Rec[] : []
        const title = text(body.title, 100)
        const type = text(body.type, 20)
        if (!classId || !classes.some((item) => item.id === classId) || !title || !['link', 'mcq'].includes(type)) throw new Error('Choose a title and a valid test type for your assigned class.')
        let url = ''
        let questions: Rec[] = []
        if (type === 'link') {
          const rawUrl = text(body.url, 600)
          try {
            const parsed = new URL(rawUrl)
            if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error()
            url = parsed.toString()
          } catch { throw new Error('Enter a valid online test link starting with http:// or https://.') }
        } else {
          const submitted = Array.isArray(body.questions) ? body.questions as Rec[] : []
          if (submitted.length < 1 || submitted.length > 20) throw new Error('Add between 1 and 20 multiple-choice questions.')
          questions = submitted.map((item) => ({
            prompt: text(item.prompt, 500),
            options: Array.isArray(item.options) ? item.options.slice(0, 4).map((option) => text(option, 200)) : [],
            correctIndex: Number(item.correctIndex),
          }))
          if (questions.some((question) => !question.prompt || !Array.isArray(question.options) || question.options.length !== 4 || question.options.some((option) => !option) || !Number.isInteger(question.correctIndex) || Number(question.correctIndex) < 0 || Number(question.correctIndex) > 3)) throw new Error('Each question needs text, four options, and one correct answer.')
        }
        ex.onlineTests.unshift({ id: randomUUID(), classId, title, type, url, questions, published: true, createdBy: scope.loginId, createdAt: now })
        if (ex.onlineTests.length > 1000) ex.onlineTests.length = 1000
      } else if (action === 'submit-online-test' && role === 'student') {
        const testId = text(body.testId, 80)
        const test = ex.onlineTests.find((item) => item.id === testId && item.classId === scope.classId && item.published === true && item.type === 'mcq')
        const answers = Array.isArray(body.answers) ? body.answers : []
        const questions = Array.isArray(test?.questions) ? test.questions as Rec[] : []
        if (!test || !scope.classId || answers.length !== questions.length || !questions.length) throw new Error('This test is unavailable or your answers are incomplete.')
        if (ex.testAttempts.some((attempt) => attempt.testId === testId && attempt.studentAdm === scope.loginId)) throw new Error('You have already submitted this test.')
        if (answers.some((answer) => !Number.isInteger(answer) || Number(answer) < 0 || Number(answer) > 3)) throw new Error('Choose one answer for each question.')
        const score = questions.reduce((total, question, index) => total + (Number(answers[index]) === Number(question.correctIndex) ? 1 : 0), 0)
        ex.testAttempts.unshift({ id: randomUUID(), testId, studentAdm: scope.loginId, score, total: questions.length, submittedAt: now })
        if (ex.testAttempts.length > 10000) ex.testAttempts.length = 10000
      } else if (action === 'create-exam' && (role === 'teacher' || role === 'principal')) {
        const classId = role === 'teacher' ? scope.classId : text(body.classId, 120)
        const classes = Array.isArray(data.classes) ? (data.classes as Rec[]) : []
        const subjects = Array.isArray(body.subjects) ? (body.subjects as Rec[]) : []
        const title = text(body.title, 80)
        const date = text(body.date)
        if (!classId || !classes.some((item) => item.id === classId) || (role === 'teacher' && classId !== scope.classId)) throw new Error('You cannot create an exam for this class.')
        if (!title || !validDate(date) || subjects.length < 1 || subjects.length > 30) throw new Error('Enter an exam title, date and at least one subject.')
        const normalizedSubjects = subjects.map((subject) => ({
          code: text(subject.code, 40),
          name: text(subject.name, 100),
          max: Number(subject.max),
        }))
        if (normalizedSubjects.some((subject) => !subject.code || !subject.name || !Number.isSafeInteger(subject.max) || subject.max < 1 || subject.max > 1000)) throw new Error('Exam subject details are invalid.')
        if (ex.exams.some((exam) => exam.classId === classId && String(exam.title).toLowerCase() === title.toLowerCase())) throw new Error('An exam with this title already exists for the class.')
        const examId = randomUUID()
        ex.exams.unshift({ id: examId, classId, title, type: text(body.type, 40) || title, date, subjects: normalizedSubjects, createdBy: scope.loginId, createdAt: now })
        if (ex.exams.length > 1000) ex.exams.length = 1000
      } else if (action === 'save-exam-results' && (role === 'teacher' || role === 'principal')) {
        const examId = text(body.examId, 120)
        const exam = ex.exams.find((item) => item.id === examId)
        const submitted = Array.isArray(body.results) ? (body.results as Rec[]) : []
        if (!exam || (role === 'teacher' && exam.classId !== scope.classId) || submitted.length < 1 || submitted.length > 500) throw new Error('Choose a valid exam and class.')
        for (const record of submitted) {
          const studentAdm = text(record.studentAdm, 120)
          const student = studentProfile(studentAdm)
          const marks = Array.isArray(record.subjects) ? (record.subjects as Rec[]) : []
          if (!student || student.classId !== exam.classId || marks.length !== (exam.subjects as Rec[]).length) throw new Error('A student or subject does not belong to this exam class.')
          const normalizedMarks = (exam.subjects as Rec[]).map((subject) => {
            const mark = marks.find((entry) => entry.code === subject.code)
            const obtained = Number(mark?.obtained)
            if (!Number.isSafeInteger(obtained) || obtained < 0 || obtained > Number(subject.max)) throw new Error(`Enter valid marks for ${text(subject.name, 100)}.`)
            return { code: subject.code, name: subject.name, max: subject.max, obtained }
          })
          const previous = ex.results.find((result) => result.examId === examId && result.studentAdm === studentAdm)
          const next = { id: previous?.id || randomUUID(), examId, classId: exam.classId, studentAdm, studentName: text(student.name, 120), subjects: normalizedMarks, published: true, updatedAt: now }
          if (previous) Object.assign(previous, next)
          else ex.results.push(next)
        }
        exam.published = true
        if (ex.results.length > 10000) ex.results.splice(0, ex.results.length - 10000)
      } else if (action === 'delete-exam' && (role === 'teacher' || role === 'principal')) {
        const examId = text(body.examId, 120)
        const exam = ex.exams.find((item) => item.id === examId)
        if (!exam || (role === 'teacher' && exam.classId !== scope.classId)) throw new Error('Exam not found for your class.')
        ex.exams = ex.exams.filter((item) => item.id !== examId)
        ex.results = ex.results.filter((item) => item.examId !== examId)
      } else if (action === 'delete-exam-result' && (role === 'teacher' || role === 'principal')) {
        const examId = text(body.examId, 120)
        const studentAdm = text(body.studentAdm, 120)
        const exam = ex.exams.find((item) => item.id === examId)
        if (!exam || !studentAdm || (role === 'teacher' && exam.classId !== scope.classId)) throw new Error('Result not found for your class.')
        const before = ex.results.length
        ex.results = ex.results.filter((item) => !(item.examId === examId && item.studentAdm === studentAdm))
        if (ex.results.length === before) throw new Error('No saved result found for this student.')
      } else if (action === 'send-class-message' && (role === 'teacher' || role === 'principal' || role === 'student')) {
        const classId = role === 'principal' ? text(body.classId, 120) : scope.classId
        const messageText = text(body.text, 1200)
        const classes = Array.isArray(data.classes) ? (data.classes as Rec[]) : []
        if (!classId || !classes.some((item) => item.id === classId) || (role === 'teacher' && classId !== scope.classId)) throw new Error('You cannot post to this class.')
        if (!messageText) throw new Error('Write a message before sending.')
        ex.messages.push({ id: randomUUID(), classId, senderLoginId: scope.loginId, senderRole: role, senderName: scope.displayName, text: messageText, createdAt: now })
        if (ex.messages.length > 5000) ex.messages.splice(0, ex.messages.length - 5000)
      } else if (action === 'submit-attendance' && role === 'teacher') {
        const date = text(body.date)
        const subjectCode = text(body.subjectCode, 40)
        const entries = Array.isArray(body.entries) ? body.entries as Rec[] : []
        const classId = scope.classId
        const classes = Array.isArray(data.classes) ? data.classes as Rec[] : []
        const roster = students.filter((student) => student.classId === classId)
        const istToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
        const utcToday = new Date().toISOString().slice(0, 10)
        const parsedMs = validDate(date) ? Date.parse(`${date}T12:00:00.000Z`) : Number.NaN
        const isCurrentDate = date === istToday || date === utcToday || (!Number.isNaN(parsedMs) && Math.abs(Date.now() - parsedMs) <= 36 * 3600 * 1000)
        if (!classId || !isCurrentDate || !validDate(date) || subjectCode !== 'DAILY' || !classes.some((item) => item.id === classId) || !entries.length || entries.length !== roster.length) throw new Error('Submit today’s complete class attendance only.')
        if (ex.attendanceSubmissions.some((item) => item.classId === classId && item.date === date && item.subjectCode === subjectCode)) throw new Error('Attendance for this subject and date was already submitted and is locked.')
        const normalized = entries.map((entry) => ({ adm: text(entry.adm, 120), status: text(entry.status) }))
        if (normalized.some((entry) => !['present', 'absent'].includes(entry.status) || !roster.some((student) => String(student.adm ?? student.id) === entry.adm)) || new Set(normalized.map((entry) => entry.adm)).size !== roster.length) throw new Error('Every student must have exactly one valid attendance mark.')
        const absentAdms = new Set(normalized.filter((entry) => entry.status === 'absent').map((entry) => entry.adm))
        const requestedAlerts = body.notifyAbsentAdms === undefined ? [] : body.notifyAbsentAdms
        if (!Array.isArray(requestedAlerts) || requestedAlerts.length > roster.length) throw new Error('Choose valid students for absence alerts.')
        const notifyAbsentAdms = requestedAlerts.map((adm) => text(adm, 120))
        if (new Set(notifyAbsentAdms).size !== notifyAbsentAdms.length || notifyAbsentAdms.some((adm) => !absentAdms.has(adm))) throw new Error('Absence alerts can only be sent to students marked absent.')
        for (const entry of normalized) {
          const student = roster.find((item) => String(item.adm ?? item.id) === entry.adm)!
          const attendance = student.subjectAttendance && typeof student.subjectAttendance === 'object' ? student.subjectAttendance as Rec : {}
          const subject = attendance[subjectCode] && typeof attendance[subjectCode] === 'object' ? attendance[subjectCode] as Rec : {}
          subject[date] = entry.status
          attendance[subjectCode] = subject
          student.subjectAttendance = attendance
        }
        ex.attendanceSubmissions.unshift({ id: randomUUID(), classId, date, subjectCode, submittedBy: scope.loginId, submittedAt: now, count: normalized.length })
        for (const adm of notifyAbsentAdms) {
          ex.notifications.unshift({
            id: randomUUID(), studentAdm: adm, title: 'Attendance marked absent',
            body: `You were marked absent on ${date}. If this is incorrect, please contact your teacher.`,
            actionType: 'attendance', date, read: false,
          })
        }
        if (ex.notifications.length > 5000) ex.notifications.splice(5000)
      } else if (action === 'add-classwork' && (role === 'teacher' || role === 'principal')) {
        const date = text(body.date)
        const subject = text(body.subject, 80)
        const note = text(body.text, 4000)
        const classId = text(body.classId, 120)
        const classes = Array.isArray(data.classes) ? data.classes as Rec[] : []
        const photos = fileList(body.photos, 8)
        const pdfs = fileList(body.pdfs, 4)
        if (!classId || !classes.some((item) => item.id === classId) || !validDate(date)) throw new Error('Choose a valid date and class.')
        if (!note && !photos.length && !pdfs.length) throw new Error('Add some text, a photo or a PDF.')
        ex.classwork.unshift({ id: randomUUID(), classId, date, subject, text: note, photos, pdfs, teacherId: scope.loginId, teacherName: scope.displayName, createdAt: now })
        if (ex.classwork.length > 3000) ex.classwork.length = 3000
      } else if (action === 'delete-classwork' && (role === 'teacher' || role === 'principal')) {
        const item = ex.classwork.find((c) => c.id === body.id)
        if (!item || (role === 'teacher' && item.teacherId !== scope.loginId)) throw new Error('Work entry not found.')
        ex.classwork = ex.classwork.filter((c) => c.id !== item.id)
      } else if (action === 'apply-leave' && role === 'student') {
        const fromDate = text(body.fromDate)
        const toDate = text(body.toDate)
        const photos = fileList(body.photos, 1)
        const profile = studentProfile(scope.loginId)
        if (!profile || !validDate(fromDate) || !validDate(toDate) || toDate < fromDate || !photos.length) throw new Error('Choose valid leave dates and upload a photo.')
        if (ex.leaves.some((leave) => leave.studentAdm === scope.loginId && String(leave.fromDate ?? '') <= toDate && String(leave.toDate ?? '') >= fromDate)) throw new Error('A leave request already exists for one or more of these dates.')
        ex.leaves.unshift({
          id: randomUUID(), studentAdm: scope.loginId, studentName: scope.displayName, classId: profile.classId, fromDate, toDate, photos,
          status: 'pending', createdAt: now,
        })
        if (ex.leaves.length > 5000) ex.leaves.length = 5000
      } else if (action === 'request-profile-edit' && role === 'student') {
        const message = text(body.text, 1200)
        const profile = studentProfile(scope.loginId)
        if (!profile || !message) throw new Error('Write a message describing the profile correction you need.')
        ex.profileRequests.unshift({ id: randomUUID(), studentAdm: scope.loginId, studentName: scope.displayName, classId: profile.classId, text: message, status: 'pending', createdAt: now })
        if (ex.profileRequests.length > 5000) ex.profileRequests.length = 5000
      } else if (action === 'cancel-leave' && role === 'student') {
        const leave = ex.leaves.find((l) => l.id === body.id && l.studentAdm === scope.loginId)
        if (!leave || leave.status !== 'pending') throw new Error('Only pending requests can be cancelled.')
        ex.leaves = ex.leaves.filter((l) => l.id !== leave.id)
      } else if (action === 'decide-leave' && (role === 'teacher' || role === 'principal')) {
        const leave = ex.leaves.find((l) => l.id === body.id)
        const status = text(body.status)
        if (!leave || !['approved', 'rejected'].includes(status)) throw new Error('Leave request not found.')
        if (role === 'teacher' && leave.classId !== scope.classId) throw new Error('This request belongs to another class.')
        if (leave.decidedByRole === 'principal' || (role === 'teacher' && leave.status !== 'pending')) throw new Error('This leave decision is final and cannot be changed.')
        leave.status = status
        leave.decidedByRole = role
        leave.decidedBy = scope.displayName
        leave.decidedAt = now
        ex.notifications.unshift({
          id: randomUUID(), studentAdm: leave.studentAdm, title: `Leave ${status}`,
          body: `Your leave from ${leave.fromDate} to ${leave.toDate} was ${status} by ${scope.displayName}.`, date: now.slice(0, 10), read: false,
        })
      } else if (action === 'add-driver' && (role === 'principal' || role === 'accountant')) {
        const vanName = text(body.vanName, 100) || text(body.vehicle, 60)
        const name = text(body.name, 120)
        const phone = text(body.phone, 30)
        const vehicle = text(body.vehicle, 60)
        const routeName = text(body.routeName, 140)
        const trackingUrl = safeTrackingUrl(body.trackingUrl)
        const stops = normalizeStops(body.stops)
        if (!vanName || !name || !vehicle || (phone && !/^[+0-9() .-]{5,30}$/.test(phone))) throw new Error('Enter a van name, driver name, van number, and valid phone number.')
        if (trackingUrl === null) throw new Error('Enter a valid live location tracking link starting with https:// or http://.')
        ex.drivers.unshift({ id: randomUUID(), vanName, name, phone, vehicle, routeName, stops, trackingUrl, createdAt: now })
        if (ex.drivers.length > 500) ex.drivers.length = 500
      } else if (action === 'update-driver' && (role === 'principal' || role === 'accountant')) {
        const driverId = text(body.driverId, 120)
        const driver = ex.drivers.find((item) => item.id === driverId)
        if (!driver) throw new Error('Van folder not found.')
        const vanName = text(body.vanName, 100) || text(body.vehicle, 60)
        const name = text(body.name, 120)
        const phone = text(body.phone, 30)
        const vehicle = text(body.vehicle, 60)
        const routeName = text(body.routeName, 140)
        const trackingUrl = safeTrackingUrl(body.trackingUrl)
        const stops = normalizeStops(body.stops)
        if (!vanName || !name || !vehicle || (phone && !/^[+0-9() .-]{5,30}$/.test(phone))) throw new Error('Enter a van name, driver name, van number, and valid phone number.')
        if (trackingUrl === null) throw new Error('Enter a valid live location tracking link starting with https:// or http://.')
        Object.assign(driver, { vanName, name, phone, vehicle, routeName, stops, trackingUrl, updatedAt: now })
        Object.values(ex.transport).forEach((assignment) => {
          if (assignment.driverId === driverId) {
            Object.assign(assignment, { vanName, driver: name, driverPhone: phone, vehicle, routeName, trackingUrl, updatedAt: now })
          }
        })
      } else if (action === 'delete-driver' && (role === 'principal' || role === 'accountant')) {
        const driverId = text(body.driverId, 120)
        if (!ex.drivers.some((driver) => driver.id === driverId)) throw new Error('Van folder not found.')
        if (Object.values(ex.transport).some((assignment) => assignment.driverId === driverId)) throw new Error('Unassign students from this van before removing the folder.')
        ex.drivers = ex.drivers.filter((driver) => driver.id !== driverId)
      } else if (action === 'set-transport' && (role === 'principal' || role === 'accountant' || role === 'teacher')) {
        const adm = text(body.adm, 120)
        const profile = studentProfile(adm)
        if (!profile || (role === 'teacher' && (!scope.classId || profile.classId !== scope.classId))) throw new Error('You can only assign transport to students in your class.')
        const km = Number(body.km)
        const from = text(body.from, 200)
        const driverId = text(body.driverId, 120)
        const driver = ex.drivers.find((item) => item.id === driverId)
        if (!Number.isFinite(km) || km < 0 || km > 500 || !from || !driver) throw new Error('Choose a school-managed van, enter a valid distance and pickup location.')
        const current = ex.transport[adm] ?? {}
        ex.transport[adm] = {
          ...current,
          km,
          from,
          driverId: driver.id,
          vanName: driver.vanName || driver.vehicle || driver.name,
          driver: driver.name,
          driverPhone: driver.phone || '',
          vehicle: driver.vehicle,
          routeName: driver.routeName || '',
          trackingUrl: driver.trackingUrl || '',
          updatedAt: now,
        }
      } else if (action === 'clear-transport' && (role === 'principal' || role === 'accountant' || role === 'teacher')) {
        const adm = text(body.adm, 120)
        const profile = studentProfile(adm)
        if (!profile || (role === 'teacher' && (!scope.classId || profile.classId !== scope.classId))) throw new Error('Student not found in your class.')
        delete ex.transport[adm]
      } else if (action === 'pay-subscription' && role === 'principal') {
        const targetId = text(body.id, 60)
        const targetMonth = text(body.month, 20)
        const sub = ex.subscription.find((item) => (targetId && item.id === targetId) || (targetMonth && item.month === targetMonth))
        if (!sub) throw new Error('Subscription billing month not found.')
        sub.status = 'paid'
        sub.paidAt = now
      } else if (action === 'add-book' && (role === 'librarian' || role === 'principal')) {
        const title = text(body.title, 160)
        const author = text(body.author, 120)
        const url = text(body.url, 600)
        const level = text(body.level, 40)
        if (!title || !/^https?:\/\//i.test(url)) throw new Error('Enter a title and a valid http(s) link.')
        ex.elibrary.unshift({ id: randomUUID(), title, author, url, level, addedBy: scope.displayName })
        if (ex.elibrary.length > 2000) ex.elibrary.length = 2000
      } else if (action === 'update-book' && (role === 'librarian' || role === 'principal')) {
        const book = ex.elibrary.find((b) => b.id === body.id)
        const title = text(body.title, 160)
        const url = text(body.url, 600)
        if (!book || !title || !/^https?:\/\//i.test(url)) throw new Error('Book not found or invalid link.')
        book.title = title
        book.author = text(body.author, 120)
        book.url = url
        book.level = text(body.level, 40)
      } else if (action === 'delete-book' && (role === 'librarian' || role === 'principal')) {
        ex.elibrary = ex.elibrary.filter((b) => b.id !== body.id)
      } else if (action === 'add-pyq-resource' && (role === 'librarian' || role === 'principal')) {
        const classNo = Number(body.classNo)
        const subject = text(body.subject, 100)
        const files = fileList(body.files, 8)
        if (!Number.isInteger(classNo) || classNo < 1 || classNo > 12 || !subject || !files.length) throw new Error('Choose a class, subject and at least one PDF or photo.')
        const existing = ex.elibrary.find((item) => item.kind === 'pyq' && Number(item.classNo) === classNo && String(item.subject).toLowerCase() === subject.toLowerCase())
        if (existing) {
          const currentFiles = Array.isArray(existing.files) ? (existing.files as Rec[]) : []
          existing.files = [...currentFiles, ...files.filter((file) => !currentFiles.some((current) => current.url === file.url))].slice(0, 200)
          existing.addedBy = scope.displayName
          existing.addedAt = now
        } else {
          ex.elibrary.unshift({ id: randomUUID(), kind: 'pyq', classNo, subject, files, addedBy: scope.displayName, addedAt: now })
        }
        if (ex.elibrary.length > 2000) ex.elibrary.length = 2000
      } else if (action === 'delete-pyq-resource' && (role === 'librarian' || role === 'principal')) {
        const resource = ex.elibrary.find((item) => item.id === body.id && item.kind === 'pyq')
        if (!resource) throw new Error('Previous-year paper folder not found.')
        ex.elibrary = ex.elibrary.filter((item) => item.id !== resource.id)
      } else if (action === 'read-notifications' && role === 'student') {
        ex.notifications.forEach((n) => { if (n.studentAdm === scope.loginId) n.read = true })
      } else if (action === 'set-gender') {
        const gender = text(body.gender, 10)
        if (!['male', 'female'].includes(gender)) throw new Error('Choose male or female.')
        const target = text(body.loginId, 120) || scope.loginId
        if (target !== scope.loginId && role !== 'principal') throw new Error('You can only set your own character.')
        ex.genders[target] = gender
      } else {
        throw new Error('Action is not permitted.')
      }
      await tx.update(portalSchoolData).set({ data: { ...data, extras: ex }, updatedAt: new Date() }).where(eq(portalSchoolData.schoolId, schoolId))
    })
    return NextResponse.json({ saved: true })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to save.' }, { status: 400 })
  }
}

export const GET = guard(handleGET)
export const POST = guard(handlePOST)
