import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import { getTableColumns, getTableName, type SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'

type Row = Record<string, unknown>

interface MockStore {
  tables: Record<string, Row[]>
}

type MockGlobal = typeof globalThis & { __portalMockStore?: MockStore }

const dialect = new PgDialect()

function hashPasswordSync(password: string): string {
  const salt = randomBytes(16)
  const derived = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}

function dateStr(offsetDays = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function grade(pct: number): string {
  if (pct >= 90) return 'A+'
  if (pct >= 80) return 'A'
  if (pct >= 70) return 'B+'
  if (pct >= 60) return 'B'
  if (pct >= 50) return 'C'
  return 'D'
}

function seedAttendance(codes: string[], rates: number[]) {
  const today = new Date()
  const todayZero = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const att: Record<string, Record<string, string>> = {}
  const allCodes = ['DAILY', ...codes]
  const avgRate = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : 0.88
  allCodes.forEach((code, sIdx) => {
    att[code] = {}
    const rate = code === 'DAILY' ? avgRate : (rates[sIdx - 1] ?? 0.85)
    for (let mOffset = -1; mOffset <= 0; mOffset++) {
      const ref = new Date(today.getFullYear(), today.getMonth() + mOffset, 1)
      const maxDay = mOffset === 0 ? today.getDate() : new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate()
      for (let d = 1; d <= maxDay; d++) {
        const obj = new Date(ref.getFullYear(), ref.getMonth(), d)
        if (obj >= todayZero) continue
        const dow = obj.getDay()
        if (dow === 0) continue
        if (code === 'DAILY' || (d + sIdx) % 2 === 0 || dow === (sIdx % 5) + 1) {
          const key = `${obj.getFullYear()}-${String(obj.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
          const hash = ((d * 11 + sIdx * 17 + (mOffset + 2) * 5) % 100) / 100
          att[code][key] = hash < rate ? 'present' : 'absent'
        }
      }
    }
  })
  return att
}

function seedExams(subjects: { code: string; name: string }[], offset: number) {
  const make = (max: number, base: number) =>
    subjects.map((s, idx) => {
      const obtained = Math.min(max, Math.max(1, Math.round(max * (base + (idx % 3) * 0.03 + offset * 0.02))))
      return { code: s.code, name: s.name, max, obtained, grade: grade((obtained / max) * 100) }
    })
  return [
    { id: 'EX-MT1', type: 'Mid-Term Collection', title: 'Mid-Term Exam - I', date: '18 Sep 2026', sgpa: (8.4 + offset * 0.2).toFixed(2), subjects: make(50, 0.8) },
    { id: 'EX-MT2', type: 'Mid-Term Collection', title: 'Mid-Term Exam - II', date: '24 Oct 2026', sgpa: (8.6 + offset * 0.2).toFixed(2), subjects: make(50, 0.84) },
    { id: 'EX-MTH-NOV', type: 'Monthly Test', title: 'Monthly Test - November', date: '25 Nov 2026', sgpa: (8.8 + offset * 0.2).toFixed(2), subjects: make(25, 0.86) },
    { id: 'EX-FINAL', type: 'Term Finals', title: 'Comprehensive Term Examination', date: '28 Nov 2026', sgpa: (8.7 + offset * 0.2).toFixed(2), subjects: make(100, 0.83) },
  ]
}

function createInitialStore(): MockStore {
  const now = new Date()
  const SCHOOL_ID = 'bih01'
  const SCHOOL_NAME = 'Bihar International School'

  const subjectsFor = (suffix: string, faculty: string[], room: string) => [
    { id: `SUB-${suffix}-1`, code: `MTH${suffix}`, name: 'Mathematics', faculty: faculty[0], room },
    { id: `SUB-${suffix}-2`, code: `SCI${suffix}`, name: 'General Science', faculty: faculty[1], room },
    { id: `SUB-${suffix}-3`, code: `ENG${suffix}`, name: 'English', faculty: faculty[2], room },
    { id: `SUB-${suffix}-4`, code: `HIS${suffix}`, name: 'History', faculty: faculty[3], room },
    { id: `SUB-${suffix}-5`, code: `HIN${suffix}`, name: 'Hindi', faculty: faculty[4], room },
  ]

  const classes = [
    {
      id: 'CLS-BIH-9A', schoolId: SCHOOL_ID, name: 'Class 9', section: 'A', room: 'Room 201',
      classIncharge: 'Anita Kumari', totalFee: 36000, installmentsCount: 3,
      subjects: subjectsFor('09', ['Anita Kumari', 'Ramesh Prasad', 'Sunita Verma', 'Manoj Singh', 'Pooja Sharma'], 'Room 201'),
    },
    {
      id: 'CLS-BIH-10A', schoolId: SCHOOL_ID, name: 'Class 10', section: 'A', room: 'Room 305',
      classIncharge: 'Ramesh Prasad', totalFee: 42000, installmentsCount: 3,
      subjects: subjectsFor('10', ['Ramesh Prasad', 'Anita Kumari', 'Sunita Verma', 'Manoj Singh', 'Pooja Sharma'], 'Room 305'),
    },
  ]

  const teacherAccounts = [
    { id: 't101', name: 'Anita Kumari', subject: 'Mathematics', classId: 'CLS-BIH-9A' },
    { id: 't102', name: 'Ramesh Prasad', subject: 'General Science', classId: 'CLS-BIH-10A' },
  ]

  const studentAccounts = [
    { adm: '1001', name: 'Aarav Kumar', classId: 'CLS-BIH-9A', rate: 0.92, paid: 24000 },
    { adm: '1002', name: 'Ananya Singh', classId: 'CLS-BIH-9A', rate: 0.88, paid: 36000 },
    { adm: '1003', name: 'Rohan Mishra', classId: 'CLS-BIH-9A', rate: 0.81, paid: 12000 },
    { adm: '1004', name: 'Priya Jha', classId: 'CLS-BIH-10A', rate: 0.9, paid: 28000 },
    { adm: '1005', name: 'Vikram Yadav', classId: 'CLS-BIH-10A', rate: 0.85, paid: 14000 },
  ]

  const teachers = teacherAccounts.map((t) => ({
    id: t.id,
    schoolId: SCHOOL_ID,
    name: t.name,
    designation: 'Subject Faculty',
    subject: t.subject,
    assignedClassId: t.classId,
    email: `${t.id}@biharinternational.edu.in`,
    phone: '+91 98760 11223',
    joinedAt: '2024-04-01',
    selfAttendance: {},
  }))

  const inr = (n: number) => `INR ${n.toLocaleString('en-IN')}.00`
  const monthKeyOffset = (offset: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  }
  const prevMonth = monthKeyOffset(-1) // e.g., 2026-11 (November)
  const currMonth = monthKeyOffset(0)  // e.g., 2026-12 (December)
  const nextMonth = monthKeyOffset(1)  // e.g., 2027-01 (January)

  const seededFees: Row[] = []
  studentAccounts.forEach((s, idx) => {
    const novPaid = idx !== 2 && idx !== 4
    const decPaid = s.adm === '1002'
    const janPaid = false
    const novDate = `${prevMonth}-06T10:15:00.000Z`
    const decDate = `${currMonth}-05T11:20:00.000Z`

    const novItems = [
      { category: 'Admission Charges', label: 'Annual Admission & Registration Charges', amount: 1500 },
      { category: 'Tuition Fee', label: 'Monthly Tuition Fee', amount: 2500 },
      { category: 'Smart Class Charges', label: 'Smart Board & Digital Content Fee', amount: 800 },
      { category: 'Van / Transport', label: 'School Van Route R-04', amount: 700 },
    ]
    const decItems = [
      { category: 'Tuition Fee', label: 'Monthly Tuition Fee', amount: 2500 },
      { category: 'Smart Class Charges', label: 'Smart Board & Digital Content Fee', amount: 800 },
      { category: 'Library & Lab', label: 'Science Lab & Library Access', amount: 500 },
      { category: 'Van / Transport', label: 'School Van Route R-04', amount: 700 },
    ]
    const janItems = [
      { category: 'Tuition Fee', label: 'Monthly Tuition Fee', amount: 2500 },
      { category: 'Smart Class Charges', label: 'Smart Board & Digital Content Fee', amount: 800 },
      { category: 'Exam & Activity', label: 'Practical Exam & Sports Charges', amount: 600 },
      { category: 'Van / Transport', label: 'School Van Route R-04', amount: 700 },
    ]

    novItems.forEach((item, i) => {
      seededFees.push({
        id: `FEE-${s.adm}-NOV-${i + 1}`,
        studentAdm: s.adm,
        month: prevMonth,
        category: item.category,
        label: item.label,
        amount: item.amount,
        paid: novPaid,
        ...(novPaid ? { paidAt: novDate, paidBy: 'Meena Devi', receiptNo: `RC-20261106-${s.adm}` } : {}),
      })
    })
    decItems.forEach((item, i) => {
      seededFees.push({
        id: `FEE-${s.adm}-DEC-${i + 1}`,
        studentAdm: s.adm,
        month: currMonth,
        category: item.category,
        label: item.label,
        amount: item.amount,
        paid: decPaid,
        ...(decPaid ? { paidAt: decDate, paidBy: 'Meena Devi', receiptNo: `RC-20261205-${s.adm}` } : {}),
      })
    })
    janItems.forEach((item, i) => {
      seededFees.push({
        id: `FEE-${s.adm}-JAN-${i + 1}`,
        studentAdm: s.adm,
        month: nextMonth,
        category: item.category,
        label: item.label,
        amount: item.amount,
        paid: janPaid,
      })
    })
  })

  const services = {
    issues: [
      {
        id: 'ISS-1001-1',
        studentAdm: '1001',
        title: 'NCERT Science Lab Manual Class 9',
        issueDate: dateStr(-6),
        renewalDate: dateStr(8),
        returned: false,
      },
      {
        id: 'ISS-1001-2',
        studentAdm: '1001',
        title: 'RD Sharma Mathematics Workbook',
        issueDate: dateStr(-12),
        renewalDate: dateStr(2),
        returned: false,
      },
    ],
    fees: seededFees,
    baseFees: {
      'CLS-BIH-9A': [
        { category: 'Admission Charges', amount: 1500 },
        { category: 'Tuition Fee', amount: 2500 },
        { category: 'Smart Class Charges', amount: 800 },
        { category: 'Van / Transport', amount: 700 },
      ],
      'CLS-BIH-10A': [
        { category: 'Admission Charges', amount: 1800 },
        { category: 'Tuition Fee', amount: 2800 },
        { category: 'Smart Class Charges', amount: 900 },
        { category: 'Van / Transport', amount: 700 },
      ],
    },
    receiptAssets: {},
  }

  const students = studentAccounts.map((s) => {
    const cls = classes.find((c) => c.id === s.classId)!
    const initials = s.name.split(' ').map((p) => p[0]).join('').toUpperCase().slice(0, 2)
    const codes = cls.subjects.map((x) => x.code)
    const currDue = seededFees
      .filter((f) => f.studentAdm === s.adm && f.month === currMonth && !f.paid)
      .reduce((sum, f) => sum + Number(f.amount || 0), 0)
    return {
      adm: s.adm,
      schoolId: SCHOOL_ID,
      classId: cls.id,
      name: s.name,
      studentClass: cls.name,
      doj: '2024-04-01',
      initials,
      photoUrl: `https://placehold.co/160x160/79A854/ffffff?text=${encodeURIComponent(initials)}`,
      email: `${s.adm}@student.biharinternational.edu.in`,
      phone: '+91 98000 00000',
      dueAmount: inr(currDue),
      lastFeeSync: currDue === 0 ? 'Current month paid' : 'Monthly fee due',
      subjectAttendance: seedAttendance(codes, codes.map((_, i) => s.rate - (i % 3) * 0.02)),
      exams: seedExams(cls.subjects, Number(s.adm) % 3),
      receipts: s.paid > 0
        ? [{ id: `RC-20261106-${s.adm}`, title: 'November Composite Fee', date: `${prevMonth}-06`, amount: inr(5500) }]
        : [],
    }
  })

  const buildLectures = () => {
    const slots = [
      { start24: '08:00', end24: '08:45' },
      { start24: '08:50', end24: '09:35' },
      { start24: '09:45', end24: '10:30' },
      { start24: '10:45', end24: '11:30' },
      { start24: '11:40', end24: '12:25' },
      { start24: '13:00', end24: '13:45' },
    ]
    const weekDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    const result: Row[] = []
    classes.forEach((cls) => {
      const subs = cls.subjects
      weekDays.forEach((day, dIdx) => {
        const daySlots = day === 'Sunday' ? slots.slice(0, 4) : day === 'Saturday' ? slots.slice(0, 5) : slots
        daySlots.forEach((slot, sIdx) => {
          const sub = subs[(dIdx + sIdx) % subs.length]
          const isSunday = day === 'Sunday'
          result.push({
            id: `LEC-${cls.id}-${day.slice(0, 3).toUpperCase()}-${sIdx + 1}`,
            schoolId: SCHOOL_ID,
            classId: cls.id,
            day,
            code: sub.code,
            name: isSunday ? `${sub.name} (Smart Class & Doubt Lab)` : sub.name,
            faculty: sub.faculty,
            teacherName: sub.faculty,
            start24: slot.start24,
            end24: slot.end24,
            room: isSunday ? 'Smart Room 102' : sub.room,
          })
        })
      })
    })
    return result
  }

  const lectures = buildLectures()

  const notices = [
    {
      id: 'NOT-BIH-001', schoolId: SCHOOL_ID, targetAudience: 'ALL', category: 'Event',
      title: 'Annual Sports Day', body: 'The annual sports day will be held on the school ground. Students should report in sports uniform by 8:00 AM.',
      author: 'Principal', date: dateStr(-2), unread: true, photoUrl: '',
    },
    {
      id: 'NOT-BIH-002', schoolId: SCHOOL_ID, targetAudience: 'ALL', category: 'Holiday',
      title: 'Winter Break Announcement', body: 'The school will remain closed for the winter break. Classes resume as per the academic calendar.',
      author: 'Principal', date: dateStr(-5), unread: true, photoUrl: '',
    },
    {
      id: 'NOT-BIH-003', schoolId: SCHOOL_ID, targetAudience: 'CLS-BIH-9A', category: 'Academic',
      title: 'Class 9-A Parent Meeting', body: 'A parent-teacher meeting for Class 9-A is scheduled this Saturday at 10:00 AM in Room 201.',
      author: 'Anita Kumari (Faculty)', date: dateStr(-1), unread: true, photoUrl: '',
    },
  ]

  const sampleAssignments = [
    { cls: 'CLS-BIH-9A', code: 'MTH09', name: 'Mathematics', title: 'Chapter 5 Exercises (Linear Equations)', desc: 'Solve all questions from Exercise 5.1 and 5.2 in your classwork notebook.', due: 1, marks: 20, teacher: 't101', teacherName: 'Anita Kumari' },
    { cls: 'CLS-BIH-9A', code: 'SCI09', name: 'General Science', title: 'Lab Report: Laws of Motion', desc: 'Write a structured lab report with velocity-time graphs from this week’s smart lab session.', due: 2, marks: 25, teacher: 't101', teacherName: 'Anita Kumari' },
    { cls: 'CLS-BIH-9A', code: 'ENG09', name: 'English', title: 'Grammar & Comprehension Worksheet', desc: 'Complete the active-passive voice exercises and passage summary in your workbook.', due: 3, marks: 15, teacher: 't101', teacherName: 'Anita Kumari' },
    { cls: 'CLS-BIH-9A', code: 'HIS09', name: 'History', title: 'World War I Essay', desc: 'Write a 500-word essay on the causes and timeline of World War I.', due: 4, marks: 30, teacher: 't101', teacherName: 'Anita Kumari' },
    { cls: 'CLS-BIH-9A', code: 'HIN09', name: 'Hindi', title: 'Kabir ke Dohe — Bhavarth', desc: 'Write the meaning and poetic summary of the first five Dohas from Chapter 3.', due: 5, marks: 20, teacher: 't101', teacherName: 'Anita Kumari' },
    { cls: 'CLS-BIH-9A', code: 'MTH09', name: 'Mathematics', title: 'Geometry Constructions Practice', desc: 'Construct triangles and angle bisectors with compass steps cleanly labeled.', due: 6, marks: 20, teacher: 't101', teacherName: 'Anita Kumari' },
    { cls: 'CLS-BIH-10A', code: 'SCI10', name: 'General Science', title: 'Chemical Reactions Worksheet', desc: 'Complete the worksheet on balancing equations and types of chemical reactions.', due: 1, marks: 20, teacher: 't102', teacherName: 'Ramesh Prasad' },
    { cls: 'CLS-BIH-10A', code: 'MTH10', name: 'Mathematics', title: 'Quadratic Equations Practice Set', desc: 'Solve Exercise 4.2 problems 1 through 10 showing complete factorization steps.', due: 2, marks: 25, teacher: 't102', teacherName: 'Ramesh Prasad' },
    { cls: 'CLS-BIH-10A', code: 'ENG10', name: 'English', title: 'Formal Letter & Editorial Draft', desc: 'Draft a formal letter to the municipal commissioner regarding campus road safety.', due: 3, marks: 15, teacher: 't102', teacherName: 'Ramesh Prasad' },
    { cls: 'CLS-BIH-10A', code: 'HIS10', name: 'History', title: 'Nationalism in India — Map Work', desc: 'Mark key freedom movement sessions and satyagraha centers on the outline map.', due: 5, marks: 20, teacher: 't102', teacherName: 'Ramesh Prasad' },
  ]

  const accounts: Row[] = [
    {
      id: randomUUID(), loginId: 'sup', displayName: 'Super Admin', role: 'super_admin',
      schoolId: null, managerLoginId: null, createdByLogin: 'setup',
      passwordHash: hashPasswordSync('99882'), active: true, mustChangePassword: false,
      createdAt: now, updatedAt: now,
    },
    {
      id: randomUUID(), loginId: 'admin', displayName: 'Main Admin', role: 'main_admin',
      schoolId: null, managerLoginId: null, createdByLogin: 'sup',
      passwordHash: hashPasswordSync('12345'), active: true, mustChangePassword: false,
      createdAt: now, updatedAt: now,
    },
    {
      id: randomUUID(), loginId: 'prin', displayName: 'Dr. Suresh Kumar', role: 'principal',
      schoolId: SCHOOL_ID, managerLoginId: null, createdByLogin: 'admin',
      passwordHash: hashPasswordSync('pass1'), active: true, mustChangePassword: false,
      createdAt: now, updatedAt: now,
    },
    ...teacherAccounts.map((t) => ({
      id: randomUUID(), loginId: t.id, displayName: t.name, role: 'teacher',
      schoolId: SCHOOL_ID, managerLoginId: null, createdByLogin: 'admin',
      passwordHash: hashPasswordSync(t.id), active: true, mustChangePassword: false,
      createdAt: now, updatedAt: now,
    })),
    ...studentAccounts.map((s) => ({
      id: randomUUID(), loginId: s.adm, displayName: s.name, role: 'student',
      schoolId: SCHOOL_ID, managerLoginId: null, createdByLogin: 'admin',
      passwordHash: hashPasswordSync(s.adm), active: true, mustChangePassword: false,
      createdAt: now, updatedAt: now,
    })),
    {
      id: randomUUID(), loginId: 'accc', displayName: 'Meena Devi', role: 'accountant',
      schoolId: SCHOOL_ID, managerLoginId: null, createdByLogin: 'admin',
      passwordHash: hashPasswordSync('acc1'), active: true, mustChangePassword: false,
      createdAt: now, updatedAt: now,
    },
    {
      id: randomUUID(), loginId: 'lib', displayName: 'Rakesh Pandey', role: 'librarian',
      schoolId: SCHOOL_ID, managerLoginId: null, createdByLogin: 'admin',
      passwordHash: hashPasswordSync('libr'), active: true, mustChangePassword: false,
      createdAt: now, updatedAt: now,
    },
  ]

  const schools: Row[] = [
    {
      schoolId: SCHOOL_ID,
      schoolName: SCHOOL_NAME,
      address: 'Boring Road, Patna, Bihar 800001',
      phone: '+91 612 234 5678',
      email: 'office@biharinternational.edu.in',
      principalName: 'Dr. Suresh Kumar',
      principalLoginId: 'prin',
      status: 'approved',
      requestedByLogin: 'admin',
      requestedByRole: 'main_admin',
      approvedByLogin: 'sup',
      createdAt: now,
      updatedAt: now,
    },
  ]

  const seededDrivers: Row[] = [
    {
      id: 'VAN-12',
      vanName: 'Morning Star Van #12',
      vehicle: 'PB-02-DR-4812',
      name: 'Mr. Harpreet Singh',
      phone: '+91 98765 43210',
      routeName: 'Route R-04 (Green Ave – Campus)',
      trackingUrl: 'https://maps.google.com/?q=25.612,85.137',
      stops: [
        { name: 'Green Avenue Gate #2', time: '07:45' },
        { name: 'Ranjit Avenue B-Block Market', time: '07:55' },
        { name: 'Lawrence Road Crossing', time: '08:05' },
        { name: 'Bihar International Main Campus', time: '08:20' },
      ],
      createdAt: now.toISOString(),
    },
    {
      id: 'VAN-07',
      vanName: 'Green Valley Shuttle #07',
      vehicle: 'BR-01-EV-7707',
      name: 'Mr. Sunil Yadav',
      phone: '+91 98350 22110',
      routeName: 'Route R-09 (Kankarbagh – Campus)',
      trackingUrl: 'https://maps.google.com/?q=25.594,85.158',
      stops: [
        { name: 'Kankarbagh Main Road', time: '07:35' },
        { name: 'Rajendra Nagar Terminal', time: '07:48' },
        { name: 'Dakbungalow Chowk', time: '08:02' },
        { name: 'Bihar International Main Campus', time: '08:18' },
      ],
      createdAt: now.toISOString(),
    },
  ]

  const seededTransport: Record<string, Row> = {
    '1001': {
      km: 4.5,
      from: 'Green Avenue Gate #2',
      driverId: 'VAN-12',
      vanName: 'Morning Star Van #12',
      driver: 'Mr. Harpreet Singh',
      driverPhone: '+91 98765 43210',
      vehicle: 'PB-02-DR-4812',
      routeName: 'Route R-04 (Green Ave – Campus)',
      trackingUrl: 'https://maps.google.com/?q=25.612,85.137',
      updatedAt: now.toISOString(),
    },
    '1002': {
      km: 6.0,
      from: 'Kankarbagh Main Road',
      driverId: 'VAN-07',
      vanName: 'Green Valley Shuttle #07',
      driver: 'Mr. Sunil Yadav',
      driverPhone: '+91 98350 22110',
      vehicle: 'BR-01-EV-7707',
      routeName: 'Route R-09 (Kankarbagh – Campus)',
      trackingUrl: 'https://maps.google.com/?q=25.594,85.158',
      updatedAt: now.toISOString(),
    },
    '1004': {
      km: 3.2,
      from: 'Lawrence Road Crossing',
      driverId: 'VAN-12',
      vanName: 'Morning Star Van #12',
      driver: 'Mr. Harpreet Singh',
      driverPhone: '+91 98765 43210',
      vehicle: 'PB-02-DR-4812',
      routeName: 'Route R-04 (Green Ave – Campus)',
      trackingUrl: 'https://maps.google.com/?q=25.612,85.137',
      updatedAt: now.toISOString(),
    },
  }

  const seededExtrasExams: Row[] = [
    {
      id: 'EX-CLS9-DEC',
      classId: 'CLS-BIH-9A',
      title: 'Monthly Evaluation - December',
      type: 'Unit Test',
      date: dateStr(-3),
      subjects: classes[0].subjects.map((s) => ({ code: s.code, name: s.name, max: 50 })),
      createdBy: 't101',
      createdAt: now.toISOString(),
      published: true,
    },
    {
      id: 'EX-CLS10-DEC',
      classId: 'CLS-BIH-10A',
      title: 'Pre-Board Evaluation - December',
      type: 'Pre-Board Exam',
      date: dateStr(-2),
      subjects: classes[1].subjects.map((s) => ({ code: s.code, name: s.name, max: 100 })),
      createdBy: 't102',
      createdAt: now.toISOString(),
      published: true,
    },
  ]

  const seededExtrasResults: Row[] = studentAccounts.map((s, sIdx) => {
    const cls = classes.find((c) => c.id === s.classId)!
    const isNine = cls.id === 'CLS-BIH-9A'
    const max = isNine ? 50 : 100
    return {
      id: `RES-${s.adm}-DEC`,
      examId: isNine ? 'EX-CLS9-DEC' : 'EX-CLS10-DEC',
      classId: cls.id,
      studentAdm: s.adm,
      studentName: s.name,
      subjects: cls.subjects.map((sub, idx) => ({
        code: sub.code,
        name: sub.name,
        max,
        obtained: Math.min(max, Math.round(max * (0.78 + ((sIdx + idx) % 4) * 0.04))),
      })),
      published: true,
      updatedAt: now.toISOString(),
    }
  })

  const octMonth = monthKeyOffset(-2)
  const seededSubscription: Row[] = [
    {
      id: 'SUB-2026-10',
      month: octMonth,
      plan: 'EduSphere Campus Pro',
      amount: 4999,
      status: 'paid',
      dueDate: `${octMonth}-10`,
      paidAt: `${octMonth}-05T09:30:00.000Z`,
      invoiceNo: 'INV-BIH-202610',
      breakdown: [
        { label: 'Core LMS & Attendance Cloud', amount: 2499 },
        { label: 'Smart Fees & Receipt Automation', amount: 1500 },
        { label: 'Live Van Telemetry & Alerts', amount: 1000 },
      ],
    },
    {
      id: 'SUB-2026-11',
      month: prevMonth,
      plan: 'EduSphere Campus Pro',
      amount: 4999,
      status: 'paid',
      dueDate: `${prevMonth}-10`,
      paidAt: `${prevMonth}-04T11:15:00.000Z`,
      invoiceNo: 'INV-BIH-202611',
      breakdown: [
        { label: 'Core LMS & Attendance Cloud', amount: 2499 },
        { label: 'Smart Fees & Receipt Automation', amount: 1500 },
        { label: 'Live Van Telemetry & Alerts', amount: 1000 },
      ],
    },
    {
      id: 'SUB-2026-12',
      month: currMonth,
      plan: 'EduSphere Campus Pro',
      amount: 4999,
      status: 'due',
      dueDate: `${currMonth}-15`,
      invoiceNo: 'INV-BIH-202612',
      breakdown: [
        { label: 'Core LMS & Attendance Cloud', amount: 2499 },
        { label: 'Smart Fees & Receipt Automation', amount: 1500 },
        { label: 'Live Van Telemetry & Alerts', amount: 1000 },
      ],
    },
    {
      id: 'SUB-2027-01',
      month: nextMonth,
      plan: 'EduSphere Campus Pro',
      amount: 4999,
      status: 'upcoming',
      dueDate: `${nextMonth}-10`,
      invoiceNo: 'INV-BIH-202701',
      breakdown: [
        { label: 'Core LMS & Attendance Cloud', amount: 2499 },
        { label: 'Smart Fees & Receipt Automation', amount: 1500 },
        { label: 'Live Van Telemetry & Alerts', amount: 1000 },
      ],
    },
  ]

  const extras: Row = {
    classwork: [],
    classes: [],
    leaves: [],
    profileRequests: [],
    transport: seededTransport,
    drivers: seededDrivers,
    elibrary: [],
    exams: seededExtrasExams,
    results: seededExtrasResults,
    notifications: [],
    messages: [],
    genders: {},
    attendanceSubmissions: [],
    subscription: seededSubscription,
  }

  const schoolData: Row[] = [
    {
      schoolId: SCHOOL_ID,
      data: { classes, teachers, students, notices, lectures, services, extras },
      updatedAt: now,
    },
  ]

  const assignments: Row[] = sampleAssignments.map((a) => ({
    id: randomUUID(),
    schoolId: SCHOOL_ID,
    classId: a.cls,
    subjectCode: a.code,
    subjectName: a.name,
    title: a.title,
    description: a.desc,
    dueDate: dateStr(a.due),
    maxMarks: a.marks,
    attachmentUrl: null,
    teacherLoginId: a.teacher,
    teacherName: a.teacherName,
    createdAt: now,
    updatedAt: now,
  }))

  return {
    tables: {
      portal_accounts: accounts,
      portal_auth_sessions: [],
      portal_schools: schools,
      portal_school_data: schoolData,
      portal_auth_attempts: [],
      portal_assignments: assignments,
      portal_files: [],
    },
  }
}

function getStore(): MockStore {
  const g = globalThis as MockGlobal
  if (!g.__portalMockStore) {
    g.__portalMockStore = createInitialStore()
  }
  return g.__portalMockStore
}

// --- SQL predicate evaluator for compiled Drizzle SQL conditions ---

type Token =
  | { type: 'ident'; value: string }
  | { type: 'param'; index: number }
  | { type: 'string'; value: string }
  | { type: 'number'; value: number }
  | { type: 'op'; value: string }
  | { type: 'punct'; value: string }

function tokenizeSql(input: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < input.length) {
    const ch = input[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === '$') {
      let j = i + 1
      while (j < input.length && /\d/.test(input[j])) j++
      tokens.push({ type: 'param', index: Number(input.slice(i + 1, j)) - 1 })
      i = j
      continue
    }
    if (ch === '"') {
      let j = i + 1
      let val = ''
      while (j < input.length && input[j] !== '"') {
        val += input[j]
        j++
      }
      tokens.push({ type: 'ident', value: val })
      i = j + 1
      continue
    }
    if (ch === "'") {
      let j = i + 1
      let val = ''
      while (j < input.length) {
        if (input[j] === "'" && input[j + 1] === "'") {
          val += "'"
          j += 2
        } else if (input[j] === "'") {
          j++
          break
        } else {
          val += input[j]
          j++
        }
      }
      tokens.push({ type: 'string', value: val })
      i = j
      continue
    }
    if (input.slice(i, i + 2) === '::') {
      tokens.push({ type: 'punct', value: '::' })
      i += 2
      continue
    }
    if (['<>', '!=', '<=', '>='].includes(input.slice(i, i + 2))) {
      tokens.push({ type: 'op', value: input.slice(i, i + 2) })
      i += 2
      continue
    }
    if (['=', '<', '>'].includes(ch)) {
      tokens.push({ type: 'op', value: ch })
      i++
      continue
    }
    if (['(', ')', ',', '.'].includes(ch)) {
      tokens.push({ type: 'punct', value: ch })
      i++
      continue
    }
    if (/[0-9]/.test(ch) || (ch === '-' && /[0-9]/.test(input[i + 1] ?? ''))) {
      let j = i + 1
      while (j < input.length && /[0-9.]/.test(input[j])) j++
      tokens.push({ type: 'number', value: Number(input.slice(i, j)) })
      i = j
      continue
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1
      while (j < input.length && /[A-Za-z0-9_]/.test(input[j])) j++
      tokens.push({ type: 'ident', value: input.slice(i, j) })
      i = j
      continue
    }
    i++
  }
  return tokens
}

function buildSqlToJsMap(table: unknown): Record<string, string> {
  const cols = getTableColumns(table as never)
  const map: Record<string, string> = {}
  for (const [jsKey, col] of Object.entries(cols)) {
    map[(col as { name: string }).name] = jsKey
  }
  return map
}

function evaluateWhere(whereSql: SQL | undefined, table: unknown, row: Row): boolean {
  if (!whereSql) return true
  const { sql: rawSql, params } = dialect.sqlToQuery(whereSql)
  if (!rawSql.trim()) return true
  const colMap = buildSqlToJsMap(table)
  const tokens = tokenizeSql(rawSql)
  let pos = 0

  const peek = () => tokens[pos]
  const consume = () => tokens[pos++]
  const matchWord = (word: string) => {
    const t = peek()
    if (t && t.type === 'ident' && t.value.toLowerCase() === word.toLowerCase()) {
      pos++
      return true
    }
    return false
  }
  const matchPunct = (p: string) => {
    const t = peek()
    if (t && t.type === 'punct' && t.value === p) {
      pos++
      return true
    }
    return false
  }

  function parseOr(): unknown {
    let left = parseAnd()
    while (matchWord('or')) {
      const right = parseAnd()
      left = Boolean(left) || Boolean(right)
    }
    return left
  }

  function parseAnd(): unknown {
    let left = parsePredicate()
    while (matchWord('and')) {
      const right = parsePredicate()
      left = Boolean(left) && Boolean(right)
    }
    return left
  }

  function normalizeCmp(v: unknown): unknown {
    if (v instanceof Date) return v.getTime()
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) {
      const ts = Date.parse(v)
      if (!Number.isNaN(ts)) return ts
    }
    return v
  }

  function parsePredicate(): unknown {
    if (matchWord('not')) {
      return !Boolean(parsePredicate())
    }
    const left = parsePrimary()
    if (matchWord('is')) {
      const isNot = matchWord('not')
      if (matchWord('null')) {
        const res = left === null || left === undefined
        return isNot ? !res : res
      }
    }
    if (matchWord('in')) {
      matchPunct('(')
      const list: unknown[] = []
      if (!matchPunct(')')) {
        do {
          list.push(parsePrimary())
        } while (matchPunct(','))
        matchPunct(')')
      }
      const normLeft = normalizeCmp(left)
      return list.some((item) => normalizeCmp(item) === normLeft)
    }
    const t = peek()
    if (t && t.type === 'op') {
      consume()
      const right = parsePrimary()
      const a = normalizeCmp(left)
      const b = normalizeCmp(right)
      if (t.value === '=') return a === b
      if (t.value === '<>' || t.value === '!=') return a !== b
      if (a == null || b == null) return false
      if (t.value === '<') return (a as number | string) < (b as number | string)
      if (t.value === '>') return (a as number | string) > (b as number | string)
      if (t.value === '<=') return (a as number | string) <= (b as number | string)
      if (t.value === '>=') return (a as number | string) >= (b as number | string)
    }
    return left
  }

  function parsePrimary(): unknown {
    let value: unknown
    if (matchPunct('(')) {
      value = parseOr()
      matchPunct(')')
    } else {
      const t = consume()
      if (!t) return undefined
      if (t.type === 'param') {
        value = params[t.index]
      } else if (t.type === 'string' || t.type === 'number') {
        value = t.value
      } else if (t.type === 'ident') {
        const lower = t.value.toLowerCase()
        if (lower === 'true') value = true
        else if (lower === 'false') value = false
        else if (lower === 'null') value = null
        else if (matchPunct('(')) {
          // Function call: lower(...), coalesce(...)
          const args: unknown[] = []
          if (!matchPunct(')')) {
            do {
              args.push(parseOr())
            } while (matchPunct(','))
            matchPunct(')')
          }
          if (lower === 'lower') {
            value = args[0] == null ? null : String(args[0]).toLowerCase()
          } else if (lower === 'coalesce') {
            value = args.find((a) => a !== null && a !== undefined) ?? null
          } else {
            value = args[0]
          }
        } else if (matchPunct('.')) {
          const colTok = consume()
          const colName = colTok?.type === 'ident' ? colTok.value : ''
          const jsKey = colMap[colName] ?? colName
          value = row[jsKey]
        } else {
          const jsKey = colMap[t.value] ?? t.value
          value = row[jsKey]
        }
      }
    }
    // Consume optional type casts like ::text or ::jsonb
    while (matchPunct('::')) {
      const castType = consume()
      if (castType?.type === 'ident' && castType.value.toLowerCase() === 'text' && value != null) {
        value = String(value)
      }
    }
    return value
  }

  return Boolean(parseOr())
}

function projectRow(row: Row, projection?: Record<string, unknown>): Row {
  if (!projection) return { ...row }
  const out: Row = {}
  for (const [alias, col] of Object.entries(projection)) {
    const colName = (col as { name?: string })?.name
    if (colName) {
      out[alias] = undefined
      for (const k of Object.keys(row)) {
        if (k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`) === colName) {
          out[alias] = row[k]
          break
        }
      }
    }
  }
  return out
}

function createOrderComparator(orderExprs: unknown[], table: unknown) {
  const colMap = buildSqlToJsMap(table)
  const specs = orderExprs.map((expr) => {
    const { sql } = dialect.sqlToQuery(expr as SQL)
    const isDesc = /\bdesc\b/i.test(sql)
    const matches = [...sql.matchAll(/"([^"]+)"/g)]
    const colName = matches[matches.length - 1]?.[1] ?? ''
    const jsKey = colMap[colName] ?? colName
    return { jsKey, isDesc }
  })
  return (a: Row, b: Row) => {
    for (const { jsKey, isDesc } of specs) {
      const va = a[jsKey] instanceof Date ? (a[jsKey] as Date).getTime() : a[jsKey]
      const vb = b[jsKey] instanceof Date ? (b[jsKey] as Date).getTime() : b[jsKey]
      if (va === vb) continue
      const cmp = (va as number | string) < (vb as number | string) ? -1 : 1
      return isDesc ? -cmp : cmp
    }
    return 0
  }
}

function getTableRows(table: unknown): Row[] {
  const name = getTableName(table as never)
  const store = getStore()
  if (!store.tables[name]) store.tables[name] = []
  return store.tables[name]
}

function createMockDb() {
  const base = {
    select(projection?: Record<string, unknown>) {
      return {
        from(table: unknown) {
          let whereExpr: SQL | undefined
          let orderExprs: unknown[] = []
          let limitCount: number | undefined

          const exec = async (): Promise<Row[]> => {
            let rows = getTableRows(table).filter((row) => evaluateWhere(whereExpr, table, row))
            if (orderExprs.length > 0) {
              rows = [...rows].sort(createOrderComparator(orderExprs, table))
            }
            if (typeof limitCount === 'number') {
              rows = rows.slice(0, limitCount)
            }
            return rows.map((row) => projectRow(row, projection))
          }

          const builder = {
            where(cond: SQL) {
              whereExpr = cond
              return builder
            },
            orderBy(...exprs: unknown[]) {
              orderExprs = exprs
              return builder
            },
            limit(n: number) {
              limitCount = n
              return builder
            },
            for() {
              return builder
            },
            then<TResult1 = Row[], TResult2 = never>(
              onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
              onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
            ) {
              return exec().then(onfulfilled, onrejected)
            },
          }
          return builder
        },
      }
    },

    insert(table: unknown) {
      return {
        values(input: Row | Row[]) {
          const items = Array.isArray(input) ? input : [input]
          let conflictMode: 'none' | 'ignore' | 'update' = 'none'
          let conflictUpdateSet: Record<string, unknown> | undefined
          let returningProj: Record<string, unknown> | undefined | null = null

          const exec = async (): Promise<Row[]> => {
            const tableName = getTableName(table as never)
            const rows = getTableRows(table)
            const now = new Date()
            const affected: Row[] = []

            for (const raw of items) {
              const record: Row = { ...raw }
              if ((tableName === 'portal_accounts' || tableName === 'portal_assignments' || tableName === 'portal_files') && !record.id) {
                record.id = randomUUID()
              }
              if ('createdAt' in getTableColumns(table as never) && !record.createdAt) {
                record.createdAt = now
              }
              if ('updatedAt' in getTableColumns(table as never) && !record.updatedAt) {
                record.updatedAt = now
              }
              if (tableName === 'portal_assignments' && record.description === undefined) {
                record.description = ''
              }

              // Check uniqueness conflicts per schema
              let existingIdx = -1
              if (tableName === 'portal_accounts') {
                const keySchool = String(record.schoolId ?? '')
                const keyLogin = String(record.loginId ?? '').toLowerCase()
                existingIdx = rows.findIndex(
                  (r) => String(r.schoolId ?? '') === keySchool && String(r.loginId ?? '').toLowerCase() === keyLogin,
                )
              } else if (tableName === 'portal_schools' || tableName === 'portal_school_data') {
                existingIdx = rows.findIndex((r) => r.schoolId === record.schoolId)
              } else if (tableName === 'portal_auth_sessions') {
                existingIdx = rows.findIndex((r) => r.tokenHash === record.tokenHash)
              } else if (tableName === 'portal_auth_attempts') {
                existingIdx = rows.findIndex((r) => r.attemptKey === record.attemptKey)
              } else if (tableName === 'portal_assignments') {
                existingIdx = rows.findIndex((r) => r.id === record.id)
              }

              if (existingIdx !== -1) {
                if (conflictMode === 'ignore') {
                  continue
                }
                if (conflictMode === 'update') {
                  const existing = rows[existingIdx]
                  if (tableName === 'portal_school_data') {
                    const existingData = (existing.data && typeof existing.data === 'object' ? existing.data : {}) as Row
                    const incomingData = (record.data && typeof record.data === 'object' ? record.data : {}) as Row
                    existing.data = { ...existingData, ...incomingData }
                    existing.updatedAt = now
                  } else if (tableName === 'portal_auth_attempts') {
                    const windowMs = 15 * 60 * 1000
                    const started = existing.windowStartedAt instanceof Date ? existing.windowStartedAt.getTime() : 0
                    const expired = started < now.getTime() - windowMs
                    const nextAttempts = expired ? 1 : Number(existing.attempts ?? 0) + 1
                    existing.attempts = nextAttempts
                    existing.windowStartedAt = expired ? now : existing.windowStartedAt
                    if (nextAttempts >= 8) {
                      existing.lockedUntil = new Date(now.getTime() + windowMs)
                    }
                  } else if (conflictUpdateSet) {
                    for (const [k, v] of Object.entries(conflictUpdateSet)) {
                      if (v !== undefined && typeof (v as { queryChunks?: unknown }).queryChunks === 'undefined') {
                        existing[k] = v
                      }
                    }
                  }
                  affected.push(existing)
                  continue
                }
                const err = new Error('duplicate key value violates unique constraint') as Error & { code?: string }
                err.code = '23505'
                throw err
              }

              rows.push(record)
              affected.push(record)
            }

            if (returningProj === null) return []
            return affected.map((r) => projectRow(r, returningProj ?? undefined))
          }

          const builder = {
            onConflictDoNothing() {
              conflictMode = 'ignore'
              return builder
            },
            onConflictDoUpdate(opts: { target: unknown; set: Record<string, unknown> }) {
              conflictMode = 'update'
              conflictUpdateSet = opts.set
              return builder
            },
            returning(projection?: Record<string, unknown>) {
              returningProj = projection
              return builder
            },
            then<TResult1 = Row[], TResult2 = never>(
              onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
              onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
            ) {
              return exec().then(onfulfilled, onrejected)
            },
          }
          return builder
        },
      }
    },

    update(table: unknown) {
      return {
        set(values: Record<string, unknown>) {
          let whereExpr: SQL | undefined
          let returningProj: Record<string, unknown> | undefined | null = null

          const exec = async (): Promise<Row[]> => {
            const rows = getTableRows(table)
            const matched: Row[] = []
            for (const row of rows) {
              if (evaluateWhere(whereExpr, table, row)) {
                for (const [k, v] of Object.entries(values)) {
                  if (v !== undefined) row[k] = v
                }
                matched.push(row)
              }
            }
            if (returningProj === null) return []
            return matched.map((r) => projectRow(r, returningProj ?? undefined))
          }

          const builder = {
            where(cond: SQL) {
              whereExpr = cond
              return builder
            },
            returning(projection?: Record<string, unknown>) {
              returningProj = projection
              return builder
            },
            then<TResult1 = Row[], TResult2 = never>(
              onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
              onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
            ) {
              return exec().then(onfulfilled, onrejected)
            },
          }
          return builder
        },
      }
    },

    delete(table: unknown) {
      let whereExpr: SQL | undefined
      let returningProj: Record<string, unknown> | undefined | null = null

      const exec = async (): Promise<Row[]> => {
        const rows = getTableRows(table)
        const removed: Row[] = []
        for (let i = rows.length - 1; i >= 0; i--) {
          if (evaluateWhere(whereExpr, table, rows[i])) {
            removed.unshift(rows[i])
            rows.splice(i, 1)
          }
        }
        if (returningProj === null) return []
        return removed.map((r) => projectRow(r, returningProj ?? undefined))
      }

      const builder = {
        where(cond: SQL) {
          whereExpr = cond
          return builder
        },
        returning(projection?: Record<string, unknown>) {
          returningProj = projection
          return builder
        },
        then<TResult1 = Row[], TResult2 = never>(
          onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          return exec().then(onfulfilled, onrejected)
        },
      }
      return builder
    },
  }

  const api: typeof base & {
    transaction<T>(fn: (tx: typeof base) => Promise<T>): Promise<T>
  } = {
    ...base,
    async transaction<T>(fn: (tx: typeof base) => Promise<T>): Promise<T> {
      const store = getStore()
      const snapshot = new Map<string, Row[]>()
      for (const [k, rows] of Object.entries(store.tables)) {
        snapshot.set(
          k,
          rows.map((r) => structuredCloneSafe(r)),
        )
      }
      try {
        return await fn(api)
      } catch (err) {
        for (const [k, rows] of snapshot.entries()) {
          store.tables[k] = rows
        }
        throw err
      }
    },
  }
  return api
}

function structuredCloneSafe(row: Row): Row {
  const out: Row = {}
  for (const [k, v] of Object.entries(row)) {
    if (v instanceof Date) out[k] = new Date(v.getTime())
    else if (v instanceof Uint8Array || Buffer.isBuffer(v)) out[k] = Buffer.from(v)
    else if (v && typeof v === 'object') out[k] = JSON.parse(JSON.stringify(v))
    else out[k] = v
  }
  return out
}

export const mockPool = {
  async query(text: string, params: unknown[] = []) {
    const store = getStore()
    const files = store.tables.portal_files ?? (store.tables.portal_files = [])
    if (/SELECT\s+name,\s*content_type,\s*data\s+FROM\s+portal_files/i.test(text)) {
      const [id, schoolId] = params
      const found = files.find((f) => f.id === id && f.schoolId === schoolId)
      return {
        rows: found
          ? [{ name: found.name, content_type: found.contentType, data: found.data }]
          : [],
      }
    }
    if (/INSERT\s+INTO\s+portal_files/i.test(text)) {
      const [schoolId, name, contentType, size, data, uploadedBy] = params
      const id = randomUUID()
      files.push({
        id,
        schoolId,
        name,
        contentType,
        size,
        data,
        uploadedBy,
        createdAt: new Date(),
      })
      return { rows: [{ id }] }
    }
    return { rows: [] }
  },
  async connect() {
    return {
      query: mockPool.query,
      release: () => {},
    }
  },
  async end() {},
}

export const mockDb = createMockDb()
