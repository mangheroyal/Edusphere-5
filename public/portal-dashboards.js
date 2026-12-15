/** EduSphere dashboards for every role, built from a shared set of themed components. */
const formatPct = value => `${Math.round(Number(value) || 0)}%`;
const formatInr = value => `INR ${Number(value || 0).toLocaleString('en-IN')}`;

function esRing(pct, size = 76) {
  const value = Math.max(0, Math.min(100, Number(pct) || 0));
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return `<div class="relative shrink-0" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="-rotate-90" aria-hidden="true">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#dcefee" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#2a9d99" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - value / 100)}"/>
    </svg>
    <span class="absolute inset-0 flex items-center justify-center text-[11.5px] font-extrabold text-[color:var(--es-ink)]">${formatPct(value)}</span>
  </div>`;
}

function esBanner({ title, sub, avatar }) {
  const { formattedTime } = getLiveTimeInfo();
  return `<section class="es-banner">
    <div class="es-banner__text">
      <h1 class="es-banner__title">${title}</h1>
      <p class="es-banner__sub">${sub}</p>
      <span id="live-clock-pill" class="es-clock"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> ${formattedTime}</span>
    </div>
    <img class="es-banner__avatar" src="/avatars/${avatar}.png" alt="" width="220" height="220">
  </section>`;
}

function esStat({ label, body, icon, tone = '', foot = '', footTone = '', onclick = '', wide = false }) {
  const tag = onclick ? 'button type="button"' : 'div';
  const end = onclick ? 'button' : 'div';
  return `<${tag} ${onclick ? `onclick="${onclick}"` : ''} class="es-card es-stat ${wide ? 'es-stat--wide' : ''}">
    <span class="es-stat__label">${label}</span>
    <div class="flex items-center justify-between gap-2 mt-2">
      <div class="min-w-0">${body}</div>
      ${icon ? `<span class="es-stat__icon ${tone ? 'es-stat__icon--' + tone : ''}"><i data-lucide="${icon}" class="w-5 h-5"></i></span>` : ''}
    </div>
    ${foot ? `<div class="es-stat__foot ${footTone === 'ok' ? 'es-stat__foot--ok' : ''}">${foot}</div>` : ''}
  </${end}>`;
}

function esTile({ title, meta = '', icon, tone, onclick }) {
  return `<button type="button" onclick="${onclick}" class="es-tile es-tile--${tone}">
    <span class="es-tile__icon"><i data-lucide="${icon}" class="w-5 h-5"></i></span>
    <span><span class="es-tile__title block">${title}</span>${meta ? `<span class="es-tile__meta block mt-0.5">${meta}</span>` : ''}</span>
  </button>`;
}

function esPanel(title, body, action = '') {
  return `<section class="es-card es-panel"><div class="es-panel__head"><h2 class="es-panel__title">${title}</h2>${action}</div>${body}</section>`;
}

function esBar(pct, label, right) {
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  const tone = v >= 75 ? '' : v >= 50 ? 'es-bar--warn' : 'es-bar--bad';
  return `<div class="py-2"><div class="flex items-center justify-between text-[12px] font-bold text-[color:var(--es-ink)] mb-1.5"><span>${label}</span><span>${right}</span></div><div class="es-bar ${tone}"><span style="width:${Math.max(3, v)}%"></span></div></div>`;
}

function esWeekdayName(date = new Date()) {
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][date.getDay()];
}

function esParseMin(time24) {
  if (!time24 || !time24.includes(':')) return -1;
  const [h, m] = time24.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : -1;
}

function esLectureStatusInfo(start24, end24, now = new Date()) {
  const s = esParseMin(start24);
  const e = esParseMin(end24);
  if (s < 0) return { label: 'Scheduled', cls: 'es-badge' };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const effectiveEnd = e > s ? e : s + 45;
  if (nowMin >= s && nowMin < effectiveEnd) {
    const left = effectiveEnd - nowMin;
    return { label: `Live • ${left}m left`, cls: 'es-badge bg-emerald-100 text-emerald-800 border border-emerald-300/70' };
  }
  if (nowMin >= effectiveEnd) {
    return { label: 'Done', cls: 'es-badge opacity-70' };
  }
  const wait = s - nowMin;
  if (wait <= 90) {
    return { label: `In ${wait}m`, cls: 'es-badge es-badge--warn' };
  }
  return { label: 'Upcoming', cls: 'es-badge' };
}

function esNextLecture(lectures) {
  const now = new Date();
  const dayIdx = (now.getDay() + 6) % 7;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let best = null;
  let bestDiff = Infinity;
  lectures.forEach(l => {
    const d = DAYS_OF_WEEK.indexOf(l.day);
    if (d < 0 || !l.start24) return;
    const [h, m] = l.start24.split(':').map(Number);
    let diff = (d - dayIdx) * 1440 + (h * 60 + m - nowMin);
    if (diff < 0) diff += 7 * 1440;
    if (diff < bestDiff) { best = l; bestDiff = diff; }
  });
  return best;
}

function esAssignmentList(limit = 4, canDelete = false, classId = null) {
  const items = getTeacherAssignments()
    .filter(a => assignmentDaysLeft(a.dueDate) >= 0 && (!classId || a.classId === classId))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, limit);
  return items.length ? items.map(a => renderAssignmentRow(a, canDelete)).join('') : '<p class="es-empty">No homework due. Enjoy the break!</p>';
}

function esInitialLabel(rating) {
  return rating >= 90 ? 'Excellent' : rating >= 75 ? 'Good' : rating >= 50 ? 'Needs focus' : 'At risk';
}

// ------------------------------------------------------------------ Student
function renderStudentDashboardView(school, student) {
  const att = calculateStudentAttendanceStats(student);
  const pct = Math.max(0, Math.min(100, Number(att.pctNum ?? att.percentage) || 0));
  const lectures = state.db.lectures
    .filter(lecture => lecture.schoolId === school.id && lecture.classId === student.classId)
    .sort((a, b) => DAYS_OF_WEEK.indexOf(a.day) - DAYS_OF_WEEK.indexOf(b.day) || String(a.start24 || '').localeCompare(String(b.start24 || '')));
  const todayLectures = lectures.filter(lecture => lecture.day === esWeekdayName());
  const assignments = getTeacherAssignments()
    .filter(assignment => assignment.classId === student.classId && assignmentDaysLeft(assignment.dueDate) >= 0)
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  const dueThisWeek = assignments.filter(assignment => assignmentDaysLeft(assignment.dueDate) < 7).length;
  const month = new Date().toLocaleDateString('en-US', { month: 'long' });
  const feeMonth = toLocalDateStr().slice(0, 7);
  const liveDue = Array.isArray(serviceData?.fees)
    ? serviceData.fees
        .filter(fee => fee.studentAdm === student.adm && fee.month === feeMonth)
        .reduce((sum, fee) => sum + Math.max(0, Number(fee.amount || 0) - (fee.paid ? Number(fee.amount || 0) : Number(fee.paidAmount || 0))), 0)
    : null;
  const dueNumeric = liveDue === null ? Number(String(student.dueAmount || 'INR 0').replace(/[^0-9.]/g, '')) || 0 : liveDue;
  const dueAmount = `INR ${dueNumeric.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const cleared = dueNumeric === 0;
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const { formattedTime } = getLiveTimeInfo();
  const scheduleRows = todayLectures.length
    ? todayLectures.map((lecture) => {
        const st = esLectureStatusInfo(lecture.start24, lecture.end24);
        return `<div class="es-row"><span class="es-time">${escapeHtml(formatTime12h(lecture.start24))}</span><span class="es-dot" aria-hidden="true"></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${escapeHtml(lecture.name || 'Class')}</p><p class="es-row__sub">${escapeHtml(lecture.room || 'Room not provided')}${lecture.teacherName ? ` &bull; ${escapeHtml(lecture.teacherName)}` : ''}</p></div><span class="${st.cls} shrink-0" data-live-lecture-start="${escapeHtml(lecture.start24 || '')}" data-live-lecture-end="${escapeHtml(lecture.end24 || '')}">${escapeHtml(st.label)}</span></div>`;
      }).join('')
    : '<p class="es-empty">No class schedule has been published for today.</p>';

  return `<div class="space-y-5 animate-in">
    <section class="es-banner es-student-hero">
      <div class="es-banner__text">
        <p data-live-date class="text-xs font-bold text-[color:var(--es-teal-700)]">${escapeHtml(dateLabel)}</p>
        <h1 class="es-banner__title mt-1">Welcome, ${escapeHtml(student.name)}!</h1>
        <p class="es-banner__sub">${escapeHtml(student.studentClass || 'Student')} &bull; ${escapeHtml(student.adm)}</p>
        <span id="live-clock-pill" class="es-clock"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true"></span> ${escapeHtml(formattedTime)}</span>
      </div>
      <img class="es-banner__avatar" src="/avatars/student.png" alt="" width="220" height="220">
    </section>

    <section class="es-student-overview" aria-label="Student summary">
      <button type="button" class="es-card es-student-overview__card es-student-overview__attendance" onclick="navigatePortal('attendance')">
        <span class="es-student-overview__title">Attendance</span>
        <div class="es-student-overview__attendance-row"><div class="es-student-overview__ring">${esRing(pct, 52)}</div><div class="es-student-overview__attendance-copy"><strong>${escapeHtml(esInitialLabel(pct))}</strong><span>${Number(att.attendedCount) || 0} / ${Number(att.totalEvaluated) || 0} Classes Attended</span></div></div>
      </button>
      <button type="button" class="es-card es-student-overview__card es-student-overview__classwork" onclick="navigatePortal('assignments')">
        <span class="es-student-overview__title">Homework </span>
        <span class="es-student-overview__classwork-row"><span><strong>${dueThisWeek}</strong><span>assignment${dueThisWeek === 1 ? '' : 's'} due</span></span><span class="es-student-overview__icon es-student-overview__icon--blue"><i data-lucide="notebook-pen" aria-hidden="true"></i></span></span>
      </button>
    </section>

    <button type="button" class="es-card es-student-fee-card" onclick="navigatePortal('fees')">
      <span class="es-student-fee-card__heading">Fee Status</span>
      <span class="es-student-fee-card__row"><strong class="${cleared ? 'is-paid' : ''}">${cleared ? 'All fees are paid' : `${escapeHtml(month)} Fee: ${escapeHtml(dueAmount)} due`}</strong><i data-lucide="wallet" aria-hidden="true"></i></span>
    </button>

    <section class="es-card es-panel" aria-labelledby="student-schedule-title">
      <div class="es-panel__head"><div><h2 id="student-schedule-title" class="es-panel__title">Today&apos;s schedule</h2><p class="text-[11px] text-[color:var(--es-ink-soft)] mt-1">${todayLectures.length} ${todayLectures.length === 1 ? 'class' : 'classes'} scheduled</p></div><button type="button" class="es-chip" onclick="navigatePortal('timetable')">Full timetable</button></div>
      <div class="es-timeline">${scheduleRows}</div>
    </section>

  </div>`;
}

// ------------------------------------------------------------------ Teacher
function esClassAttendanceToday(students, todayStr) {
  let present = 0, total = 0, absentStudents = 0;
  students.forEach(s => {
    const status = s.subjectAttendance?.DAILY?.[todayStr];
    if (!status) return;
    total++;
    if (status === 'present') present++;
    if (status === 'absent') absentStudents++;
  });
  return { pct: total ? (present / total) * 100 : 0, present, total, absentStudents, marked: total > 0 };
}

function renderTeacherDashboardView(school, teacher) {
  const { dateStr: todayStr } = getLiveTimeInfo();
  const students = getSchoolStudents(school.id).filter(s => !teacher.assignedClassId || s.classId === teacher.assignedClassId);
  const lectures = getSchoolLectures(school.id).filter(l => !teacher.assignedClassId || l.classId === teacher.assignedClassId);
  const cls = getSchoolClasses(school.id).find(c => c.id === teacher.assignedClassId);
  const att = esClassAttendanceToday(students, todayStr);
  const next = esNextLecture(lectures);
  const today = lectures.filter(l => l.day === esWeekdayName()).sort((a, b) => a.start24.localeCompare(b.start24));
  const selfStatus = (teacher.selfAttendance && teacher.selfAttendance[todayStr]) || null;
  const published = getTeacherAssignments().filter(a => !teacher.assignedClassId || a.classId === teacher.assignedClassId).length;
  const unread = getUnreadNoticeCount();

  return `<div class="space-y-5 animate-in">
    ${esBanner({ title: `Welcome, Teacher ${escapeHtml(teacher.name)}!`, sub: `(${cls ? escapeHtml(cls.name + ' ' + cls.section) : 'All classes'}) &bull; ${escapeHtml(teacher.id)}`, avatar: 'teacher' })}
    <div class="es-stats">
      ${esStat({ label: 'Class Attendance Today', onclick: "navigatePortal('teacher-attendance')", body: `<div class="flex items-center gap-2">${esRing(att.pct)}<span class="text-[11.5px] font-bold text-[color:var(--es-ink-soft)]">${att.marked ? `${att.present}/${students.length} marked` : 'Not marked'}</span></div>`, foot: att.marked ? `Absent: ${att.absentStudents} student${att.absentStudents === 1 ? '' : 's'}` : 'Tap to take attendance', footTone: att.marked && !att.absentStudents ? 'ok' : '' })}
      ${esStat({ label: 'Published Homework', onclick: "navigatePortal('teacher-assignments')", icon: 'notebook-pen', tone: 'blue', body: `<p class="es-stat__value">${published}</p><p class="text-[11.5px] font-semibold text-[color:var(--es-ink-soft)] mt-1">assignments live</p>` })}
      ${esStat({ label: 'Upcoming Lecture', onclick: "navigatePortal('teacher-lectures')", icon: 'presentation', tone: 'blue', body: next ? `<p class="text-[12.5px] font-extrabold leading-tight">${escapeHtml(next.name)}</p><p class="text-[11px] font-semibold text-[color:var(--es-ink-soft)] mt-1">${escapeHtml(next.day.slice(0, 3))} ${formatTime12h(next.start24)} &bull; ${escapeHtml(next.room)}</p>` : `<p class="text-[12.5px] font-bold text-[color:var(--es-ink-soft)]">Nothing scheduled</p>` })}
      ${esStat({ label: 'Notices', onclick: "navigatePortal('notices')", icon: 'megaphone', tone: 'green', body: `<p class="es-stat__value">${unread}</p><p class="text-[11.5px] font-semibold text-[color:var(--es-ink-soft)] mt-1">new</p>` })}
    </div>

    <section class="es-card px-4 py-3 flex items-center justify-between gap-2">
      <div><p class="text-[13px] font-extrabold">Today's Faculty Check-in</p><p class="text-[11px] text-[color:var(--es-ink-soft)]">Same-day self attendance</p></div>
      <div class="flex items-center gap-1.5">
        <button onclick="markTeacherSelfAttendance('present')" class="px-3 py-1.5 rounded-xl text-xs font-bold ${selfStatus === 'present' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700'}">Present</button>
        <button onclick="markTeacherSelfAttendance('absent')" class="px-3 py-1.5 rounded-xl text-xs font-bold ${selfStatus === 'absent' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700'}">Absent</button>
      </div>
    </section>

    ${esPanel("Today's Schedule", today.length ? today.map(l => { const st = esLectureStatusInfo(l.start24, l.end24); return `<div class="es-row"><span class="es-time">${formatTime12h(l.start24)}</span><span class="es-dot"></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${escapeHtml(l.name)}</p><p class="es-row__sub">${escapeHtml(l.room)}</p></div><span class="${st.cls} shrink-0" data-live-lecture-start="${escapeHtml(l.start24 || '')}" data-live-lecture-end="${escapeHtml(l.end24 || '')}">${escapeHtml(st.label)}</span></div>`; }).join('') : '<p class="es-empty">No lectures today.</p>', `<button class="es-chip" onclick="navigatePortal('teacher-lectures')">Details</button>`)}
    ${esPanel('Recent Homework', esAssignmentList(3, false), `<button class="es-chip" onclick="navigatePortal('teacher-assignments')">View all</button>`)}
  </div>`;
}

// ---------------------------------------------------------------- Principal
function renderPrincipalDashboardView(school) {
  const { dateStr: todayStr } = getLiveTimeInfo();
  const classes = getSchoolClasses(school.id);
  const students = getSchoolStudents(school.id);
  const teachers = getSchoolTeachers(school.id);
  const notices = state.db.notices.filter(n => n.schoolId === school.id);
  const stats = students.map(s => Number(calculateStudentAttendanceStats(s).pctNum) || 0);
  const overall = stats.length ? stats.reduce((a, b) => a + b, 0) / stats.length : 0;
  const teachersPresent = teachers.filter(t => t.selfAttendance && t.selfAttendance[todayStr] === 'present').length;
  const teachersAbsent = teachers.filter(t => t.selfAttendance && t.selfAttendance[todayStr] === 'absent').length;
  const teacherPct = teachers.length ? (teachersPresent / teachers.length) * 100 : 0;
  const received = serviceData.fees.filter(f => f.paid).reduce((s, f) => s + f.amount, 0);
  const pending = serviceData.fees.filter(f => !f.paid).reduce((s, f) => s + f.amount, 0);

  const classBars = classes.map(c => {
    const list = students.filter(s => s.classId === c.id);
    const avg = list.length ? list.reduce((a, s) => a + (Number(calculateStudentAttendanceStats(s).pctNum) || 0), 0) / list.length : 0;
    return esBar(avg, `${escapeHtml(c.name)} (${escapeHtml(c.section)})`, formatPct(avg));
  }).join('');

  return `<div class="space-y-5 animate-in">
    ${esBanner({ title: `Welcome, Principal ${escapeHtml(school.principalName)}!`, sub: `(${escapeHtml(school.name)})`, avatar: 'principal' })}
    <div class="es-stats">
      ${esStat({ label: 'Overall School Attendance', onclick: "navigatePortal('principal-classes')", body: `<div class="flex items-center gap-2">${esRing(overall)}</div>`, foot: `Total Students: ${students.length}`, footTone: 'ok' })}
      ${esStat({ label: 'Teacher Availability', onclick: "navigatePortal('principal-teachers')", icon: 'users', tone: 'blue', body: `<p class="es-stat__value">${formatPct(teacherPct)}</p><p class="text-[11.5px] font-semibold text-[color:var(--es-ink-soft)] mt-1">Present</p>`, foot: `Absent: ${teachersAbsent} teacher${teachersAbsent === 1 ? '' : 's'}` })}
      ${esStat({ label: 'Financial Summary', onclick: "navigatePortal('principal-fees')", icon: 'badge-indian-rupee', tone: 'green', body: `<p class="text-[17px] font-extrabold leading-tight">${formatInr(received)}</p><p class="text-[11px] font-semibold text-[color:var(--es-ink-soft)] mt-1">Received</p>`, foot: `Pending: ${formatInr(pending)}` })}
      ${esStat({ label: 'Active Notices', onclick: "navigatePortal('notices')", icon: 'megaphone', tone: 'amber', body: `<p class="es-stat__value">${notices.length}</p><p class="text-[11.5px] font-semibold text-[color:var(--es-ink-soft)] mt-1">active</p>` })}
    </div>

    <section>
      <h2 class="es-section-title">Quick Access</h2>
      <div class="es-tiles">
        ${esTile({ title: 'Manage Staff', meta: `${teachers.length} teachers`, icon: 'users-round', tone: 'teal', onclick: "navigatePortal('principal-teachers')" })}
        ${esTile({ title: 'Classes & Students', meta: `${classes.length} classes`, icon: 'building-2', tone: 'blue', onclick: "navigatePortal('principal-classes')" })}
        ${esTile({ title: 'Post School Notice', icon: 'megaphone', tone: 'yellow', onclick: 'openPostNoticeModal()' })}
        ${esTile({ title: 'Class Fees', meta: 'Installments', icon: 'wallet', tone: 'purple', onclick: "navigatePortal('principal-fees')" })}
        ${esTile({ title: 'Verify Fee Receipt', icon: 'badge-check', tone: 'blue', onclick: "navigatePortal('receipt-verification')" })}
      </div>
    </section>

    ${esPanel('Class Attendance', classBars || '<p class="es-empty">Add classes to see attendance.</p>', `<button class="es-chip" onclick="navigatePortal('principal-classes')">Details</button>`)}
    ${esPanel('Recent Notices', notices.slice(0, 4).map(n => `<div class="es-row"><span class="es-row__icon"><i data-lucide="megaphone" class="w-5 h-5"></i></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${escapeHtml(n.title)}</p><p class="es-row__sub">${escapeHtml(n.date)}</p></div><button class="es-chip" onclick="openNoticeDetailModal('${escapeHtml(n.id)}')">Details</button></div>`).join('') || '<p class="es-empty">No notices posted yet.</p>', `<button class="es-chip" onclick="navigatePortal('notices')">View all</button>`)}
  </div>`;
}

// --------------------------------------------------------------- Accountant
function renderAccountantDashboard(school) {
  const fees = serviceData.fees;
  const paid = fees.filter(f => f.paid);
  const unpaid = fees.filter(f => !f.paid);
  const receivedTotal = paid.reduce((s, f) => s + f.amount, 0);
  const pendingTotal = unpaid.reduce((s, f) => s + f.amount, 0);
  const total = receivedTotal + pendingTotal;
  const thisMonth = toLocalDateStr().slice(0, 7);
  const overdue = unpaid.filter(f => f.month < thisMonth).reduce((s, f) => s + f.amount, 0);
  const rate = total ? (receivedTotal / total) * 100 : 0;
  const recentGroups = new Map();
  paid.forEach(fee => {
    const key = `${fee.studentAdm}:${fee.month}`;
    const entry = recentGroups.get(key) || { ...fee, amount: 0, labels: [] };
    entry.amount += Number(fee.amount) || 0;
    entry.labels.push(fee.label);
    entry.receiptNo ||= fee.receiptNo;
    recentGroups.set(key, entry);
  });
  const recentTransactions = [...recentGroups.values()].sort((a, b) => String(b.paidAt || '').localeCompare(String(a.paidAt || '')));
  const byClass = {};
  fees.forEach(f => {
    const stu = serviceData.students.find(s => s.adm === f.studentAdm);
    const key = (stu && (stu.studentClass || stu.classId)) || 'Unassigned';
    byClass[key] = byClass[key] || { paid: 0, total: 0 };
    byClass[key].total += f.amount;
    if (f.paid) byClass[key].paid += f.amount;
  });
  const name = (state.session.inspectedProfile?.role === 'accountant' ? state.session.inspectedProfile.name : '') || state.session.displayName || state.session.userId;

  return `<div class="space-y-5 animate-in">
    ${esBanner({ title: `Welcome, Accountant ${escapeHtml(name)}!`, sub: `(${escapeHtml(school.name)} Finance Dept.)`, avatar: 'accountant' })}
    <div class="es-stats">
      ${esStat({ label: 'Total Fees Received', onclick: 'fxShowTransactions()', icon: 'banknote', tone: 'green', body: `<p class="text-[18px] font-extrabold leading-tight">${formatInr(receivedTotal)}</p>`, foot: `Collected: ${formatPct(rate)}`, footTone: 'ok' })}
      ${esStat({ label: 'Pending Dues', icon: 'hourglass', tone: 'rose', body: `<p class="text-[18px] font-extrabold leading-tight">${formatInr(pendingTotal)}</p>`, foot: `Overdue: ${formatInr(overdue)}` })}
      ${esStat({ label: 'Fee Items', icon: 'receipt-text', tone: 'blue', body: `<p class="es-stat__value">${fees.length}</p>` })}
      ${esStat({ label: 'Students Billed', icon: 'users', tone: 'amber', body: `<p class="es-stat__value">${new Set(fees.map(f => f.studentAdm)).size}</p>` })}
    </div>

    <section>
      <h2 class="es-section-title">Quick Access</h2>
      <div class="es-tiles">
        ${esTile({ title: 'Add Fee Item', icon: 'file-plus-2', tone: 'teal', onclick: "navigatePortal('ledger')" })}
        ${esTile({ title: 'Verify Payments', icon: 'badge-check', tone: 'blue', onclick: "navigatePortal('receipt-tools')" })}
        ${esTile({ title: 'Export Ledger', meta: 'Download CSV', icon: 'download', tone: 'yellow', onclick: 'exportServiceFees()' })}
        ${esTile({ title: 'Notices', icon: 'megaphone', tone: 'purple', onclick: "navigatePortal('notices')" })}
      </div>
    </section>

    ${esPanel('Recent Transactions', recentTransactions.slice(0, 5).map(f => `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title truncate">${escapeHtml(serviceStudentName(f.studentAdm))}</p><p class="es-row__sub truncate">${escapeHtml(f.month)} &bull; ${escapeHtml(f.labels.join(', '))} &bull; ${escapeHtml(f.receiptNo || 'Receipt pending')}</p></div><span class="es-badge">${formatInr(f.amount)}</span></div>`).join('') || '<p class="es-empty">No payments received yet.</p>', `<button class="es-chip" onclick="fxShowTransactions()">View all</button>`)}
    ${esPanel('Fee Collection Progress (Class-wise)', Object.entries(byClass).map(([cls, v]) => { const p = v.total ? (v.paid / v.total) * 100 : 0; return esBar(p, escapeHtml(cls), formatPct(p)); }).join('') || '<p class="es-empty">No fee records yet.</p>')}
  </div>`;
}

// ---------------------------------------------------------------- Librarian
function renderLibrarianDashboard(school) {
  const issues = serviceData.issues;
  const active = issues.filter(i => !i.returned);
  const today = toLocalDateStr();
  const overdue = active.filter(i => i.renewalDate < today);
  const fines = serviceData.fees.filter(f => f.issueId);
  const collected = fines.filter(f => f.paid).reduce((s, f) => s + f.amount, 0);
  const outstanding = fines.filter(f => !f.paid).reduce((s, f) => s + f.amount, 0);
  const name = (state.session.inspectedProfile?.role === 'librarian' ? state.session.inspectedProfile.name : '') || state.session.displayName || state.session.userId;
  const lateDays = i => Math.max(1, Math.round((new Date(today) - new Date(i.renewalDate)) / 86400000));
  const classOf = adm => { const s = serviceData.students.find(x => x.adm === adm); return s ? (s.studentClass || s.classId || '') : ''; };

  return `<div class="space-y-5 animate-in">
    ${esBanner({ title: `Welcome, Librarian ${escapeHtml(name)}!`, sub: `(${escapeHtml(school.name)} Library)`, avatar: 'librarian' })}
    <div class="es-stats">
      ${esStat({ label: 'Books Currently Issued', onclick: "navigatePortal('books')", icon: 'book-open-check', tone: 'blue', body: `<p class="es-stat__value">${active.length}</p>`, foot: `Overdue: ${overdue.length}` })}
      ${esStat({ label: 'Total Issue Records', onclick: "navigatePortal('books')", icon: 'library', tone: 'amber', body: `<p class="es-stat__value">${issues.length}</p>`, foot: `Returned: ${issues.length - active.length}`, footTone: 'ok' })}
      ${esStat({ label: 'Fines Collected', icon: 'banknote', tone: 'green', body: `<p class="text-[18px] font-extrabold leading-tight">${formatInr(collected)}</p>` })}
      ${esStat({ label: 'Fines Pending', icon: 'hourglass', tone: 'rose', body: `<p class="text-[18px] font-extrabold leading-tight">${formatInr(outstanding)}</p>` })}
    </div>

    <section>
      <h2 class="es-section-title">Quick Access</h2>
      <div class="es-tiles">
        ${esTile({ title: 'Issue Book', icon: 'book-plus', tone: 'teal', onclick: "navigatePortal('books')" })}
        ${esTile({ title: 'Return Book', icon: 'book-check', tone: 'blue', onclick: "navigatePortal('books')" })}
        ${esTile({ title: 'Add Fine', icon: 'badge-indian-rupee', tone: 'yellow', onclick: "navigatePortal('books')" })}
        ${esTile({ title: 'Notices', icon: 'megaphone', tone: 'purple', onclick: "navigatePortal('notices')" })}
      </div>
    </section>

    ${esPanel('Recently Issued Books', issues.slice(0, 4).map(i => `<div class="es-row"><span class="es-row__icon"><i data-lucide="book-open" class="w-5 h-5"></i></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${escapeHtml(i.title)}</p><p class="es-row__sub truncate">${escapeHtml(serviceStudentName(i.studentAdm))}</p></div><span class="es-badge ${i.returned ? '' : 'es-badge--warn'}">${i.returned ? 'Returned' : 'Issued'}</span></div>`).join('') || '<p class="es-empty">No books issued yet.</p>', `<button class="es-chip" onclick="navigatePortal('books')">View all</button>`)}
    ${esPanel('Overdue Notices', overdue.slice(0, 4).map(i => `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title truncate">${escapeHtml(serviceStudentName(i.studentAdm))}</p><p class="es-row__sub truncate">${escapeHtml(classOf(i.studentAdm))} &bull; ${escapeHtml(i.title)}</p></div><span class="es-badge es-badge--bad">${lateDays(i)}d late</span></div>`).join('') || '<p class="es-empty">Nothing is overdue.</p>')}
  </div>`;
}
