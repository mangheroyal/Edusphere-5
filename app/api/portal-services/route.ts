import { guard } from '@/lib/api-guard'
import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { portalAccounts, portalSchoolData, portalSchools } from '@/lib/db/schema'
import { getPortalSession } from '@/lib/portal-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Issue = { id: string; studentAdm: string; title: string; issueDate: string; renewalDate: string; returned: boolean }
type Fee = { id: string; studentAdm: string; month: string; label: string; amount: number; paid: boolean; issueId?: string; category?: string; paidAt?: string; paidBy?: string; receiptNo?: string; baseFeeClassId?: string; baseFeeKey?: string }
type FeeItem = { category: string; amount: number }
type PaymentAttempt = { feeIds: string[]; status: string }
type Services = { issues: Issue[]; fees: Fee[]; baseFees: Record<string, FeeItem[]>; payments: PaymentAttempt[]; receiptAssets?: { letterheadUrl?: string; principalSignatureUrl?: string; accountantSignatureUrl?: string; headOfSchoolSignatureUrl?: string } }
const empty = (): Services => ({ issues: [], fees: [], baseFees: {}, payments: [] })
function servicesFrom(value: unknown): Services {
  if (!value || typeof value !== 'object') return empty()
  const data = value as Partial<Services>
  return {
    issues: Array.isArray(data.issues) ? data.issues : [],
    fees: Array.isArray(data.fees) ? data.fees : [],
    baseFees: data.baseFees && typeof data.baseFees === 'object' ? data.baseFees : {},
    payments: Array.isArray(data.payments) ? data.payments as PaymentAttempt[] : [],
    receiptAssets: data.receiptAssets && typeof data.receiptAssets === 'object' ? data.receiptAssets : {},
  }
}
function feeScheduleMonths(doj: unknown): string[] {
  const source = typeof doj === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(doj) ? doj.slice(0, 7) : new Date().toISOString().slice(0, 7)
  const [year, month] = source.split('-').map(Number)
  const start = new Date(year, month - 1, 1)
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth() + index, 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
}
const text = (value: unknown, max = 150) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
const validMonth = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value)

async function handleGET() {
  const current = await getPortalSession()
  if (!current || current.account.mustChangePassword || !current.account.schoolId || !['principal', 'librarian', 'accountant', 'student', 'teacher'].includes(current.account.role)) {
    return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
  }
  const { account } = current
  const schoolId = account.schoolId!
  const [school] = await db.select({ status: portalSchools.status }).from(portalSchools).where(eq(portalSchools.schoolId, schoolId)).limit(1)
  if (school?.status !== 'approved') return NextResponse.json({ error: 'School access is unavailable.' }, { status: 403 })
  const [stored] = await db.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, schoolId)).limit(1)
  const data = stored?.data ?? {}
  const services = servicesFrom(data.services)
  const profiles = Array.isArray(data.students) ? data.students as Record<string, unknown>[] : []
  const teacherProfile = account.role === 'teacher' && Array.isArray(data.teachers) ? (data.teachers as Record<string, unknown>[]).find(item => item.id === account.loginId) : null
  const teacherClassId = typeof teacherProfile?.assignedClassId === 'string' ? teacherProfile.assignedClassId : null
  const teacherAdmissions = new Set(profiles.filter(profile => profile.classId === teacherClassId).map(profile => String(profile.adm ?? profile.id)))
  const visibleProfiles = account.role === 'teacher' ? profiles.filter(profile => profile.classId === teacherClassId) : profiles
  const students = account.role === 'student' ? [] : visibleProfiles.map(p => ({ adm: p.adm, name: p.name, classId: p.classId, studentClass: p.studentClass, doj: p.doj, phone: p.phone }))
  const staff = account.role === 'principal' ? await db.select({ id: portalAccounts.loginId, name: portalAccounts.displayName, role: portalAccounts.role }).from(portalAccounts).where(and(eq(portalAccounts.schoolId, schoolId), eq(portalAccounts.active, true))) : []
  return NextResponse.json({
    issues: account.role === 'student' ? services.issues.filter(i => i.studentAdm === account.loginId) : account.role === 'accountant' || account.role === 'teacher' ? [] : services.issues,
    fees: account.role === 'student' ? services.fees.filter(f => f.studentAdm === account.loginId) : account.role === 'librarian' ? services.fees.filter(f => f.issueId) : account.role === 'teacher' ? services.fees.filter(f => teacherAdmissions.has(f.studentAdm)) : services.fees,
    baseFees: account.role === 'accountant' || account.role === 'principal' ? services.baseFees : {},
    receiptAssets: ['student', 'accountant', 'principal'].includes(account.role) ? services.receiptAssets ?? {} : {},
    students,
    staff: staff.filter(a => ['librarian', 'accountant'].includes(a.role)),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

async function handlePOST(request: Request) {
  const current = await getPortalSession()
  if (!current || current.account.mustChangePassword || !current.account.schoolId || !['librarian', 'accountant', 'principal'].includes(current.account.role)) {
    return NextResponse.json({ error: 'Access denied.' }, { status: 403 })
  }
  let body: Record<string, unknown>
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const schoolId = current.account.schoolId
  const [school] = await db.select({ status: portalSchools.status }).from(portalSchools).where(eq(portalSchools.schoolId, schoolId)).limit(1)
  if (school?.status !== 'approved') return NextResponse.json({ error: 'School access is unavailable.' }, { status: 403 })
  const role = current.account.role
  const action = text(body.action)
  try {
    await db.transaction(async tx => {
      await tx.insert(portalSchoolData).values({ schoolId, data: {} }).onConflictDoNothing()
      const [row] = await tx.select().from(portalSchoolData).where(eq(portalSchoolData.schoolId, schoolId)).for('update')
      const data = row.data
      const services = servicesFrom(data.services)
      const activeCheckoutFeeIds = new Set(services.payments.filter(payment => ['creating', 'open', 'refund_pending'].includes(payment.status)).flatMap(payment => payment.feeIds))
      const students = Array.isArray(data.students) ? data.students as Record<string, unknown>[] : []
      const adm = text(body.studentAdm, 120)
      const studentExists = students.some(s => s.adm === adm || s.id === adm)
      if (action === 'apply-base-fees' && role === 'accountant') {
        const classId = text(body.classId, 120)
        const defaults = services.baseFees[classId] || []
        if (!defaults.length) throw new Error('Set the class base fees first.')
        for (const student of students.filter(item => item.classId === classId)) {
          if (!student.doj) throw new Error('Set each student’s date of joining before applying base fees.')
          feeScheduleMonths(student.doj).forEach((month, index) => defaults.forEach(item => {
            if (index > 0 && /admission/i.test(item.category)) return
            const key = item.category.toLowerCase()
            if (services.fees.some(fee => fee.studentAdm === student.adm && fee.baseFeeClassId === classId && fee.month === month && fee.baseFeeKey === key)) return
            services.fees.push({ id: randomUUID(), studentAdm: String(student.adm), month, label: item.category, category: item.category, amount: item.amount, paid: false, baseFeeClassId: classId, baseFeeKey: key })
          }))
        }
      } else if (action === 'set-base-fees' && role === 'accountant') {
        const classId = text(body.classId, 120)
        if (services.fees.some(fee => fee.baseFeeClassId === classId && activeCheckoutFeeIds.has(fee.id))) throw new Error('A checkout is active for this class. Wait for it to finish or expire before changing the fee plan.')
        const items = Array.isArray(body.items) ? body.items as Record<string, unknown>[] : []
        const classes = Array.isArray(data.classes) ? data.classes as Record<string, unknown>[] : []
        if (!classes.some(item => item.id === classId) || items.length > 20) throw new Error('Choose a valid class and fee items.')
        const validated = items.map(item => ({ category: text(item.category, 40), amount: Number(item.amount) }))
          .filter(item => item.category && Number.isSafeInteger(item.amount) && item.amount > 0 && item.amount <= 10000000)
        if (!validated.length || validated.length !== items.filter(item => text(item.category, 40)).length) throw new Error('Enter valid fee item names and whole-number amounts.')
        services.baseFees[classId] = validated
        const classStudents = students.filter(student => student.classId === classId)
        for (const student of classStudents) {
          const months = feeScheduleMonths(student.doj)
          services.fees = services.fees.filter(fee => !(fee.studentAdm === student.adm && fee.baseFeeClassId === classId && !fee.paid))
          if (!student.doj) throw new Error('Set each student’s date of joining before applying base fees.')
          months.forEach((month, index) => validated.forEach(item => {
            if (index > 0 && /admission/i.test(item.category)) return
            const key = item.category.toLowerCase()
            const alreadyPaid = services.fees.some(fee => fee.studentAdm === student.adm && fee.baseFeeClassId === classId && fee.month === month && fee.baseFeeKey === key && fee.paid)
            if (alreadyPaid) return
            services.fees.push({ id: randomUUID(), studentAdm: String(student.adm), month, label: item.category, category: item.category, amount: item.amount, paid: false, baseFeeClassId: classId, baseFeeKey: key })
          }))
        }
      } else if (action === 'issue' && role === 'librarian') {
        const title = text(body.title), issueDate = text(body.issueDate), renewalDate = text(body.renewalDate)
        if (!studentExists || !title || !validDate(issueDate) || !validDate(renewalDate) || renewalDate < issueDate) throw new Error('Choose a student, book title and valid dates.')
        if (services.issues.filter(issue => issue.studentAdm === adm && issue.issueDate === issueDate).length >= 2) throw new Error('A student may issue at most two books per day.')
        if (services.issues.some(issue => issue.studentAdm === adm && issue.title.trim().toLowerCase() === title.toLowerCase() && !issue.returned)) throw new Error('This student already has this book checked out.')
        services.issues.unshift({ id: randomUUID(), studentAdm: adm, title, issueDate, renewalDate, returned: false })
        const extras = (data.extras && typeof data.extras === 'object' ? data.extras : {}) as Record<string, unknown>
        const notifications = Array.isArray(extras.notifications) ? extras.notifications as Record<string, unknown>[] : []
        notifications.unshift({ id: randomUUID(), studentAdm: adm, title: 'Library book issued', body: `"${title}" was issued to you. Please return it by ${renewalDate}.`, date: issueDate, read: false })
        data.extras = { ...extras, notifications: notifications.slice(0, 3000) }
      } else if (action === 'return' && role === 'librarian') {
        const issue = services.issues.find(i => i.id === body.id)
        if (!issue || issue.returned) throw new Error('Book issue not found.')
        issue.returned = true
      } else if (action === 'fine' && role === 'librarian') {
        const issue = services.issues.find(i => i.id === body.id)
        const amount = Number(body.amount), month = text(body.month), reason = text(body.reason)
        if (!issue || issue.returned || !validMonth(month) || !reason || !Number.isSafeInteger(amount) || amount < 1 || amount > 10000000) throw new Error('Enter a valid fine, month and reason. Returned books cannot be fined.')
        services.fees.unshift({ id: randomUUID(), studentAdm: issue.studentAdm, month, label: `Library fine: ${issue.title} — ${reason}`, amount, paid: false, issueId: issue.id })
        const extras = (data.extras && typeof data.extras === 'object' ? data.extras : {}) as Record<string, unknown>
        const notifications = Array.isArray(extras.notifications) ? extras.notifications as Record<string, unknown>[] : []
        notifications.unshift({ id: randomUUID(), studentAdm: issue.studentAdm, title: 'Library fine added', body: `A fine of INR ${amount.toLocaleString('en-IN')} was added for "${issue.title}": ${reason}.`, date: new Date().toISOString().slice(0, 10), read: false })
        data.extras = { ...extras, notifications: notifications.slice(0, 3000) }
      } else if (action === 'add-fee' && role === 'accountant') {
        const amount = Number(body.amount), month = text(body.month), label = text(body.label)
        const category = text(body.category, 40) || 'Other'
        const student = students.find(item => item.adm === adm || item.id === adm)
        if (!studentExists || !validMonth(month) || !label || !Number.isSafeInteger(amount) || amount < 1 || amount > 10000000) throw new Error('Choose a student and enter a valid fee, month and amount.')
        if (/admission/i.test(category) && (!student?.doj || month !== String(student.doj).slice(0, 7) || services.fees.some(fee => fee.studentAdm === adm && /admission/i.test(fee.category || fee.label)))) throw new Error('Admission fees can only be charged once, in the student’s joining month.')
        services.fees.unshift({ id: randomUUID(), studentAdm: adm, month, label, amount, paid: false, category })
      } else if (action === 'set-receipt-assets' && (role === 'accountant' || role === 'principal')) {
        const assets = body.assets && typeof body.assets === 'object' ? body.assets as Record<string, unknown> : {}
        const safeUrl = (value: unknown) => {
          if (typeof value !== 'string' || value.length > 2048) return ''
          if (/^\/api\/portal-files\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return value
          try { return new URL(value).protocol === 'https:' ? value : '' } catch { return '' }
        }
        services.receiptAssets = {
          letterheadUrl: safeUrl(assets.letterheadUrl),
          principalSignatureUrl: safeUrl(assets.principalSignatureUrl),
          accountantSignatureUrl: safeUrl(assets.accountantSignatureUrl),
          headOfSchoolSignatureUrl: safeUrl(assets.headOfSchoolSignatureUrl),
        }
      } else if (action === 'set-paid' && role === 'accountant') {
        const fee = services.fees.find(f => f.id === body.id)
        if (!fee || typeof body.paid !== 'boolean') throw new Error('Fee item not found.')
        if (activeCheckoutFeeIds.has(fee.id)) throw new Error('A checkout is active for this fee. Wait for it to finish or expire before changing its payment status.')
        if (fee.paidBy === 'Stripe') throw new Error('Stripe-confirmed payments cannot be edited here.')
        fee.paid = body.paid
        fee.paidAt = body.paid ? new Date().toISOString() : undefined
        fee.paidBy = body.paid ? current.account.displayName : undefined
        fee.receiptNo = body.paid ? `RC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomUUID().slice(0, 6).toUpperCase()}` : undefined
      } else if (action === 'pay-month' && role === 'accountant') {
        const month = text(body.month)
        if (!validMonth(month) || !studentExists) throw new Error('Choose a student and month.')
        const stamp = new Date().toISOString()
        const due = services.fees.filter(f => f.studentAdm === adm && f.month === month && !f.paid)
        if (!due.length) throw new Error('Nothing is due for this month.')
        if (due.some(fee => activeCheckoutFeeIds.has(fee.id))) throw new Error('A checkout is active for one or more fees in this month.')
        const receiptNo = `RC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomUUID().slice(0, 6).toUpperCase()}`
        due.forEach(f => { f.paid = true; f.paidAt = stamp; f.paidBy = current.account.displayName; f.receiptNo = receiptNo })
      } else if (action === 'delete-fee' && role === 'accountant') {
        const fee = services.fees.find(f => f.id === body.id)
        if (!fee || fee.issueId) throw new Error('Library fines cannot be deleted here.')
        if (activeCheckoutFeeIds.has(fee.id)) throw new Error('A checkout is active for this fee. Wait for it to finish or expire before deleting it.')
        if (fee.paidBy === 'Stripe') throw new Error('Stripe-confirmed fees cannot be deleted here.')
        services.fees = services.fees.filter(f => f.id !== fee.id)
      } else {
        throw new Error('Action is not permitted.')
      }
      if (services.issues.length > 5000 || services.fees.length > 10000) throw new Error('Record limit reached.')
      await tx.update(portalSchoolData).set({ data: { ...data, services }, updatedAt: new Date() }).where(eq(portalSchoolData.schoolId, schoolId))
    })
    return NextResponse.json({ saved: true })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to save.' }, { status: 400 })
  }
}
export const GET = guard(handleGET)
export const POST = guard(handlePOST)
