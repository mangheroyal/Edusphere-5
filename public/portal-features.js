/**
 * EduSphere feature pack: classwork / syllabus tracker, leave, van, e-library, class-wise fees with
 * PDF receipts, exam entry, library issue flow, timetable, photo notices, gender avatars and centered dialogs.
 * Loaded after the main portal script so it can extend it.
 */
let extras = { classwork: [], classes: [], drivers: [], leaves: [], transport: {}, elibrary: [], exams: [], results: [], subscription: [], notifications: [], messages: [], genders: {}, loaded: false };
const FX = {
  cwDate: toLocalDateStr(), cwMonth: new Date().getMonth(), cwYear: new Date().getFullYear(), cwClassId: null,
  feeClassId: null, feeAdm: null, feeYear: new Date().getFullYear(), feeOpen: null, feeStatus: 'all',
  libClass: null, libAdm: null, elPub: null, elClass: null, ttDay: null, vanClass: null, vanSearch: '',
  selectedVanId: null, vanAssignStop: '', vanAssignKm: '4.5', expandedSubId: null,
  teacherPreviewId: null, staffPreviewId: null, askedGender: false, notifShown: {}, resultClass: null, resultExam: null,
  feeHistory: false, feeHistoryMode: 'recent', preserveFeeHistory: false, elSubject: null,
  attendanceDraft: {}, teacherFeeAdm: null, receiptSearch: ''
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const h = value => escapeHtml(value);
const fxCard = 'es-card p-4 space-y-3';

// ----------------------------------------------------------------------------- data
async function loadExtras() {
  try {
    const response = await fetch('/api/portal-extras', { cache: 'no-store' });
    if (!response.ok) return;
    const data = await response.json();
    extras = { classwork: [], classes: [], drivers: [], leaves: [], profileRequests: [], transport: {}, elibrary: [], exams: [], results: [], subscription: [], notifications: [], messages: [], genders: {}, ...data, loaded: true };
  } catch (error) { /* offline: keep the last known data */ }
}
async function extraAction(body) {
  const response = await fetch('/api/portal-extras', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Unable to save.');
  await loadExtras();
}
const _fxLoadServices = loadServices;
loadServices = async function () { await _fxLoadServices(); await loadExtras(); };

async function fxUpload(files) {
  const uploaded = [];
  for (const file of files) {
    const form = new FormData();
    form.append('file', file);
    const response = await fetch('/api/portal-files', { method: 'POST', body: form });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Upload failed.');
    uploaded.push({ url: result.url, name: result.name });
  }
  return uploaded;
}

// ----------------------------------------------------------------------------- shared UI
function fxBack(label = 'Dashboard', view = 'dashboard') {
  return `<button type="button" onclick="navigatePortal('${view}')" class="es-chip"><i data-lucide="arrow-left" class="w-3.5 h-3.5 mr-1"></i>${label}</button>`;
}
function fxHero(title, sub, icon) {
  return `<section class="es-card p-4 flex items-center justify-between gap-3"><div class="min-w-0"><h1 class="text-[17px] font-extrabold text-[color:var(--es-ink)]">${title}</h1><p class="text-[12px] text-[color:var(--es-ink-soft)] mt-0.5">${sub}</p></div><span class="es-stat__icon"><i data-lucide="${icon}" class="w-5 h-5"></i></span></section>`;
}
function fxAlert(title, message) {
  openModal(`<div class="p-6 text-center space-y-3"><span class="mx-auto w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center"><i data-lucide="alert-triangle" class="w-6 h-6"></i></span><h3 class="text-base font-extrabold text-[color:var(--es-ink)]">${h(title)}</h3><p class="text-xs text-[color:var(--es-ink-soft)] leading-relaxed">${h(message)}</p><button type="button" onclick="closeModal()" class="fx-btn w-full">Got it</button></div>`);
}
function fxViewImage(url, allowZoom = true) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-3';
  root.innerHTML = `<div class="relative flex h-full w-full items-center justify-center overflow-hidden" role="dialog" aria-modal="true" aria-label="Photo viewer"><a href="${h(url)}" download class="absolute right-2 top-2 z-10 rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-900 shadow-lg"><i data-lucide="download" class="mr-1 inline h-4 w-4"></i>Download</a><button type="button" onclick="closeModal()" aria-label="Close photo" class="absolute left-2 top-2 z-10 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-900 shadow-lg">Close</button>${allowZoom ? `<div class="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-white p-1 shadow-lg"><button type="button" data-photo-zoom="-0.5" aria-label="Zoom out photo" class="rounded-lg px-3 py-2 text-sm font-bold text-slate-900">−</button><button type="button" data-photo-zoom="0.5" aria-label="Zoom in photo" class="rounded-lg px-3 py-2 text-sm font-bold text-slate-900">+</button></div>` : ''}<img data-photo-viewer-image src="${h(url)}" alt="Uploaded photo" class="max-h-full max-w-full object-contain" style="touch-action:${allowZoom ? 'none' : 'auto'};transform-origin:center;transition:transform 120ms ease-out"></div>`;
  refreshLucideIcons();

  if (!allowZoom) return;
  const image = root.querySelector('[data-photo-viewer-image]');
  let zoom = 1;
  let initialDistance = 0;
  let initialZoom = 1;
  const pointers = new Map();
  const applyZoom = () => {
    image.style.transform = `scale(${zoom})`;
    image.style.cursor = zoom > 1 ? 'zoom-out' : 'zoom-in';
  };
  root.querySelectorAll('[data-photo-zoom]').forEach(button => {
    button.addEventListener('click', () => {
      zoom = Math.max(1, Math.min(2, zoom + Number(button.dataset.photoZoom)));
      applyZoom();
    });
  });
  image.addEventListener('pointerdown', event => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [first, second] = [...pointers.values()];
      initialDistance = Math.hypot(first.x - second.x, first.y - second.y);
      initialZoom = zoom;
    }
    if (event.pointerType === 'touch') event.preventDefault();
  });
  image.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId) || pointers.size < 2) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const [first, second] = [...pointers.values()];
    if (initialDistance > 0) {
      zoom = Math.max(1, Math.min(2, initialZoom * Math.hypot(first.x - second.x, first.y - second.y) / initialDistance));
      applyZoom();
    }
    event.preventDefault();
  });
  const endPointer = event => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) initialDistance = 0;
  };
  image.addEventListener('pointerup', endPointer);
  image.addEventListener('pointercancel', endPointer);
}
function fxAppend(html, section) {
  const i = html.lastIndexOf('</div>');
  return i < 0 ? html + section : html.slice(0, i) + section + html.slice(i);
}
function fxTiles(items) {
  return `<section><h2 class="es-section-title">More</h2><div class="es-tiles">${items.map(([title, icon, tone, view]) => esTile({ title, icon, tone, onclick: `navigatePortal('${view}')` })).join('')}</div></section>`;
}
const fxStudentOf = adm => state.db.students.find(s => s.schoolId === state.session.schoolId && s.adm === adm);
const fxTeacherSelf = () => {
  const targetId = state.session?.inspectedProfile?.role === 'teacher' ? state.session.inspectedProfile.id : state.session?.userId;
  return state.db.teachers.find(t => t.schoolId === state.session.schoolId && t.id === targetId);
};
const fxSchool = () => state.db.schools.find(s => s.id === state.session.schoolId) || {};
const fxClassLabel = c => `${c.name}${c.section ? ' (' + c.section + ')' : ''}`;
function fxClassOptions(classes, selected) {
  return classes.map(c => `<option value="${h(c.id)}" ${c.id === selected ? 'selected' : ''}>${h(fxClassLabel(c))}</option>`).join('');
}

// ----------------------------------------------------------------------------- centered dialogs and toasts
function openModal(htmlContent) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4';
  root.innerHTML = `<div class="bg-white w-full max-w-md sm:max-w-lg md:max-w-xl rounded-3xl shadow-2xl border border-slate-100 max-h-[88vh] flex flex-col overflow-hidden animate-in" role="dialog" aria-modal="true">${htmlContent}</div>`;
  refreshLucideIcons();
}
function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.className = 'fixed inset-0 z-50 hidden';
  root.innerHTML = '';
}

// ----------------------------------------------------------------------------- gender and avatars
const AVATARS = {
  student: { male: 'student', female: 'student-female' }, teacher: { male: 'teacher-male', female: 'teacher' },
  principal: { male: 'principal-male', female: 'principal' }, accountant: { male: 'accountant', female: 'accountant-female' },
  librarian: { male: 'librarian-male', female: 'librarian' }
};
const DEFAULT_GENDER = { student: 'male', teacher: 'female', principal: 'female', accountant: 'male', librarian: 'female' };
function genderOf(role, id) {
  const stored = (extras.genders || {})[id];
  if (stored) return stored;
  if (role === 'student') return (fxStudentOf(id) || {}).gender || '';
  if (role === 'teacher') return (state.db.teachers.find(t => t.id === id) || {}).gender || '';
  return '';
}
function esBanner({ title, sub, avatar }) {
  const { formattedTime } = getLiveTimeInfo();
  const s = state.session;
  const id = avatar === 'student' && s.inspectedStudentAdm
    ? s.inspectedStudentAdm
    : (s.inspectedProfile && s.inspectedProfile.role === avatar ? s.inspectedProfile.id : s.userId);
  const gender = genderOf(avatar, id) || DEFAULT_GENDER[avatar] || 'male';
  const file = (AVATARS[avatar] || {})[gender] || avatar;
  return `<section class="es-banner">
    <div class="es-banner__text">
      <h1 class="es-banner__title">${title}</h1>
      <p class="es-banner__sub">${sub}</p>
      <span id="live-clock-pill" class="es-clock"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> ${formattedTime}</span>
    </div>
    <img class="es-banner__avatar" src="/avatars/${file}.png" alt="" width="220" height="220">
  </section>`;
}
function fxInjectGender(formSelector) {
  const form = document.querySelector(formSelector);
  const submit = form && form.querySelector('button[type="submit"]');
  if (!submit || document.getElementById('fx-gender')) return;
  submit.insertAdjacentHTML('beforebegin', `<div><label class="block text-[11px] font-bold text-slate-700 mb-1">Gender (sets the dashboard character)</label><select id="fx-gender" required class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"><option value="" disabled selected>Select gender</option><option value="male">Male</option><option value="female">Female</option></select></div>`);
}
const _fxOpenAddStudent = openAddStudentToClassModal;
openAddStudentToClassModal = function (classId) { _fxOpenAddStudent(classId); fxInjectGender('form[onsubmit^="saveNewStudentToClass"]'); };
const _fxSaveStudent = saveNewStudentToClass;
saveNewStudentToClass = function (e, classId) {
  const gender = (document.getElementById('fx-gender') || {}).value;
  const list = state.db.students;
  list.push = function (...items) { items.forEach(item => { item.gender = gender; }); return Array.prototype.push.apply(this, items); };
  try { _fxSaveStudent(e, classId); } finally { delete list.push; }
};
const _fxOpenAddTeacher = openAddTeacherModal;
openAddTeacherModal = function () {
  _fxOpenAddTeacher();
  fxInjectGender('form[onsubmit^="saveNewTeacher"]');
  document.querySelectorAll('#modal-root label').forEach(l => { if (l.textContent.trim() === 'Assigned Class') l.textContent = 'Class Teacher Of'; });
};
const _fxSaveTeacher = saveNewTeacher;
saveNewTeacher = function (e) {
  const gender = (document.getElementById('fx-gender') || {}).value;
  const list = state.db.teachers;
  list.unshift = function (...items) { items.forEach(item => { item.gender = gender; }); return Array.prototype.unshift.apply(this, items); };
  try { _fxSaveTeacher(e); } finally { delete list.unshift; }
};

// ----------------------------------------------------------------------------- navigation additions
function fxOpenPortalSwitcher() {
  openModal(`<div class="p-5 space-y-4"><div><h2 class="text-base font-extrabold">Switch portal</h2><p class="mt-1 text-xs leading-relaxed text-[color:var(--es-ink-soft)]">You will be signed out first. Continue with the account for the portal you need.</p></div><button type="button" onclick="switchPortalAccountType('student')" class="es-card w-full p-4 flex items-center justify-between text-left"><span><strong class="block text-sm">Student Portal</strong><span class="text-xs text-[color:var(--es-ink-soft)]">Student sign-in</span></span><i data-lucide="chevron-right" class="w-4 h-4"></i></button><button type="button" onclick="switchPortalAccountType('faculty')" class="es-card w-full p-4 flex items-center justify-between text-left"><span><strong class="block text-sm">School Staff Portals</strong><span class="text-xs text-[color:var(--es-ink-soft)]">Teacher, principal, accountant and librarian</span></span><i data-lucide="chevron-right" class="w-4 h-4"></i></button><button type="button" onclick="closeModal()" class="es-chip w-full justify-center">Cancel</button></div>`);
}
Object.assign(ROLE_ROUTES.student, { classwork: 'syllabus', leave: 'leave', van: 'van', elibrary: 'e-library' });
Object.assign(ROLE_ROUTES.teacher, { 'teacher-classwork': 'todays-work', 'teacher-leaves': 'leaves', 'teacher-van': 'van', 'teacher-weekly': 'timetable', 'teacher-fees': 'fee-verification' });
Object.assign(ROLE_ROUTES.principal, { 'principal-classwork': 'syllabus', 'principal-leaves': 'leaves', 'principal-van': 'van', 'principal-subscription': 'subscription' });
Object.assign(ROLE_ROUTES.librarian, { 'elibrary-manage': 'e-library' });
Object.assign(ROLE_ROUTES.accountant, { 'accountant-van': 'van' });
(function extendNav() {
  const n = PORTAL_NAV;
  n.student.tabs[1][3].push('classwork', 'leave');
  n.student.tabs[3][3].push('elibrary');
  n.student.tabs[4][3].push('van');
  n.student.drawer.splice(2, 0, ['classwork', 'Syllabus Tracker', 'book-marked'], ['leave', 'Apply Leave', 'calendar-off']);
  n.student.drawer.splice(8, 0, ['elibrary', 'E-Library', 'book-open'], ['van', 'Van & Transport', 'bus']);
  n.student.subTabs.splice(1, 0, ['classwork', 'Syllabus', ['classwork']]);
  n.student.subTabs.push(['leave', 'Leave', ['leave']]);
  n.teacher.tabs[1][3].push('teacher-classwork', 'teacher-leaves', 'teacher-van');
  n.teacher.drawer.splice(1, 0, ['teacher-classwork', "Today's Work", 'book-marked'], ['teacher-leaves', 'Leave Requests', 'calendar-off'], ['teacher-van', 'Van & Transport', 'bus']);
  n.teacher.drawer.find(d => d[0] === 'teacher-lectures')[1] = 'Timetable & Lectures';
  n.teacher.subTabs.splice(1, 0, ['teacher-classwork', "Today's Work", ['teacher-classwork']]);
  n.teacher.subTabs.push(['teacher-leaves', 'Leaves', ['teacher-leaves']], ['teacher-weekly', 'My Timetable', ['teacher-weekly']], ['teacher-fees', 'Fee Verification', ['teacher-fees']]);
  n.principal.tabs[1][3].push('principal-classwork', 'principal-leaves', 'principal-van');
  n.principal.drawer.splice(3, 0, ['principal-classwork', 'Syllabus Tracker', 'book-marked'], ['principal-leaves', 'Leave Requests', 'calendar-off'], ['principal-van', 'Van & Transport', 'bus']);
  n.librarian.tabs[1][3].push('elibrary-manage');
  n.librarian.drawer.splice(2, 0, ['elibrary-manage', 'E-Library Catalogue', 'book-open']);
  n.accountant.drawer[1][1] = 'Class-wise Fees';
  n.accountant.drawer.splice(2, 0, ['accountant-van', 'Van & Transport', 'bus']);
  n.accountant.tabs[1][1] = 'Fees';
})();

const _fxRenderServiceSettings = renderServiceSettings;
renderServiceSettings = function () {
  const html = _fxRenderServiceSettings();
  const effectiveRole = state.session?.inspectedProfile?.role || state.session?.role;
  return effectiveRole === 'accountant'
    ? fxAppend(html, '<button type="button" onclick="navigatePortal(\'receipt-tools\')" class="es-chip justify-center">Receipt setup & verification</button>')
    : html;
};
const _fxActiveView = renderPortalActiveView;
renderPortalActiveView = function (school) {
  const { role, userId, inspectedStudentAdm, inspectedProfile, activeView } = state.session;
  const effectiveRole = inspectedStudentAdm ? 'student' : (inspectedProfile?.role || role);
  if (effectiveRole === 'student') {
    const targetAdm = inspectedStudentAdm || (inspectedProfile?.role === 'student' ? inspectedProfile.id : userId);
    const student = fxStudentOf(targetAdm);
    if (student) {
      if (activeView === 'tests') return renderOnlineTestsPage(false);
      if (activeView === 'classwork') return renderSyllabusPage(student.classId, false, 'student');
      if (activeView === 'leave') return renderStudentLeaveView(student);
      if (activeView === 'van') return renderStudentVanView(student);
      if (activeView === 'elibrary') return renderStudentELibrary(student);
    }
  } else if (effectiveRole === 'accountant' && activeView === 'accountant-van') {
    return renderVanManager();
  } else if (effectiveRole === 'accountant' && activeView === 'receipt-tools') {
    return renderReceiptTools();
  } else if (effectiveRole === 'teacher') {
    if (activeView === 'teacher-tests') return renderOnlineTestsPage(true);
    if (activeView === 'teacher-classwork') return renderTeacherClasswork();
    if (activeView === 'teacher-leaves') return renderLeaveInbox();
    if (activeView === 'teacher-van') return renderVanManager();
    if (activeView === 'teacher-weekly') return renderTeacherWeeklyTimetable();
    if (activeView === 'teacher-fees') return renderTeacherFeeVerification();
  } else if (effectiveRole === 'principal') {
    if (activeView === 'receipt-verification') return renderReceiptVerificationPage();
    if (activeView === 'principal-subscription') return renderPrincipalSubscriptionView(school);
    if (activeView === 'principal-classwork') return renderSyllabusPage(null, true, 'principal');
    if (activeView === 'principal-leaves') return renderLeaveInbox();
    if (activeView === 'principal-van') return renderVanManager();
  } else if (effectiveRole === 'librarian' && activeView === 'elibrary-manage') {
    return renderELibraryManager();
  }
  return _fxActiveView(school);
};

// Online tests
function fxOnlineTestCard(test, teacher) {
  const attempts = extras.testAttempts || [];
  const attempt = !teacher && attempts.find(item => item.testId === test.id);
  const details = test.type === 'mcq' ? `${(test.questions || []).length} questions` : 'External test';
  const action = teacher
    ? `<span class="es-badge">Published</span>`
    : attempt
      ? `<span class="es-badge">${Number(attempt.score)}/${Number(attempt.total)} submitted</span>`
      : test.type === 'link'
        ? `<a class="es-chip" href="${h(test.url)}" target="_blank" rel="noopener noreferrer">Open test</a>`
        : `<button type="button" class="es-chip" onclick="fxStartOnlineTest('${h(test.id)}')">Start test</button>`;
  return `<article class="es-row"><span class="es-row__icon"><i data-lucide="${test.type === 'mcq' ? 'list-checks' : 'external-link'}" class="w-5 h-5" aria-hidden="true"></i></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(test.title)}</p><p class="es-row__sub">${h(details)}</p></div>${action}</article>`;
}
function fxOnlineTestPanel(teacher, classId) {
  const tests = (extras.onlineTests || []).filter(test => !classId || test.classId === classId).slice(0, 4);
  const list = tests.length ? tests.map(test => fxOnlineTestCard(test, teacher)).join('') : '<p class="es-empty">No online tests have been published yet.</p>';
  const destination = teacher ? 'teacher-tests' : 'tests';
  const more = `<div class="flex justify-center pt-3"><button type="button" class="es-chip" onclick="navigatePortal('${destination}')">${teacher ? 'More tests' : 'More tests'}</button></div>`;
  const action = teacher
    ? `<button type="button" class="es-chip" onclick="navigatePortal('teacher-tests')">Manage tests</button>`
    : `<button type="button" class="es-chip" onclick="navigatePortal('tests')">View all</button>`;
  return esPanel('Online Tests', list + more, action);
}
function fxOnlineTestQuestionEditor(index) {
  return `<fieldset class="online-test-question rounded-2xl border border-[color:var(--es-line)] p-3"><legend class="px-1 text-xs font-extrabold">Question ${index + 1}</legend><div class="flex flex-col gap-2"><label class="fx-label">Question text<input name="prompt" maxlength="500" required class="fx-input" placeholder="Enter the question"></label><div class="grid grid-cols-1 gap-2 sm:grid-cols-2">${['A', 'B', 'C', 'D'].map((label, option) => `<label class="fx-label">Option ${label}<input name="option${option}" maxlength="200" required class="fx-input" placeholder="Option ${label}"></label>`).join('')}</div><label class="fx-label">Correct answer<select name="correctIndex" required class="fx-input">${['A', 'B', 'C', 'D'].map((label, option) => `<option value="${option}">Option ${label}</option>`).join('')}</select></label></div></fieldset>`;
}
function fxAddOnlineTestQuestion() {
  const list = document.getElementById('online-test-questions');
  if (!list || list.children.length >= 20) return;
  list.insertAdjacentHTML('beforeend', fxOnlineTestQuestionEditor(list.children.length));
}
function fxToggleOnlineTestFields(select) {
  const isMcq = select.value === 'mcq';
  document.getElementById('online-test-link-fields')?.classList.toggle('hidden', isMcq);
  document.getElementById('online-test-mcq-fields')?.classList.toggle('hidden', !isMcq);
}
function renderOnlineTestsPage(teacher) {
  const tests = extras.onlineTests || [];
  const testForm = teacher ? `<form onsubmit="fxCreateOnlineTest(event)" class="${fxCard}"><h2 class="text-sm font-extrabold">Create a test</h2><label class="fx-label" for="online-test-title">Test title<input id="online-test-title" name="title" maxlength="100" required class="fx-input" placeholder="e.g. Fractions practice"></label><label class="fx-label" for="online-test-class">Class<select id="online-test-class" name="classId" required class="fx-input">${(extras.classes || []).map(item => `<option value="${h(item.id)}" ${item.id === teacher.assignedClassId ? 'selected' : ''}>${h(item.name || item.id)}${item.section ? ` · ${h(item.section)}` : ''}</option>`).join('')}</select></label><label class="fx-label" for="online-test-type">Test format<select id="online-test-type" name="type" class="fx-input" onchange="fxToggleOnlineTestFields(this)"><option value="link">Add a test link</option><option value="mcq">Create multiple-choice questions</option></select></label><div id="online-test-link-fields"><label class="fx-label" for="online-test-url">Test link<input id="online-test-url" name="url" type="url" maxlength="600" class="fx-input" placeholder="https://"></label></div><div id="online-test-mcq-fields" class="hidden flex-col gap-3"><div id="online-test-questions" class="flex flex-col gap-3">${fxOnlineTestQuestionEditor(0)}</div><button type="button" class="es-chip self-start" onclick="fxAddOnlineTestQuestion()">Add question</button></div><button type="submit" class="fx-btn w-full">Publish test to my class</button></form>` : '';
  const list = tests.length ? tests.map(test => fxOnlineTestCard(test, teacher)).join('') : '<p class="es-empty">No online tests have been published yet.</p>';
  return `<div class="space-y-4 animate-in">${fxBack(teacher ? 'Teacher Dashboard' : 'Student Dashboard')}${fxHero('Online Tests', teacher ? `${tests.length} tests for your assigned class` : 'Tests published for your class', 'file-check-2')}${testForm}<section class="es-card p-4"><h2 class="es-section-title mb-3">${teacher ? 'Published tests' : 'Available tests'}</h2><div class="divide-y divide-[color:var(--es-line)]">${list}</div></section></div>`;
}
function fxStartOnlineTest(testId) {
  const test = (extras.onlineTests || []).find(item => item.id === testId && item.type === 'mcq');
  if (!test || !Array.isArray(test.questions) || !test.questions.length) return;
  const questions = test.questions.map((question, index) => `<fieldset class="rounded-2xl border border-[color:var(--es-line)] p-3"><legend class="px-1 text-xs font-extrabold">Question ${index + 1}</legend><p class="mb-2 text-sm font-semibold">${h(question.prompt)}</p><div class="flex flex-col gap-2">${(question.options || []).map((option, optionIndex) => `<label class="flex items-start gap-2 text-xs"><input type="radio" name="online-answer-${index}" value="${optionIndex}" ${optionIndex === 0 ? 'required' : ''}><span>${h(option)}</span></label>`).join('')}</div></fieldset>`).join('');
  openModal(`<form onsubmit="fxSubmitOnlineTest(event, '${h(test.id)}')" class="flex max-h-[88vh] flex-col gap-3 overflow-y-auto p-4"><h2 class="text-base font-extrabold">${h(test.title)}</h2><p class="text-xs text-[color:var(--es-ink-soft)]">${questions.length} multiple-choice questions</p>${questions}<button type="submit" class="fx-btn w-full">Submit answers</button><button type="button" onclick="closeModal()" class="es-chip justify-center">Cancel</button></form>`);
}
async function fxSubmitOnlineTest(event, testId) {
  event.preventDefault();
  const form = event.currentTarget;
  const test = (extras.onlineTests || []).find(item => item.id === testId);
  const answers = test?.questions?.map((_, index) => Number(form.querySelector(`input[name="online-answer-${index}"]:checked`)?.value));
  if (!answers || answers.some(answer => !Number.isInteger(answer))) { showToast('Answer every question before submitting.', 'error'); return; }
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    await extraAction({ action: 'submit-online-test', testId, answers });
    const attempt = (extras.testAttempts || []).find(item => item.testId === testId);
    closeModal();
    render();
    showToast(attempt ? `Test submitted: ${attempt.score}/${attempt.total}.` : 'Test submitted.', 'success');
  } catch (error) { showToast(error.message, 'error'); submit.disabled = false; }
}
async function fxCreateOnlineTest(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const type = form.elements.type.value;
  const questions = type === 'mcq' ? [...form.querySelectorAll('.online-test-question')].map(question => ({
    prompt: question.elements.prompt.value,
    options: [0, 1, 2, 3].map(index => question.elements[`option${index}`].value),
    correctIndex: Number(question.elements.correctIndex.value),
  })) : [];
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    await extraAction({ action: 'create-online-test', classId: form.elements.classId.value, title: form.elements.title.value, type, url: form.elements.url.value, questions });
    render();
    showToast('Test published for your class.', 'success');
  } catch (error) { showToast(error.message, 'error'); submit.disabled = false; }
}

// dashboard add-ons
function fxStudentVisibleFeeMonths(now = new Date()) {
  return new Set([-1, 0, 1].map(offset => fxMonthKey(now.getFullYear(), now.getMonth() + offset)));
}
const _fxStudentDash = renderStudentDashboardView;
renderStudentDashboardView = function (school, student) {
  const now = new Date();
  const visibleMonths = fxStudentVisibleFeeMonths(now);
  const currMonthKey = fxMonthKey(now.getFullYear(), now.getMonth());
  const studentFees = serviceData.fees.filter(f => String(f.studentAdm) === String(student.adm) && visibleMonths.has(f.month));
  const currPending = fxMonthBalance(studentFees.filter(f => f.month === currMonthKey));
  const pendingFees = currPending > 0 ? currPending : fxMonthBalance(studentFees);
  const visible = { ...student, dueAmount: `INR ${pendingFees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, exams: (student.exams || []).filter(e => e.published !== false) };
  const teacher = state.db.teachers.find(t => t.schoolId === school.id && t.assignedClassId === student.classId);
  let html = _fxStudentDash(school, visible);
  const studentQuickAccess = `<section aria-label="Quick access"><div class="es-tiles">
    ${esTile({ title: 'Results', icon: 'trophy', tone: 'teal', onclick: "navigatePortal('results')" })}
    ${esTile({ title: 'Library', icon: 'library', tone: 'purple', onclick: "navigatePortal('library')" })}
    ${esTile({ title: 'Syllabus Tracker', icon: 'book-marked', tone: 'blue', onclick: "navigatePortal('classwork')" })}
    <button id="student-quick-access-more-button" type="button" class="es-tile es-tile--yellow" aria-label="Open all quick access buttons" onclick="navigatePortal('student-more')"><span class="es-tile__icon"><i data-lucide="ellipsis" class="w-5 h-5" aria-hidden="true"></i></span><span><span class="es-tile__title block">More</span></span></button>
  </div></section>`;
  const scheduleMarker = '<section class="es-card es-panel" aria-labelledby="student-schedule-title">';
  if (html.includes(scheduleMarker)) html = html.replace(scheduleMarker, studentQuickAccess + scheduleMarker);
  const notices = getVisibleNoticesForSession().slice(0, 3);
  const notificationRows = notices.length
    ? notices.map(notice => `<button type="button" class="es-row w-full text-left" onclick="openNoticeDetailModal('${h(notice.id)}')"><span class="es-row__icon"><i data-lucide="${notice.unread ? 'bell-ring' : 'bell'}" class="w-5 h-5" aria-hidden="true"></i></span><span class="min-w-0 flex-1"><span class="es-row__title block truncate">${h(notice.title)}</span><span class="es-row__sub block truncate">${h(notice.body || notice.date || 'School announcement')}</span></span>${notice.unread ? '<span class="es-badge">New</span>' : ''}</button>`).join('')
    : '<p class="es-empty">No new notifications.</p>';
  return fxAppend(html,
    esPanel('Homework', esAssignmentList(4, false, student.classId), `<button type="button" class="es-chip" onclick="navigatePortal('assignments')">View all</button>`)
    + fxOnlineTestPanel(false, student.classId)
    + esPanel('Notifications', notificationRows, `<button type="button" class="es-chip" onclick="navigatePortal('notices')">View all</button>`)
    + (teacher ? esPanel('My Class Teacher', `<div class="es-row"><span class="es-row__icon"><i data-lucide="user-round" class="w-5 h-5"></i></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(teacher.name)}</p><p class="es-row__sub truncate">${h(student.studentClass)} &bull; ${h(teacher.subject || 'Class teacher')}</p></div></div>`) : ''));
};
const _fxTeacherDash = renderTeacherDashboardView;
renderTeacherDashboardView = function (school, teacher) {
  const quickAccess = `<section aria-label="Teacher quick access"><div class="es-tiles">
    ${esTile({ title: 'Today\'s Work', icon: 'book-marked', tone: 'teal', onclick: "navigatePortal('teacher-classwork')" })}
    ${esTile({ title: 'Leave Requests', icon: 'calendar-off', tone: 'blue', onclick: "navigatePortal('teacher-leaves')" })}
    ${esTile({ title: 'Weekly timetable', icon: 'calendar-days', tone: 'yellow', onclick: "navigatePortal('teacher-weekly')" })}
    <a href="/teacher/shortcuts" class="es-tile es-tile--purple" aria-label="Open all teacher shortcuts"><span class="es-tile__icon"><i data-lucide="ellipsis" class="w-5 h-5" aria-hidden="true"></i></span><span><span class="es-tile__title block">More</span></span></a>
  </div></section>`;
  return _fxTeacherDash(school, teacher).replace('<!-- teacher-quick-access -->', quickAccess + fxOnlineTestPanel(true, teacher.assignedClassId));
};
const _fxPrincipalDash = renderPrincipalDashboardView;
renderPrincipalDashboardView = function (school) {
  return fxAppend(_fxPrincipalDash(school), fxTiles([['Syllabus Tracker', 'book-marked', 'teal', 'principal-classwork'], ['Leave Requests', 'calendar-off', 'blue', 'principal-leaves'], ['Van & Transport', 'bus', 'yellow', 'principal-van'], ['Teachers', 'graduation-cap', 'purple', 'principal-teachers']]));
};
const _fxAccountantDashboard = renderAccountantDashboard;
renderAccountantDashboard = function (school) {
  return fxAppend(_fxAccountantDashboard(school), fxTiles([['Van & Transport', 'bus', 'purple', 'accountant-van']]));
};
const _fxLibDash = renderLibrarianDashboard;
renderLibrarianDashboard = function (school) {
  return fxAppend(_fxLibDash(school), fxTiles([['Issue by Class', 'book-plus', 'teal', 'books'], ['E-Library Catalogue', 'book-open', 'blue', 'elibrary-manage']]));
};

// ----------------------------------------------------------------------------- syllabus tracker / classwork
function fxDateKey(y, m, d) { return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
function fxCwShift(delta) {
  const selectedDay = Number(FX.cwDate.slice(8, 10)) || 1;
  const d = new Date(FX.cwYear, FX.cwMonth + delta, 1);
  FX.cwMonth = d.getMonth();
  FX.cwYear = d.getFullYear();
  FX.cwDate = fxDateKey(FX.cwYear, FX.cwMonth, Math.min(selectedDay, new Date(FX.cwYear, FX.cwMonth + 1, 0).getDate()));
  render();
}
function fxCwPick(date) {
  FX.cwDate = date;
  FX.cwYear = Number(date.slice(0, 4));
  FX.cwMonth = Number(date.slice(5, 7)) - 1;
  render();
}
function fxOpenDay(date) { FX.cwDate = date; FX.cwYear = Number(date.slice(0, 4)); FX.cwMonth = Number(date.slice(5, 7)) - 1; navigatePortal(state.session.role === 'teacher' ? 'teacher-classwork' : state.session.role === 'principal' ? 'principal-classwork' : 'classwork'); }
function fxWorkCard(c, canDelete) {
  return `<article class="es-card p-4 space-y-2"><div class="flex items-center justify-between gap-2"><span class="es-badge">${h(c.subject || 'Class work')}</span>${canDelete ? `<button type="button" onclick="fxDeleteWork('${h(c.id)}')" class="text-rose-600 p-1" aria-label="Delete entry"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}</div>
    ${c.text ? `<p class="text-[13px] leading-relaxed whitespace-pre-wrap text-[color:var(--es-ink)]">${h(c.text)}</p>` : ''}
    ${(c.photos || []).length ? `<div class="grid grid-cols-3 gap-2">${c.photos.map(p => `<button type="button" onclick="fxViewImage('${h(p.url)}', false)" class="rounded-xl overflow-hidden aspect-square bg-slate-100"><img src="${h(p.url)}" alt="${h(p.name)}" class="w-full h-full object-cover"></button>`).join('')}</div>` : ''}
    ${(c.pdfs || []).map(p => `<a href="${h(p.url)}" target="_blank" rel="noopener" class="es-chip w-full justify-start"><i data-lucide="file-text" class="w-3.5 h-3.5 mr-1.5"></i><span class="truncate">${h(p.name)}</span></a>`).join('')}
    <p class="text-[11px] text-[color:var(--es-ink-soft)]">Posted by ${h(c.teacherName || 'Teacher')}</p></article>`;
}
function renderSyllabusTracker(classId, canDelete) {
  const entries = (extras.classwork || []).filter(c => c.classId === classId);
  const marked = new Set(entries.map(c => c.date));
  const first = (new Date(FX.cwYear, FX.cwMonth, 1).getDay() + 6) % 7;
  const days = new Date(FX.cwYear, FX.cwMonth + 1, 0).getDate();
  const today = toLocalDateStr();
  const cells = [];
  for (let i = 0; i < first; i++) cells.push('<span></span>');
  for (let d = 1; d <= days; d++) {
    const key = fxDateKey(FX.cwYear, FX.cwMonth, d);
    cells.push(`<button type="button" onclick="fxCwPick('${key}')" class="fx-day ${marked.has(key) ? 'fx-day--has' : ''} ${key === FX.cwDate ? 'fx-day--on' : ''} ${key === today ? 'fx-day--today' : ''}" aria-label="${key}" ${key === FX.cwDate ? 'aria-current="date"' : ''}>${d}</button>`);
  }
  const dayEntries = entries.filter(c => c.date === FX.cwDate);
  return `<section class="es-card p-4 space-y-3">
    <div class="flex items-center justify-between"><button type="button" class="es-chip" onclick="fxCwShift(-1)" aria-label="Previous month"><i data-lucide="chevron-left" class="w-4 h-4"></i></button><h2 class="text-[14px] font-extrabold">${MONTHS[FX.cwMonth]} ${FX.cwYear}</h2><button type="button" class="es-chip" onclick="fxCwShift(1)" aria-label="Next month"><i data-lucide="chevron-right" class="w-4 h-4"></i></button></div>
    <div class="fx-cal text-center text-[10.5px] font-extrabold text-[color:var(--es-ink-soft)]">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span>${d}</span>`).join('')}</div>
    <div class="fx-cal">${cells.join('')}</div>
    <p class="text-[11px] text-[color:var(--es-ink-soft)]"><span class="inline-block w-2 h-2 rounded-full bg-[color:var(--es-teal-500)] mr-1"></span>Days with class work</p></section>
    <section class="space-y-3"><h2 class="es-section-title">Work on ${new Date(FX.cwDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
    ${dayEntries.length ? dayEntries.map(c => fxWorkCard(c, canDelete)).join('') : '<div class="es-card"><p class="es-empty">No work was uploaded for this day.</p></div>'}</section>`;
}
function renderSyllabusPage(classId, isPrincipal, who) {
  let activeId = classId;
  let picker = '';
  if (isPrincipal) {
    const classes = getSchoolClasses(state.session.schoolId);
    activeId = FX.cwClassId || (classes[0] || {}).id;
    picker = `<select class="fx-input" aria-label="Class" onchange="FX.cwClassId=this.value;render()">${fxClassOptions(classes, activeId)}</select>`;
  }
  return `<div class="space-y-4 animate-in">${fxBack()}${fxHero('Syllabus Tracker', 'Tap a date to see the work taught that day', 'book-marked')}${picker}${renderSyllabusTracker(activeId, isPrincipal)}</div>`;
}
function renderTeacherClasswork() {
  const teacher = fxTeacherSelf();
  const classes = teacher ? (extras.classes?.length ? extras.classes : getSchoolClasses(state.session.schoolId)) : [];
  const classId = FX.teacherWorkClass || teacher?.assignedClassId || (classes[0] || {}).id;
  const subjects = classId ? getSubjectsForClass(classId) : [];
  return `<div class="space-y-4 animate-in">${fxBack('Teacher Dashboard')}${fxHero("Today's Work", 'Choose your class and subject, then publish the work once', 'book-marked')}
    <form onsubmit="fxSubmitClasswork(event)" class="${fxCard}">
      <div><label class="fx-label" for="cw-class">Class</label><select id="cw-class" name="classId" required class="fx-input" onchange="FX.teacherWorkClass=this.value;render()">${fxClassOptions(classes, classId)}</select></div>
      <div class="grid grid-cols-2 gap-2.5"><div><label class="fx-label" for="cw-date">Date</label><input id="cw-date" name="date" type="date" required value="${h(toLocalDateStr())}" class="fx-input"></div>
      <div><label class="fx-label" for="cw-subject">Subject</label><select id="cw-subject" name="subject" required class="fx-input">${subjects.map(s => `<option value="${h(s.name)}">${h(s.name)}</option>`).join('') || '<option value="">No subjects</option>'}</select></div></div>
      <div><label class="fx-label" for="cw-text">Work done today (text)</label><textarea id="cw-text" name="text" rows="4" maxlength="4000" class="fx-input" placeholder="Chapter, exercises, homework..."></textarea></div>
      <div><label class="fx-label" for="cw-photos">Photos</label><input id="cw-photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple class="fx-input"></div>
      <div><label class="fx-label" for="cw-pdfs">PDF files</label><input id="cw-pdfs" name="pdfs" type="file" accept="application/pdf" multiple class="fx-input"></div>
      <button type="submit" class="fx-btn w-full">Publish work</button></form>
    ${renderSyllabusTracker(classId, true)}</div>`;
}
async function fxSubmitClasswork(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true; submit.textContent = 'Uploading...';
  try {
    const photos = await fxUpload(Array.from(form.photos.files));
    const pdfs = await fxUpload(Array.from(form.pdfs.files));
    await extraAction({ action: 'add-classwork', classId: form.classId.value, date: form.date.value, subject: form.subject.value, text: form.text.value, photos, pdfs });
    FX.cwDate = form.date.value;
    FX.cwYear = Number(FX.cwDate.slice(0, 4)); FX.cwMonth = Number(FX.cwDate.slice(5, 7)) - 1;
    render(); showToast('Work published for the class.', 'success');
  } catch (error) { showToast(error.message, 'error'); submit.disabled = false; submit.textContent = 'Publish work'; }
}
function fxDeleteWork(id) {
  confirmDeleteModal({ entityType: 'Work entry', entityName: 'this work entry', requiredId: 'DELETE', onConfirm: async () => {
    try { await extraAction({ action: 'delete-classwork', id }); render(); showToast('Entry removed.', 'success'); } catch (error) { showToast(error.message, 'error'); }
  } });
}

// ----------------------------------------------------------------------------- leave
const fxLeaveBadge = status => `<span class="es-badge ${status === 'approved' ? '' : status === 'rejected' ? 'es-badge--bad' : 'es-badge--warn'} capitalize">${h(status)}</span>`;
function renderStudentLeaveView(student) {
  const own = (extras.leaves || []).filter(l => l.studentAdm === student.adm);
  const canApply = state.session.role === 'student';
  return `<div class="space-y-4 animate-in">${fxBack()}${fxHero('Apply Leave', 'Your class teacher will review the request', 'calendar-off')}
    ${canApply ? `<form onsubmit="fxApplyLeave(event)" class="${fxCard}"><div><label class="fx-label" for="lv-date">Leave date</label><input id="lv-date" name="date" type="date" required min="${h(toLocalDateStr())}" value="${h(toLocalDateStr())}" class="fx-input"></div><div><label class="fx-label" for="lv-photo">Photo attachment</label><input id="lv-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" required class="fx-input"></div><button class="fx-btn w-full" type="submit">Send to teacher</button></form>` : ''}
    <h2 class="es-section-title">Leave requests</h2>
    ${own.length ? own.map(l => `<div class="es-card p-4 space-y-1.5"><div class="flex items-center justify-between"><strong class="text-[13px]">${h(l.fromDate)}${l.toDate !== l.fromDate ? ' to ' + h(l.toDate) : ''}</strong>${fxLeaveBadge(l.status)}</div>${(l.photos || []).map(p => `<button type="button" onclick="fxViewImage('${h(p.url)}')" class="block max-w-32 overflow-hidden rounded-xl"><img src="${h(p.url)}" alt="Leave attachment" class="max-h-24 w-full object-cover"></button>`).join('')}${l.status === 'pending' && canApply ? `<button type="button" onclick="fxCancelLeave('${h(l.id)}')" class="es-chip">Cancel request</button>` : l.decidedBy ? `<p class="text-[11px] text-[color:var(--es-ink-soft)]">By ${h(l.decidedBy)}</p>` : ''}</div>`).join('') : '<div class="es-card"><p class="es-empty">No leave requests yet.</p></div>'}</div>`;
}
async function fxApplyLeave(event) {
  event.preventDefault();
  const f = event.currentTarget;
  try { const photos = await fxUpload([f.photo.files[0]]); await extraAction({ action: 'apply-leave', fromDate: f.date.value, toDate: f.date.value, photos }); render(); showToast('Leave request sent to your teacher.', 'success'); } catch (error) { showToast(error.message, 'error'); }
}
async function fxCancelLeave(id) { try { await extraAction({ action: 'cancel-leave', id }); render(); } catch (error) { showToast(error.message, 'error'); } }
async function fxDecideLeave(id, status) {
  try { await extraAction({ action: 'decide-leave', id, status }); render(); showToast(`Leave ${status}.`, 'success'); } catch (error) { showToast(error.message, 'error'); }
}
function renderLeaveInbox() {
  const leaves = [...(extras.leaves || [])].sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1));
  const back = state.session.role === 'principal' ? 'Principal Dashboard' : 'Teacher Dashboard';
  return `<div class="space-y-4 animate-in">${fxBack(back)}${fxHero('Leave Requests', `${leaves.filter(l => l.status === 'pending').length} waiting for a decision`, 'calendar-off')}
    ${leaves.length ? leaves.map(l => `<div class="es-card p-4 space-y-2"><div class="flex items-center justify-between gap-2"><div class="min-w-0"><p class="es-row__title truncate">${h(l.studentName)}</p><p class="es-row__sub">ADM ${h(l.studentAdm)} &bull; ${h(l.fromDate)}${l.toDate !== l.fromDate ? ' to ' + h(l.toDate) : ''}</p></div>${fxLeaveBadge(l.status)}</div>${(l.photos || []).map(p => `<button type="button" onclick="fxViewImage('${h(p.url)}')" class="block max-w-40 overflow-hidden rounded-xl"><img src="${h(p.url)}" alt="Student leave attachment" class="max-h-28 w-full object-cover"></button>`).join('')}
      ${(l.status === 'pending' || (state.session.role === 'principal' && l.decidedByRole !== 'principal')) ? `<div class="flex gap-2"><button class="fx-btn flex-1" onclick="fxDecideLeave('${h(l.id)}','approved')">Approve</button><button class="fx-btn fx-btn--danger flex-1" onclick="fxDecideLeave('${h(l.id)}','rejected')">Reject</button></div>` : l.decidedByRole === 'principal' ? '<p class="text-[11px] text-[color:var(--es-ink-soft)]">Principal decision is final.</p>' : ''}</div>`).join('') : '<div class="es-card"><p class="es-empty">No leave requests.</p></div>'}
    ${esPanel('Student profile edit requests', (extras.profileRequests || []).map(r => `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title">${h(r.studentName)} <span class="es-row__sub">ADM ${h(r.studentAdm)}</span></p><p class="es-row__sub whitespace-pre-wrap">${h(r.text || `Requested date: ${r.date || ''}`)}</p></div>${fxLeaveBadge(r.status)}</div>`).join('') || '<p class="es-empty">No profile edit requests.</p>')}</div>`;
}
const fxOnLeave = (adm, date) => (extras.leaves || []).some(l => l.studentAdm === adm && l.status === 'approved' && l.fromDate <= date && date <= l.toDate);
const _fxMarkAttendance = markStudentSubjectAttendance;
markStudentSubjectAttendance = function (adm, code, status) {
  const date = state.session.selectedCalendarDate || toLocalDateStr();
  const teacher = fxTeacherSelf();
  const student = fxStudentOf(adm);
  if (!teacher || !student || student.classId !== teacher.assignedClassId) { fxAlert('Class access restricted', 'You can only update attendance for students in your assigned class.'); return; }
  if (fxOnLeave(adm, date)) { fxAlert('Student is on leave', 'This student has an approved leave for this day, so attendance cannot be marked present or absent.'); return; }
  _fxMarkAttendance(adm, code, status);
};
const _fxAttendanceView = renderTeacherAttendanceView;
renderTeacherAttendanceView = function (school, teacher) {
  const html = _fxAttendanceView(school, teacher);
  const assignedClassId = (fxTeacherSelf() || {}).assignedClassId;
  const classId = state.session.selectedClassId || assignedClassId;
  const students = getSchoolStudents(school.id).filter(student => student.classId === classId);
  const date = state.session.selectedCalendarDate || toLocalDateStr();
  const subject = 'DAILY';
  const alreadyMarked = students.filter(student => ((student.subjectAttendance || {})[subject] || {})[date]).length;
  const summary = `<div class="es-card p-3"><p class="text-xs text-[color:var(--es-ink-soft)]"><strong>${alreadyMarked}</strong> of ${students.length} students marked. Submit the full register below to lock this date.</p></div>`;
  return html.replace('<div class="space-y-4 animate-in">', '<div class="space-y-4 animate-in">' + summary);
};
const _fxAttendanceRender = renderTeacherAttendanceView;
renderTeacherAttendanceView = function (school, teacher) {
  const html = _fxAttendanceRender(school, teacher);
  const date = state.session.selectedCalendarDate || toLocalDateStr();
  const classId = state.session.selectedClassId || teacher.assignedClassId;
  const subject = 'DAILY';
  const submitted = (extras.attendanceSubmissions || []).some(item => item.classId === classId && item.date === date && item.subjectCode === subject);
  if (date !== toLocalDateStr()) return html;
  if (submitted) return html.replace('Today (Open)', 'Submitted & Locked').replace(/<button(?![^>]*\bdisabled)([^>]*onclick="markStudentSubjectAttendance)/g, '<button disabled$1');
  return fxAppend(html, `<button type="button" onclick="fxSubmitAttendance('${h(classId)}','${h(subject)}','${h(date)}')" class="fx-btn w-full">Submit attendance</button>`);
};
const _fxMarkSubjectAttendance = markStudentSubjectAttendance;
markStudentSubjectAttendance = function (adm, code, status) {
  const date = state.session.selectedCalendarDate || toLocalDateStr();
  const classId = state.session.selectedClassId || (fxTeacherSelf() || {}).assignedClassId;
  const teacher = fxTeacherSelf();
  if (date !== toLocalDateStr()) return showToast('Previous dates are view-only.', 'error');
  if (!teacher || classId !== teacher.assignedClassId) return fxAlert('Class access restricted', 'You can only take attendance for your assigned class.');
  if ((extras.attendanceSubmissions || []).some(item => item.classId === classId && item.date === date && item.subjectCode === code)) return showToast('Submitted attendance is locked.', 'error');
  _fxMarkSubjectAttendance(adm, code, status);
};
async function fxSubmitAttendance(classId, subjectCode, date) {
  const teacher = fxTeacherSelf();
  if (!teacher || teacher.assignedClassId !== classId || date !== toLocalDateStr()) return fxAlert('Attendance locked', 'Only today’s attendance for your assigned class can be submitted.');
  const students = getSchoolStudents(state.session.schoolId).filter(student => student.classId === classId);
  const entries = students.map(student => ({ adm: student.adm, status: student.subjectAttendance?.[subjectCode]?.[date] || '' }));
  if (!entries.length || entries.some(entry => !['present', 'absent'].includes(entry.status))) return fxAlert('Attendance incomplete', 'Mark every student present or absent before submitting.');
  try {
    await extraAction({ action: 'submit-attendance', date, classId, subjectCode, entries });
    render(); showToast('Attendance submitted and locked for this date.', 'success');
  } catch (error) { showToast(error.message, 'error'); }
}
function fxMarkClassPresent() {
  const session = state.session;
  const date = session.selectedCalendarDate || toLocalDateStr();
  if (date !== toLocalDateStr()) return showToast('Attendance can only be marked on the same day.', 'error');
  const teacher = fxTeacherSelf();
  const classId = session.selectedClassId || (teacher || {}).assignedClassId;
  if (!teacher || classId !== teacher.assignedClassId) return fxAlert('Class access restricted', 'You can only update attendance for your assigned class.');
  const subject = session.teacherSelectedSubjectCode || (getSubjectsForClass(classId)[0] || {}).code;
  const students = getSchoolStudents(session.schoolId).filter(student => student.classId === classId);
  let updated = 0;
  students.forEach(student => {
    if (fxOnLeave(student.adm, date)) return;
    if (!student.subjectAttendance) student.subjectAttendance = {};
    if (!student.subjectAttendance[subject]) student.subjectAttendance[subject] = {};
    if (!student.subjectAttendance[subject][date]) {
      student.subjectAttendance[subject][date] = 'present';
      updated++;
    }
  });
  saveDB();
  render();
  showToast(`${updated} students marked present. Approved leave students were skipped.`, 'success');
}
function fxLockLeaveButtons() {
  if (!state.session || state.session.activeView !== 'teacher-attendance') return;
  const date = state.session.selectedCalendarDate || toLocalDateStr();
  const done = new Set();
  document.querySelectorAll('button[onclick*="markStudentSubjectAttendance("]').forEach(btn => {
    const adm = (/markStudentSubjectAttendance\('([^']*)'/.exec(btn.getAttribute('onclick')) || [])[1];
    const box = btn.parentElement;
    if (!adm || done.has(box) || !fxOnLeave(adm, date)) return;
    done.add(box);
    box.innerHTML = '<span class="es-badge es-badge--warn">On approved leave</span>';
  });
}

// ----------------------------------------------------------------------------- van / transport & live previews
function renderStudentVanView(student) {
  return `<div class="h-full w-full animate-in">
    <iframe
      title="Van & Transport Dashboard"
      src="/assets/aistudio/Van___Transport_Dashboard_92ae4eb2.html?adm=${encodeURIComponent(student.adm)}"
      class="h-full min-h-[500px] w-full border-0 bg-[#EEF6F5]"
    ></iframe>
  </div>`;
}
function fxOpenTeacherPreview(teacherId) {
  const t = getSchoolTeachers(state.session.schoolId).find(item => item.id === teacherId);
  inspectPortalProfile('teacher', teacherId, t ? t.name : teacherId);
}
function fxExitTeacherPreview() {
  exitProfileInspection();
}
const _fxPrincipalTeachersView = renderPrincipalTeachersView;
renderPrincipalTeachersView = function (school) {
  return _fxPrincipalTeachersView(school)
    .replace(/<button onclick="deleteTeacherPrompt\('([^']+)'\)"/g, (_, teacherId) => {
      const teacher = getSchoolTeachers(school.id).find(t => t.id === teacherId);
      const label = h((teacher && teacher.name) || teacherId);
      return `<button type="button" aria-label="Open live portal for ${label}" onclick="fxOpenTeacherPreview('${h(teacherId)}')" class="px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold shrink-0">Open live</button><button onclick="deleteTeacherPrompt('${h(teacherId)}')"`;
    })
    .replace(/<h3 class="text-sm font-extrabold text-slate-900 mt-1 truncate">([^<]*)<\/h3>/g, (match, name) => {
      const teacher = getSchoolTeachers(school.id).find(item => h(item.name) === name);
      return teacher ? `<button type="button" class="block text-left text-sm font-extrabold text-indigo-950 hover:text-teal-700 hover:underline mt-1 truncate" onclick="fxOpenTeacherPreview('${h(teacher.id)}')">${name}</button>` : match;
    });
};

function renderTeacherWeeklyTimetable() {
  const teacher = fxTeacherSelf();
  const lectures = (state.db.lectures || []).filter(item => item.schoolId === state.session.schoolId && (item.faculty === teacher?.name || item.teacherId === teacher?.id));
  return `<div class="space-y-4 animate-in">${fxBack('Teacher Dashboard')}${fxHero('My weekly timetable', 'Your scheduled classes for the week', 'calendar-days')}${DAYS_OF_WEEK.map(day => {
    const items = lectures.filter(item => item.day === day).sort((a, b) => a.start24.localeCompare(b.start24));
    return `<section class="es-card p-4 space-y-2"><h2 class="text-sm font-extrabold">${day}</h2>${items.map(item => `<div class="es-row"><span class="es-time">${formatTime12h(item.start24)}</span><span class="es-dot"></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(item.name)}</p><p class="es-row__sub">${h(item.room || '')} &bull; ${h(item.faculty || teacher?.name || '')}</p></div></div>`).join('') || '<p class="es-empty">No classes scheduled.</p>'}</section>`;
  }).join('')}</div>`;
}
function renderTeacherFeeVerification() {
  const classId = (fxTeacherSelf() || {}).assignedClassId;
  const students = getSchoolStudents(state.session.schoolId).filter(student => student.classId === classId);
  const now = new Date();
  const months = [-1, 0, 1].map(offset => fxMonthKey(now.getFullYear(), now.getMonth() + offset));
  const selected = students.find(student => student.adm === FX.teacherFeeAdm);
  if (selected) {
    const rows = months.map(month => {
      const fees = serviceData.fees.filter(fee => fee.studentAdm === selected.adm && fee.month === month);
      return `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title">${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}</p><p class="es-row__sub">${fees.length ? `${formatInr(fxMonthTotal(fees))} total · ${formatInr(fxMonthBalance(fees))} due` : 'No fee record'}</p></div><span class="es-badge ${fxMonthStatus(fees) !== 'Paid' && fees.length ? 'es-badge--warn' : ''}">${fxMonthStatus(fees)}</span></div>`;
    }).join('');
    return `<div class="space-y-4 animate-in">${fxBack('Teacher Dashboard')}${fxHero('Fee verification', `${h(selected.name)} &bull; Admission ${h(selected.adm)}`, 'wallet')}<button type="button" class="es-chip" onclick="FX.teacherFeeAdm=null;render()">Back to class list</button><section class="es-card p-4">${rows}</section><button type="button" class="es-chip" onclick="fxOpenReceiptVerification()">Verify receipt number</button><p class="text-xs text-[color:var(--es-ink-soft)]">Read-only fee status for the current month and previous two months. Receipt lookups are limited to your assigned class.</p></div>`;
  }
  return `<div class="space-y-4 animate-in">${fxBack('Teacher Dashboard')}${fxHero('Fee verification', 'Class fee status for this month and the previous two months', 'wallet')}<div class="overflow-x-auto es-card"><table class="w-full min-w-[620px] text-left text-xs"><thead><tr class="border-b border-[color:var(--es-line)]"><th class="p-3">Student / admission no.</th>${months.map(month => `<th class="p-3">${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}</th>`).join('')}</tr></thead><tbody>${students.map(student => `<tr class="border-b border-[color:var(--es-line)] last:border-0"><td class="p-3"><button type="button" class="text-left" onclick="FX.teacherFeeAdm='${h(student.adm)}';render()"><strong class="block">${h(student.name)}</strong><span class="text-[color:var(--es-ink-soft)]">${h(student.adm)}</span></button></td>${months.map(month => { const fees = serviceData.fees.filter(fee => fee.studentAdm === student.adm && fee.month === month); return `<td class="p-3"><span class="es-badge ${fxMonthStatus(fees) !== 'Paid' && fees.length ? 'es-badge--warn' : ''}">${fxMonthStatus(fees)}</span></td>`; }).join('')}</tr>`).join('') || '<tr><td class="p-4" colspan="4"><p class="es-empty">No students in your assigned class.</p></td></tr>'}</tbody></table></div></div>`;
}
function fxOpenPrincipalTeacherTimetable(teacherId) {
  const teacher = getSchoolTeachers(state.session.schoolId).find(item => item.id === teacherId);
  if (!teacher) return;
  const cls = getSchoolClasses(state.session.schoolId).find(item => item.id === teacher.assignedClassId);
  if (!cls) return fxAlert('Timetable unavailable', 'Assign a class to this teacher first.');
  openModal(`<form onsubmit="fxSavePrincipalTeacherTimetable(event,'${h(teacher.id)}','${h(cls.id)}')" class="p-5 space-y-3 overflow-y-auto"><h3 class="text-base font-extrabold">Add timetable slot</h3><p class="text-xs text-[color:var(--es-ink-soft)]">${h(teacher.name)} &bull; ${h(fxClassLabel(cls))}</p><label class="fx-label">Day<select name="day" class="fx-input">${DAYS_OF_WEEK.map(day => `<option>${day}</option>`).join('')}</select></label><div class="grid grid-cols-2 gap-2"><label class="fx-label">Start<input name="start" type="time" value="09:00" required class="fx-input"></label><label class="fx-label">End<input name="end" type="time" value="10:00" required class="fx-input"></label></div><label class="fx-label">Room<input name="room" maxlength="60" required class="fx-input"></label><div class="flex gap-2"><button class="fx-btn flex-1">Add to timetable</button><button type="button" onclick="closeModal()" class="fx-btn fx-btn--ghost">Cancel</button></div></form>`);
}
async function fxSavePrincipalTeacherTimetable(event, teacherId, classId) {
  event.preventDefault();
  const form = event.currentTarget;
  const teacher = getSchoolTeachers(state.session.schoolId).find(item => item.id === teacherId);
  if (!teacher || form.end.value <= form.start.value) return fxAlert('Check timetable details', 'Choose an end time after the start time.');
  const clash = (state.db.lectures || []).find(item => item.classId === classId && item.day === form.day.value && form.start.value < item.end24 && form.end.value > item.start24);
  if (clash) return fxAlert('Time slot unavailable', `This class already has ${clash.name} at that time.`);
  state.db.lectures.unshift({ id: `LEC-${Date.now()}`, schoolId: state.session.schoolId, classId, day: form.day.value, code: '', name: teacher.subject || 'Class', faculty: teacher.name, start24: form.start.value, end24: form.end.value, room: form.room.value.trim() });
  try { await saveDB(); closeModal(); render(); showToast('Timetable slot added.', 'success'); }
  catch (error) { showToast(error.message || 'Unable to save timetable slot.', 'error'); }
}
function fxOpenStaffPreview(id) {
  const staff = (serviceData.staff || []).find(item => item.id === id);
  if (staff) inspectPortalProfile(staff.role, staff.id, staff.name);
}
function fxSafeHttpUrl(url) {
  const trimmed = String(url || '').trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}
function renderVanManager() {
  const role = state.session?.inspectedProfile?.role || state.session.role;
  const isPrincipal = role === 'principal';
  const isAccountant = role === 'accountant';
  const isTeacher = role === 'teacher';
  const canManage = isPrincipal || isAccountant;
  const canAssign = canManage || isTeacher;
  const classes = isAccountant ? (extras.classes || []) : getSchoolClasses(state.session.schoolId);
  const teacher = fxTeacherSelf();
  const selectedClass = classes.some(item => item.id === FX.vanClass) ? FX.vanClass : (classes[0] || {}).id;
  const classId = canManage ? selectedClass : (teacher && teacher.assignedClassId);
  const roster = isAccountant ? (serviceData.students || []) : getSchoolStudents(state.session.schoolId);
  const students = roster.filter(student => student.classId === classId);
  const assigned = students.filter(student => (extras.transport || {})[student.adm]);
  const query = FX.vanSearch.trim().toLowerCase();
  const visibleStudents = students.filter(student => {
    const transport = (extras.transport || {})[student.adm] || {};
    return `${student.name} ${student.adm} ${transport.from || ''} ${transport.vehicle || ''} ${transport.driver || ''} ${transport.vanName || ''}`.toLowerCase().includes(query);
  });
  const drivers = extras.drivers || [];
  const selectedFolder = drivers.find(d => d.id === FX.selectedVanId) || null;

  const vanFolderListHtml = `
    <section class="es-card p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-extrabold">Van Name Folders (${drivers.length})</h2>
          <p class="es-row__sub">${canManage ? 'Create folders with van number, driver phone, route stops/timings & live location link.' : 'Tap any van folder below to inspect stops and assign students from your class.'}</p>
        </div>
        ${canManage ? '<button type="button" class="es-chip es-chip--solid" onclick="fxOpenDriverForm()">+ Create Van Folder</button>' : ''}
      </div>
      ${drivers.length ? `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${drivers.map(driver => {
            const isSelected = selectedFolder && selectedFolder.id === driver.id;
            const folderCount = Object.values(extras.transport || {}).filter(tr => tr.driverId === driver.id || (!tr.driverId && tr.vehicle === driver.vehicle)).length;
            return `
              <button type="button" onclick="FX.selectedVanId='${isSelected ? '' : h(driver.id)}';FX.vanAssignStop='';render()" class="text-left p-3.5 rounded-2xl border transition ${isSelected ? 'border-teal-500 bg-teal-50/70 ring-2 ring-teal-200/70' : 'border-slate-200 bg-slate-50/60 hover:border-teal-300'}">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-9 h-9 rounded-xl ${isSelected ? 'bg-teal-600 text-white' : 'bg-amber-100 text-amber-800'} flex items-center justify-center shrink-0">
                      <i data-lucide="folder-open" class="w-4 h-4"></i>
                    </span>
                    <div class="min-w-0">
                      <p class="text-xs font-extrabold text-slate-900 truncate">${h(driver.vanName || driver.vehicle || driver.name)}</p>
                      <p class="text-[11px] text-slate-500 truncate">${h(driver.vehicle || 'No van no.')} &bull; ${h(driver.name)}</p>
                    </div>
                  </div>
                  <span class="es-badge shrink-0">${folderCount} stu</span>
                </div>
                <div class="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600">
                  <span><i data-lucide="map-pin" class="w-3 h-3 inline mr-0.5"></i>${(driver.stops || []).length} stops</span>
                  ${fxSafeHttpUrl(driver.trackingUrl) ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Live Link Ready</span>' : ''}
                </div>
              </button>
            `;
          }).join('')}
        </div>
      ` : '<p class="es-empty">No van folders added yet.</p>'}
    </section>
  `;

  let selectedFolderDetailHtml = '';
  if (selectedFolder) {
    const safeUrl = fxSafeHttpUrl(selectedFolder.trackingUrl);
    const stops = Array.isArray(selectedFolder.stops) ? selectedFolder.stops : [];
    const defaultStop = FX.vanAssignStop || (stops[0] && stops[0].name) || selectedFolder.routeName || '';
    selectedFolderDetailHtml = `
      <section class="es-card p-4 space-y-3 border-2 border-teal-200">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-teal-700">Selected Van Folder</span>
            <h3 class="text-base font-extrabold text-slate-900">${h(selectedFolder.vanName || selectedFolder.vehicle)}</h3>
            <p class="text-xs text-slate-600 mt-0.5">Van No: <strong class="font-mono">${h(selectedFolder.vehicle || 'N/A')}</strong> &bull; Driver: <strong>${h(selectedFolder.name)}</strong> (${h(selectedFolder.phone || 'No phone')})</p>
            ${selectedFolder.routeName ? `<p class="text-xs text-slate-500 mt-0.5">Route: <strong>${h(selectedFolder.routeName)}</strong></p>` : ''}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${safeUrl ? `<a href="${h(safeUrl)}" target="_blank" rel="noopener noreferrer" class="es-chip es-chip--solid"><i data-lucide="navigation" class="w-3.5 h-3.5 mr-1"></i>Live Location</a>` : ''}
            ${canManage ? `<button type="button" class="es-chip" onclick="fxOpenDriverForm('${h(selectedFolder.id)}')">Edit Folder</button><button type="button" class="es-chip text-rose-700" onclick="fxDeleteDriver('${h(selectedFolder.id)}')">Delete</button>` : ''}
            <button type="button" class="es-chip" onclick="FX.selectedVanId=null;render()">Close</button>
          </div>
        </div>

        <div class="bg-slate-50 rounded-2xl p-3 space-y-1.5 border border-slate-100">
          <p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Route Stops &amp; Timings</p>
          ${stops.length ? stops.map((st, idx) => `
            <div class="flex items-center justify-between text-xs py-1 border-b border-slate-200/70 last:border-0">
              <span class="font-bold text-slate-800">${idx + 1}. ${h(st.name)}</span>
              <span class="font-mono font-bold text-teal-700">${h(st.time || '--:--')}</span>
            </div>
          `).join('') : '<p class="text-xs text-slate-400">No stops configured in this folder.</p>'}
        </div>

        ${canAssign ? `
          <div class="border-t border-slate-100 pt-3 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs font-extrabold text-slate-800">Assign Students to ${h(selectedFolder.vanName || selectedFolder.vehicle)}</p>
              <div class="flex items-center gap-2">
                <select class="fx-input py-1.5 text-xs" aria-label="Pickup Stop" onchange="FX.vanAssignStop=this.value">
                  ${stops.map(st => `<option value="${h(st.name)}" ${st.name === defaultStop ? 'selected' : ''}>${h(st.name)}${st.time ? ' (' + h(st.time) + ')' : ''}</option>`).join('') || `<option value="${h(selectedFolder.routeName || 'Main Gate')}">${h(selectedFolder.routeName || 'Main Gate')}</option>`}
                </select>
                <input type="number" min="0" max="500" step="0.5" value="${h(FX.vanAssignKm || '4.5')}" onchange="FX.vanAssignKm=this.value" aria-label="Distance km" class="fx-input w-20 py-1.5 text-xs" placeholder="km" />
              </div>
            </div>
            <div class="divide-y divide-slate-100 max-h-60 overflow-y-auto">
              ${students.length ? students.map(stu => {
                const tr = (extras.transport || {})[stu.adm];
                const inThisVan = tr && (tr.driverId === selectedFolder.id || (!tr.driverId && tr.vehicle === selectedFolder.vehicle));
                return `
                  <div class="py-2 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <p class="text-xs font-bold text-slate-900 truncate">${h(stu.name)} <span class="text-slate-400 font-mono">(${h(stu.adm)})</span></p>
                      <p class="text-[10px] text-slate-500 truncate">${tr ? `Assigned: ${h(tr.vanName || tr.vehicle)} &bull; ${h(tr.from)}` : 'Not assigned to any van'}</p>
                    </div>
                    ${inThisVan
                      ? `<button type="button" onclick="fxClearVan('${h(stu.adm)}')" class="px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-[11px] font-bold shrink-0">Unassign</button>`
                      : `<button type="button" onclick="fxQuickAssignStudentToVan('${h(stu.adm)}','${h(selectedFolder.id)}')" class="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-[11px] font-bold shrink-0">Assign</button>`
                    }
                  </div>
                `;
              }).join('') : '<p class="text-xs text-slate-400 py-2">No students in this class.</p>'}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  }

  const dashboardLabel = isPrincipal ? 'Principal Dashboard' : isAccountant ? 'Accountant Dashboard' : 'Teacher Dashboard';
  const vanDescription = canManage ? 'Create van folders with van number, driver contact, stops, timings & live tracking links.' : isTeacher ? 'Open a van folder and select students in your class to assign or unassign.' : 'Transport assignments for your class.';
  return `<div class="space-y-4 animate-in">${fxBack(dashboardLabel)}${fxHero('Van & Transport Folders', vanDescription, 'bus')}
    ${vanFolderListHtml}
    ${selectedFolderDetailHtml}
    ${canManage ? `<select class="fx-input" aria-label="Class" onchange="FX.vanClass=this.value;render()">${fxClassOptions(classes, classId)}</select>` : isTeacher ? `<p class="es-chip">Assigned class: ${h((classes.find(item => item.id === classId) || {}).name || 'Not assigned')}</p>` : ''}
    <section class="grid grid-cols-2 gap-3"><div class="es-card p-3"><p class="es-row__sub">Students in class</p><p class="es-row__title">${students.length}</p></div><div class="es-card p-3"><p class="es-row__sub">Transport assigned</p><p class="es-row__title">${assigned.length} <span class="text-xs font-medium text-[color:var(--es-ink-soft)]">of ${students.length}</span></p></div></section>
    <label class="sr-only" for="van-search">Search by student, pickup, vehicle or driver</label><input id="van-search" class="fx-input" type="search" maxlength="120" placeholder="Search student, pickup, van folder or driver" value="${h(FX.vanSearch)}" onchange="FX.vanSearch=this.value;render()" onkeydown="if(event.key==='Enter'&&!event.isComposing&&event.keyCode!==229){event.preventDefault();FX.vanSearch=this.value;render()}" />
    <section class="es-card p-4">${visibleStudents.length ? visibleStudents.map(student => { const transport = (extras.transport || {})[student.adm]; return `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(student.name)}</p><p class="es-row__sub truncate">${transport ? `${h(transport.vanName || transport.vehicle || 'Van')} &bull; ${h(transport.km)} km &bull; ${h(transport.from || 'Stop not set')} &bull; ${h(transport.driver || 'No driver')}` : 'No transport assigned'}</p></div>${canAssign ? `<button type="button" class="es-chip" onclick="fxOpenVan('${h(student.adm)}')">${transport ? 'Edit' : 'Assign'}</button>` : ''}</div>`; }).join('') : `<p class="es-empty">${students.length ? 'No students match this search.' : 'No students in this class.'}</p>`}</section></div>`;
}
function fxStopRowHtml(name = '', time = '') {
  return `<div class="van-stop-row grid grid-cols-12 gap-2 items-center"><input name="stopName" maxlength="120" placeholder="Stop name (e.g. Green Ave Gate)" value="${h(name)}" class="fx-input col-span-7"><input name="stopTime" type="time" value="${h(time)}" class="fx-input col-span-4"><button type="button" onclick="this.parentElement.remove()" class="col-span-1 p-2 text-rose-600 font-bold" aria-label="Remove stop">✕</button></div>`;
}
function fxAddDriverStopRow() {
  const list = document.getElementById('driver-stops-rows');
  if (list) list.insertAdjacentHTML('beforeend', fxStopRowHtml());
}
function fxOpenDriverForm(driverId) {
  const existing = driverId ? (extras.drivers || []).find(d => d.id === driverId) : null;
  const stops = existing && Array.isArray(existing.stops) && existing.stops.length
    ? existing.stops
    : [{ name: 'Green Avenue Gate', time: '07:45' }, { name: 'School Campus', time: '08:20' }];
  openModal(`<form onsubmit="fxSaveDriver(event,'${h(driverId || '')}')" class="p-5 flex flex-col gap-3 overflow-y-auto">
    <div class="flex items-center justify-between"><h2 class="text-base font-extrabold">${existing ? 'Edit Van Folder' : 'Create Van Folder'}</h2><button type="button" onclick="closeModal()" class="p-1.5 rounded-xl bg-slate-100 text-slate-600"><i data-lucide="x" class="w-4 h-4"></i></button></div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <label class="fx-label">Van Name<input name="vanName" maxlength="120" required placeholder="e.g. Morning Star Van #12" value="${h(existing?.vanName || '')}" class="fx-input"></label>
      <label class="fx-label">Van / Vehicle Number<input name="vehicle" maxlength="60" required placeholder="e.g. PB-02-DR-4812" value="${h(existing?.vehicle || '')}" class="fx-input"></label>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <label class="fx-label">Driver Name<input name="name" maxlength="120" required placeholder="Mr. Harpreet Singh" value="${h(existing?.name || '')}" class="fx-input"></label>
      <label class="fx-label">Driver Phone Number<input name="phone" type="tel" maxlength="30" required placeholder="+91 98765 43210" value="${h(existing?.phone || '')}" class="fx-input"></label>
    </div>
    <label class="fx-label">Route Name<input name="routeName" maxlength="140" placeholder="e.g. Route R-04 • Green Ave - Campus" value="${h(existing?.routeName || '')}" class="fx-input"></label>
    <label class="fx-label">Live Location Tracking Link (optional)<input name="trackingUrl" type="url" maxlength="400" placeholder="https://maps.google.com/..." value="${h(existing?.trackingUrl || '')}" class="fx-input"></label>
    <div class="space-y-2">
      <div class="flex items-center justify-between"><span class="fx-label mb-0">Stops &amp; Timings</span><button type="button" onclick="fxAddDriverStopRow()" class="es-chip">+ Add stop</button></div>
      <div id="driver-stops-rows" class="space-y-2">${stops.map(s => fxStopRowHtml(s.name, s.time)).join('')}</div>
    </div>
    <div class="flex gap-2 pt-1"><button class="fx-btn flex-1" type="submit">${existing ? 'Save Van Folder' : 'Create Van Folder'}</button><button type="button" class="fx-btn fx-btn--ghost" onclick="closeModal()">Cancel</button></div>
  </form>`);
}
async function fxSaveDriver(event, driverId) {
  event.preventDefault();
  const form = event.currentTarget;
  const stops = Array.from(form.querySelectorAll('.van-stop-row')).map(row => ({
    name: row.querySelector('[name="stopName"]').value.trim(),
    time: row.querySelector('[name="stopTime"]').value.trim()
  })).filter(s => s.name);
  const payload = {
    action: driverId ? 'update-driver' : 'add-driver',
    ...(driverId ? { driverId } : {}),
    vanName: form.vanName.value.trim(),
    vehicle: form.vehicle.value.trim(),
    name: form.name.value.trim(),
    phone: form.phone.value.trim(),
    routeName: form.routeName.value.trim(),
    trackingUrl: form.trackingUrl.value.trim(),
    stops
  };
  try {
    await extraAction(payload);
    closeModal();
    render();
    showToast(driverId ? 'Van folder updated.' : 'Van folder created.', 'success');
  } catch (error) { showToast(error.message, 'error'); }
}
function fxDeleteDriver(driverId) {
  const driver = (extras.drivers || []).find(d => d.id === driverId);
  if (!driver) return;
  confirmDeleteModal({
    entityType: 'Van Folder',
    entityName: driver.vanName || driver.vehicle || driver.name,
    requiredId: 'DELETE',
    onConfirm: async () => {
      try {
        await extraAction({ action: 'delete-driver', driverId });
        if (FX.selectedVanId === driverId) FX.selectedVanId = null;
        render();
        showToast('Van folder removed.', 'success');
      } catch (error) { showToast(error.message, 'error'); }
    }
  });
}
async function fxQuickAssignStudentToVan(adm, driverId) {
  const folder = (extras.drivers || []).find(d => d.id === driverId);
  const defaultStop = FX.vanAssignStop || (folder?.stops?.[0]?.name) || folder?.routeName || 'Assigned Stop';
  const km = Math.max(0, Number(FX.vanAssignKm || 4.5));
  try {
    await extraAction({ action: 'set-transport', adm, km, from: defaultStop, driverId });
    render();
    showToast('Student assigned to van folder.', 'success');
  } catch (error) { showToast(error.message, 'error'); }
}
function fxOpenVan(adm) {
  const s = fxStudentOf(adm) || (serviceData.students || []).find(student => student.adm === adm); const t = (extras.transport || {})[adm] || {};
  const canRemove = ['principal', 'accountant', 'teacher'].includes(state.session?.inspectedProfile?.role || state.session.role);
  const selectedDriverId = t.driverId || (extras.drivers || []).find(driver => driver.name === t.driver)?.id || '';
  const selectedDriver = (extras.drivers || []).find(d => d.id === selectedDriverId);
  const stopHints = (selectedDriver?.stops || []).map(st => st.name);
  const fields = `<div class="grid grid-cols-2 gap-3"><div><label class="fx-label" for="van-km">Distance (km)</label><input id="van-km" name="km" type="number" min="0" max="500" step="0.1" required value="${h(t.km ?? 4.5)}" class="fx-input"></div><div><label class="fx-label" for="van-driver">Van Folder</label><select id="van-driver" name="driverId" required class="fx-input"><option value="">Select van folder</option>${(extras.drivers || []).map(driver => `<option value="${h(driver.id)}" ${driver.id === selectedDriverId ? 'selected' : ''}>${h(driver.vanName || driver.vehicle)} · ${h(driver.name)}</option>`).join('')}</select></div></div><div><label class="fx-label" for="van-from">Pickup location / route stop</label><input id="van-from" name="from" list="van-stops-datalist" maxlength="200" required value="${h(t.from || stopHints[0] || '')}" class="fx-input"><datalist id="van-stops-datalist">${stopHints.map(name => `<option value="${h(name)}">`).join('')}</datalist></div>`;
  openModal(`<form onsubmit="fxSaveVan(event,'${h(adm)}')" class="p-5 flex flex-col gap-3 overflow-y-auto"><h3 class="text-base font-extrabold">${h(s ? s.name : adm)}</h3>${fields}<p class="text-xs text-[color:var(--es-ink-soft)]">Choose a school-managed van folder and pickup stop.</p><div class="flex flex-wrap gap-2"><button class="fx-btn flex-1" type="submit">Save transport</button>${t.km !== undefined && canRemove ? `<button type="button" class="fx-btn fx-btn--danger" onclick="fxClearVan('${h(adm)}')">Remove assignment</button>` : ''}<button type="button" class="fx-btn fx-btn--ghost" onclick="closeModal()">Cancel</button></div></form>`);
}
async function fxSaveVan(event, adm) {
  event.preventDefault(); const f = event.currentTarget;
  const payload = { action: 'set-transport', adm, km: Number(f.km.value), from: f.from.value, driverId: f.driverId.value };
  try { await extraAction(payload); closeModal(); render(); showToast('Transport details saved.', 'success'); } catch (error) { showToast(error.message, 'error'); }
}
async function fxClearVan(adm) { try { await extraAction({ action: 'clear-transport', adm }); closeModal(); render(); showToast('Transport assignment removed.', 'success'); } catch (error) { showToast(error.message, 'error'); } }

// ----------------------------------------------------------------------------- e-library
const NCERT_SUBJECTS = n => n <= 5 ? ['Mathematics', 'English', 'Hindi', 'Environmental Studies'] : n <= 10 ? ['Mathematics', 'Science', 'Social Science', 'English', 'Hindi'] : ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English', 'Accountancy', 'Economics'];
const fxClassNo = label => Number((/\d+/.exec(String(label || '')) || [9])[0]);
const fxBookLevel = b => { const [kind, cls] = String(b.level || '').split('|'); return { ncert: kind === 'NCERT', cls: Number(cls) || 0 }; };
function fxBookCard(b) {
  return `<a href="${h(b.url)}" target="_blank" rel="noopener noreferrer" class="es-row"><span class="es-row__icon"><i data-lucide="book-open" class="w-5 h-5"></i></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(b.title)}</p><p class="es-row__sub truncate">${h(b.author || 'NCERT')}</p></div><i data-lucide="external-link" class="w-4 h-4 text-[color:var(--es-teal-700)]"></i></a>`;
}
function renderStudentELibrary(student) {
  const catalogue = extras.elibrary || [];
  const books = catalogue.filter(book => !book.kind || book.kind === 'book');
  const papers = catalogue.filter(item => item.kind === 'pyq' && item.classNo === fxClassNo(student.studentClass));
  const back = FX.elPub ? `<button type="button" class="es-chip" onclick="FX.elPub=null;FX.elSubject=null;render()"><i data-lucide="arrow-left" class="w-3.5 h-3.5 mr-1"></i>E-Library</button>` : fxBack('Library', 'library');
  let body;
  if (FX.elPub === 'pyq') {
    const subjects = [...new Set(papers.map(item => item.subject))].sort((a, b) => a.localeCompare(b));
    const selectedSubject = FX.elSubject || subjects[0];
    const subjectPapers = papers.filter(item => item.subject === selectedSubject);
    body = `<p class="text-xs text-[color:var(--es-ink-soft)]">Class ${fxClassNo(student.studentClass)} previous-year questions</p>${subjects.length ? `<div class="es-tabs">${subjects.map(subject => `<button type="button" class="es-tab ${subject === selectedSubject ? 'es-tab--on' : ''}" data-subject="${h(subject)}" onclick="FX.elSubject=this.dataset.subject;render()">${h(subject)}</button>`).join('')}</div><section class="es-card p-4 space-y-3">${subjectPapers.map(item => `<article class="border-b border-[color:var(--es-line)] last:border-0 pb-3 last:pb-0"><h2 class="text-sm font-extrabold">${h(item.subject)} · Class ${h(item.classNo)}</h2><div class="mt-2 flex flex-col gap-2">${(item.files || []).map(file => `<a href="${h(file.url)}" target="_blank" rel="noopener noreferrer" class="es-chip w-full justify-start"><i data-lucide="${file.name.toLowerCase().endsWith('.pdf') ? 'file-text' : 'image'}" class="w-3.5 h-3.5 mr-1.5"></i><span class="truncate">${h(file.name)}</span></a>`).join('')}</div></article>`).join('')}</section>` : '<div class="es-card"><p class="es-empty">No previous-year papers have been added for your class yet.</p></div>'}`;
  } else if (FX.elPub === 'ncert') {
    const cls = FX.elClass || fxClassNo(student.studentClass);
    const direct = books.filter(b => { const l = fxBookLevel(b); return l.ncert && l.cls === cls; });
    body = `<div class="es-tabs">${Array.from({ length: 12 }, (_, i) => i + 1).map(n => `<button type="button" class="es-tab ${n === cls ? 'es-tab--on' : ''}" onclick="FX.elClass=${n};render()">Class ${n}</button>`).join('')}</div>
      <section class="es-card p-4">${direct.map(fxBookCard).join('')}${NCERT_SUBJECTS(cls).filter(s => !direct.some(b => b.title.toLowerCase().includes(s.toLowerCase()))).map(s => `<a href="https://ncert.nic.in/textbook.php" target="_blank" rel="noopener noreferrer" class="es-row"><span class="es-row__icon"><i data-lucide="book-open" class="w-5 h-5"></i></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(s)} &mdash; Class ${cls}</p><p class="es-row__sub">NCERT textbook</p></div><i data-lucide="external-link" class="w-4 h-4 text-[color:var(--es-teal-700)]"></i></a>`).join('')}</section>`;
  } else if (FX.elPub === 'others') {
    const others = books.filter(b => !fxBookLevel(b).ncert);
    const byAuthor = others.reduce((m, b) => { (m[b.author || 'Other'] = m[b.author || 'Other'] || []).push(b); return m; }, {});
    body = Object.keys(byAuthor).length ? Object.entries(byAuthor).map(([author, list]) => esPanel(h(author), list.map(fxBookCard).join(''))).join('') : '<div class="es-card"><p class="es-empty">Your librarian has not added other books yet.</p></div>';
  } else {
    body = `<div class="es-tiles">${esTile({ title: 'NCERT Books', meta: 'Class 1 to 12', icon: 'book-marked', tone: 'teal', onclick: "FX.elPub='ncert';render()" })}${esTile({ title: 'Other Authors', meta: `${books.filter(b => !fxBookLevel(b).ncert).length} books`, icon: 'library', tone: 'purple', onclick: "FX.elPub='others';render()" })}${esTile({ title: 'Previous-year papers', meta: `Class ${fxClassNo(student.studentClass)} · ${papers.length} folders`, icon: 'files', tone: 'yellow', onclick: "FX.elPub='pyq';FX.elSubject=null;render()" })}</div>`;
  }
  return `<div class="space-y-4 animate-in">${back}${fxHero('E-Library', 'Open books and subject-wise study materials', 'book-open')}${body}</div>`;
}
function renderELibraryManager() {
  const catalogue = extras.elibrary || [];
  const books = catalogue.filter(book => !book.kind || book.kind === 'book');
  const papers = catalogue.filter(item => item.kind === 'pyq');
  return `<div class="space-y-4 animate-in">${fxBack('Librarian Dashboard')}${fxHero('E-Library Catalogue', 'Manage books and class-wise previous-year papers', 'book-open')}
    <button type="button" class="fx-btn w-full" onclick="fxOpenBook()"><i data-lucide="plus" class="w-4 h-4 mr-1.5"></i>Add a book</button>
    <section class="es-card p-4">${books.length ? books.map(b => `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(b.title)}</p><p class="es-row__sub truncate">${fxBookLevel(b).ncert ? 'NCERT &bull; Class ' + fxBookLevel(b).cls : h(b.author || 'Other')}</p></div><button class="es-chip" onclick="fxOpenBook('${h(b.id)}')">Edit</button></div>`).join('') : '<p class="es-empty">No books added yet. NCERT subject links are shown to students automatically.</p>'}</section>
    <section class="es-card p-4 flex flex-col gap-3"><div class="flex items-center justify-between gap-2"><div><h2 class="text-sm font-extrabold">Previous-year papers</h2><p class="text-xs text-[color:var(--es-ink-soft)]">Organize PDFs and photos by class and subject.</p></div><button type="button" class="es-chip es-chip--solid" onclick="fxOpenPyq()">Add papers</button></div>${papers.length ? papers.map(item => `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title truncate">Class ${h(item.classNo)} · ${h(item.subject)}</p><p class="es-row__sub">${(item.files || []).length} file${(item.files || []).length === 1 ? '' : 's'}</p></div><button type="button" class="es-chip" onclick="fxDeletePyq('${h(item.id)}')" aria-label="Delete ${h(item.subject)} paper folder">Delete</button></div>`).join('') : '<p class="es-empty">No paper folders have been added.</p>'}</section></div>`;
}
function fxOpenPyq() {
  openModal(`<form onsubmit="fxSavePyq(event)" class="p-5 space-y-3 overflow-y-auto"><h3 class="text-base font-extrabold">Add previous-year papers</h3><div><label class="fx-label" for="pyq-class">Class</label><select id="pyq-class" name="classNo" class="fx-input" required>${Array.from({ length: 12 }, (_, index) => `<option value="${index + 1}">Class ${index + 1}</option>`).join('')}</select></div><div><label class="fx-label" for="pyq-subject">Subject</label><input id="pyq-subject" name="subject" maxlength="100" required class="fx-input" placeholder="Mathematics"></div><div><label class="fx-label" for="pyq-files">PDFs or photos</label><input id="pyq-files" name="files" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/gif" multiple required class="fx-input"><p class="text-[11px] text-[color:var(--es-ink-soft)]">Up to 8 files per folder; each file must be under 4 MB.</p></div><div class="flex gap-2"><button class="fx-btn flex-1" type="submit">Upload papers</button><button type="button" class="fx-btn fx-btn--ghost" onclick="closeModal()">Cancel</button></div></form>`);
}
async function fxSavePyq(event) {
  event.preventDefault(); const form = event.currentTarget; const files = [...form.elements.namedItem('files').files];
  if (!files.length || files.length > 8) { showToast('Select between 1 and 8 files.', 'error'); return; }
  try { const uploaded = await fxUpload(files); await extraAction({ action: 'add-pyq-resource', classNo: Number(form.classNo.value), subject: form.subject.value, files: uploaded }); closeModal(); render(); showToast('Previous-year papers uploaded.', 'success'); }
  catch (error) { showToast(error.message, 'error'); }
}
async function fxDeletePyq(id) {
  try { await extraAction({ action: 'delete-pyq-resource', id }); render(); showToast('Paper folder deleted.', 'success'); }
  catch (error) { showToast(error.message, 'error'); }
}
function fxOpenBook(id) {
  const b = (extras.elibrary || []).find(x => x.id === id) || {};
  const lv = fxBookLevel(b);
  openModal(`<form onsubmit="fxSaveBook(event,'${h(id || '')}')" class="p-5 space-y-3 overflow-y-auto"><h3 class="text-base font-extrabold">${id ? 'Edit book' : 'Add a book'}</h3>
    <div><label class="fx-label">Publisher</label><select name="kind" class="fx-input" onchange="document.getElementById('bk-cls').hidden=this.value!=='NCERT'"><option value="NCERT" ${lv.ncert || !id ? 'selected' : ''}>NCERT</option><option value="Other" ${id && !lv.ncert ? 'selected' : ''}>Other author</option></select></div>
    <div id="bk-cls" ${id && !lv.ncert ? 'hidden' : ''}><label class="fx-label">Class</label><select name="cls" class="fx-input">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${(lv.cls || 9) === i + 1 ? 'selected' : ''}>Class ${i + 1}</option>`).join('')}</select></div>
    <div><label class="fx-label">Book title</label><input name="title" required maxlength="160" value="${h(b.title || '')}" class="fx-input"></div>
    <div><label class="fx-label">Author</label><input name="author" maxlength="120" value="${h(b.author || '')}" class="fx-input"></div>
    <div><label class="fx-label">Link to the book</label><input name="url" type="url" required placeholder="https://" value="${h(b.url || '')}" class="fx-input"></div>
    <div class="flex gap-2"><button class="fx-btn flex-1" type="submit">Save</button>${id ? `<button type="button" class="fx-btn fx-btn--danger" onclick="fxDeleteBook('${h(id)}')">Delete</button>` : ''}<button type="button" class="fx-btn fx-btn--ghost" onclick="closeModal()">Cancel</button></div></form>`);
}
async function fxSaveBook(event, id) {
  event.preventDefault(); const f = event.currentTarget;
  const level = f.kind.value === 'NCERT' ? `NCERT|${f.cls.value}` : 'Other';
  try { await extraAction({ action: id ? 'update-book' : 'add-book', id, title: f.title.value, author: f.kind.value === 'NCERT' && !f.author.value ? 'NCERT' : f.author.value, url: f.url.value, level }); closeModal(); render(); showToast('Book saved.', 'success'); } catch (error) { showToast(error.message, 'error'); }
}
async function fxDeleteBook(id) { try { await extraAction({ action: 'delete-book', id }); closeModal(); render(); } catch (error) { showToast(error.message, 'error'); } }
function renderStudentLibraryView(student) {
  const issues = serviceData.issues.filter(i => i.studentAdm === student.adm);
  const fines = serviceData.fees.filter(f => f.studentAdm === student.adm && f.issueId);
  return `<div class="space-y-4 animate-in">${fxBack()}${fxHero('Library', 'Your books, fines and the E-Library', 'library')}
    <button type="button" class="fx-btn w-full" onclick="FX.elPub=null;navigatePortal('elibrary')"><i data-lucide="book-open" class="w-4 h-4 mr-1.5"></i>Open E-Library</button>
    ${esPanel('Books issued to you', issues.length ? issues.map(i => `<div class="es-row"><span class="es-row__icon"><i data-lucide="book-open" class="w-5 h-5"></i></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(i.title)}</p><p class="es-row__sub">Issued ${h(i.issueDate)} &bull; Renewal ${h(i.renewalDate)}</p></div><span class="es-badge ${i.returned ? '' : 'es-badge--warn'}">${i.returned ? 'Returned' : 'Issued'}</span></div>`).join('') : '<p class="es-empty">No books issued.</p>')}
    ${esPanel('Library fines', fines.length ? fines.map(f => {
      const paid = fxFeePaidAmount(f), balance = fxFeeBalance(f);
      const status = balance === 0 ? 'Paid' : paid > 0 ? `${formatInr(paid)} paid · ${formatInr(balance)} due` : 'Due';
      return `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title">${h(f.label)}</p><p class="es-row__sub">${h(f.month)}</p></div><span class="es-badge ${balance ? 'es-badge--warn' : ''}">${formatInr(f.amount)} · ${h(status)}</span></div>`;
    }).join('') : '<p class="es-empty">No library fines.</p>')}</div>`;
}

// ----------------------------------------------------------------------------- librarian issue flow (class -> student -> book)
function fxServiceClasses() {
  const map = new Map();
  serviceData.students.forEach(s => { const key = s.classId || s.studentClass || 'Unassigned'; const e = map.get(key) || { key, label: s.studentClass || key, students: [] }; e.students.push(s); map.set(key, e); });
  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}
function renderLibrarianServices() {
  const classes = fxServiceClasses();
  const cls = classes.find(c => c.key === FX.libClass);
  const stu = cls && cls.students.find(s => s.adm === FX.libAdm);
  const active = serviceData.issues.filter(i => !i.returned);
  const crumb = `<div class="flex gap-2 items-center">${stu ? `<button class="es-chip" onclick="FX.libAdm=null;render()"><i data-lucide="arrow-left" class="w-3.5 h-3.5 mr-1"></i>${h(cls.label)}</button>` : cls ? `<button class="es-chip" onclick="FX.libClass=null;render()"><i data-lucide="arrow-left" class="w-3.5 h-3.5 mr-1"></i>Classes</button>` : fxBack()}</div>`;
  let body;
  if (stu) {
    const own = serviceData.issues.filter(i => i.studentAdm === stu.adm);
    body = `<form onsubmit="issueServiceBook(event)" class="${fxCard}"><h2 class="text-sm font-extrabold">Issue a book to ${h(stu.name)}</h2><input type="hidden" name="studentAdm" value="${h(stu.adm)}">
      <div><label class="fx-label">Book title</label><input name="title" maxlength="150" required class="fx-input"></div>
      <div class="grid grid-cols-2 gap-2.5"><div><label class="fx-label">Issue date</label><input name="issueDate" type="date" value="${toLocalDateStr()}" required class="fx-input"></div><div><label class="fx-label">Return by</label><input name="renewalDate" type="date" value="${toLocalDateStr()}" required class="fx-input"></div></div>
      <button class="fx-btn w-full">Issue book</button><p class="text-[11px] text-[color:var(--es-ink-soft)]">${h(stu.name)} is notified as soon as the book is issued.</p></form>
      ${esPanel('Books with this student', own.length ? own.map(fxIssueRow).join('') : '<p class="es-empty">No books issued yet.</p>')}`;
  } else if (cls) {
    body = `<section class="es-card p-4">${cls.students.map(s => `<button type="button" class="es-row w-full text-left" onclick="FX.libAdm='${h(s.adm)}';render()"><span class="es-row__icon"><i data-lucide="user-round" class="w-5 h-5"></i></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(s.name)}</p><p class="es-row__sub">ADM ${h(s.adm)} &bull; ${serviceData.issues.filter(i => i.studentAdm === s.adm && !i.returned).length} books</p></div><i data-lucide="chevron-right" class="w-4 h-4"></i></button>`).join('')}</section>`;
  } else {
    body = `<div class="es-tiles">${classes.map(c => esTile({ title: h(c.label), meta: `${c.students.length} students`, icon: 'school', tone: ['teal', 'blue', 'yellow', 'purple'][c.label.length % 4], onclick: `FX.libClass='${h(c.key)}';render()` })).join('') || '<p class="es-empty">No students yet.</p>'}</div>
      ${esPanel(`Books currently issued (${active.length})`, active.length ? active.map(fxIssueRow).join('') : '<p class="es-empty">All books are back on the shelf.</p>')}`;
  }
  return `<div class="space-y-4 animate-in">${crumb}${fxHero('Issue Books', stu ? 'Fill in the book details' : cls ? 'Choose a student' : 'Choose a class', 'library')}${body}</div>`;
}
function fxIssueRow(i) {
  return `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(i.title)}</p><p class="es-row__sub truncate">${h(serviceStudentName(i.studentAdm))} &bull; due ${h(i.renewalDate)}</p></div>${i.returned ? '<span class="es-badge">Returned</span>' : `<button type="button" data-id="${h(i.id)}" onclick="returnServiceBook(this)" class="es-chip">Return</button>`}<button type="button" data-id="${h(i.id)}" onclick="openServiceFine(this)" class="es-chip">Fine</button></div>`;
}

// ----------------------------------------------------------------------------- fees (accountant + student) and PDF receipts
function fxFeeCategory(f) {
  if (f.category) return f.category;
  if (f.issueId) return 'Library fine';
  const l = String(f.label).toLowerCase();
  return l.includes('van') ? 'Van' : l.includes('smart') ? 'Smart Class' : l.includes('tuition') ? 'Tuition' : 'Other';
}
const fxMonthKey = (year, i) => {
  const d = new Date(year, i, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const fxFeePaidAmount = fee => Math.min(Number(fee.amount) || 0, Math.max(0, Number.isFinite(Number(fee.paidAmount)) ? Number(fee.paidAmount) : fee.paid ? Number(fee.amount) || 0 : 0));
const fxFeeBalance = fee => Math.max(0, (Number(fee.amount) || 0) - fxFeePaidAmount(fee));
const fxMonthTotal = list => list.reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
const fxMonthPaid = list => list.reduce((sum, fee) => sum + fxFeePaidAmount(fee), 0);
const fxMonthBalance = list => list.reduce((sum, fee) => sum + fxFeeBalance(fee), 0);
const fxMonthStatus = list => !list.length ? 'No record' : fxMonthBalance(list) === 0 ? 'Paid' : fxMonthPaid(list) > 0 ? 'Partially paid' : 'Unpaid';
function fxFeeItems(list, accountant) {
  return list.map(fee => {
    const paid = fxFeePaidAmount(fee), balance = fxFeeBalance(fee);
    const status = balance === 0 ? 'Paid' : paid > 0 ? `Partially paid · ${formatInr(paid)}` : 'Due';
    return `<div class="flex items-center justify-between gap-2 py-2 border-b border-[color:var(--es-line)] last:border-0"><div class="min-w-0"><p class="text-[12.5px] font-bold truncate">${h(fxFeeCategory(fee))}</p><p class="text-[11px] text-[color:var(--es-ink-soft)] truncate">${h(fee.label)}</p>${fee.receiptNo ? `<p class="text-[10px] text-[color:var(--es-ink-soft)]">Receipt ${h(fee.receiptNo)}</p>` : ''}</div><div class="flex items-center gap-2 shrink-0"><strong class="text-[12.5px]">${formatInr(fee.amount)}</strong>${accountant ? balance > 0 ? `<button type="button" data-id="${h(fee.id)}" data-balance="${balance}" onclick="openServiceFeePayment(this)" class="es-chip">Record payment</button>` : '<span class="es-badge">Paid</span>' : `<span class="es-badge ${balance ? 'es-badge--warn' : ''}">${h(status)}</span>`}${accountant && !fee.issueId && paid === 0 ? `<button type="button" data-id="${h(fee.id)}" onclick="deleteServiceFee(this)" class="text-rose-600" aria-label="Remove charge"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}</div></div>`;
  }).join('');
}
function fxShowTransactions() {
  FX.feeHistory = true; FX.feeHistoryMode = 'recent'; FX.feeClassId = null; FX.feeAdm = null; FX.preserveFeeHistory = true;
  navigatePortal('ledger');
}
async function fxSelectFeeClass(classId) {
  FX.feeHistory = false; FX.feeClassId = classId; FX.feeAdm = null;
  if (serviceData.baseFees?.[classId]?.length) {
    try {
      const response = await fetch('/api/portal-services', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'apply-base-fees', classId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to apply the class fee plan.');
      await loadServices();
    } catch (error) { showToast(error.message, 'error'); }
  }
  render();
}
function fxToggleFeeMonth(element, key) {
  if (!element.open) return;
  FX.feeOpen = key;
  document.querySelectorAll('details.fx-month[open]').forEach(item => { if (item !== element) item.open = false; });
}
function renderAccountantServices() {
  const classes = fxServiceClasses();
  const cls = classes.find(c => c.key === FX.feeClassId);
  const stu = cls && cls.students.find(s => s.adm === FX.feeAdm);
  const dueOf = adm => fxMonthBalance(serviceData.fees.filter(f => String(f.studentAdm) === String(adm)));
  const paidOf = adm => fxMonthPaid(serviceData.fees.filter(f => String(f.studentAdm) === String(adm)));
  const crumb = FX.feeHistory ? fxBack('Fees') : stu ? `<button class="es-chip" onclick="FX.feeAdm=null;render()"><i data-lucide="arrow-left" class="w-3.5 h-3.5 mr-1"></i>${h(cls.label)}</button>` : cls ? `<button class="es-chip" onclick="FX.feeClassId=null;render()"><i data-lucide="arrow-left" class="w-3.5 h-3.5 mr-1"></i>Classes</button>` : fxBack();
  let body;
  if (FX.feeHistory) {
    const transactions = fxReceiptTransactions();
    const recent = [...transactions.reduce((map, transaction) => {
      const key = `${transaction.studentAdm}:${transaction.month}`;
      const entry = map.get(key) || { ...transaction, amount: 0, labels: [], receiptNo: transaction.receiptNo };
      entry.amount += Number(transaction.amount) || 0;
      entry.labels.push(...transaction.fees.map(fee => fee.label));
      entry.receiptNo ||= transaction.receiptNo;
      if (String(transaction.paidAt || '') > String(entry.paidAt || '')) entry.paidAt = transaction.paidAt;
      map.set(key, entry);
      return map;
    }, new Map()).values()].slice(0, 12);
    const rows = (FX.feeHistoryMode === 'recent' ? recent : transactions).map(transaction => {
      const labels = FX.feeHistoryMode === 'recent' ? [...new Set(transaction.labels)] : transaction.fees.map(fee => fee.label);
      return `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(serviceStudentName(transaction.studentAdm))}${transaction.receiptNo ? ` (${h(transaction.receiptNo)})` : ''}</p><p class="es-row__sub truncate">${h(transaction.month)} &bull; ${h(labels.join(', '))} &bull; ${h(transaction.receiptNo || 'Receipt pending')}</p></div><span class="es-badge">${formatInr(transaction.amount)}</span></div>`;
    }).join('');
    body = `<div class="es-tabs"><button type="button" class="es-tab ${FX.feeHistoryMode === 'recent' ? 'es-tab--on' : ''}" onclick="FX.feeHistoryMode='recent';render()">Recent</button><button type="button" class="es-tab ${FX.feeHistoryMode === 'all' ? 'es-tab--on' : ''}" onclick="FX.feeHistoryMode='all';render()">All transactions</button></div><section class="es-card p-4">${rows || '<p class="es-empty">No paid transactions yet.</p>'}</section>`;
  } else if (stu) {
    const all = serviceData.fees.filter(f => f.studentAdm === stu.adm);
    const months = fxFeeMonthsForStudent(stu, all);
    body = `<div class="space-y-2.5">${months.map(key => {
        const list = all.filter(f => f.month === key); const due = list.filter(f => fxFeeBalance(f) > 0);
        const monthDue = fxMonthBalance(list);
        const [year, month] = key.split('-').map(Number); const name = `${MONTHS[month - 1]} ${year}`;
        const status = fxMonthStatus(list);
        const badge = status === 'No record' ? '<span class="es-badge">No charges</span>' : status === 'Paid' ? '<span class="es-badge">Paid</span>' : `<span class="es-badge es-badge--warn">${h(status)}</span>`;
        return `<details class="es-card fx-month" ${FX.feeOpen === key ? 'open' : ''} ontoggle="fxToggleFeeMonth(this,'${key}')"><summary><span class="font-extrabold text-[13.5px]">${name}</span><span class="flex items-center gap-2"><strong class="text-[12.5px]">${list.length ? formatInr(fxMonthTotal(list)) : ''}</strong>${badge}<i data-lucide="chevron-down" class="w-4 h-4"></i></span></summary>
          <div class="px-4 pb-4">${list.length ? fxFeeItems(list, true) : '<p class="es-empty">Nothing charged for this month.</p>'}
          <div class="flex flex-wrap gap-2 mt-3"><button class="es-chip" onclick="fxOpenCharges('${key}')">Add charges</button>${monthDue > 0 ? `<button class="es-chip es-chip--solid" onclick="fxPayMonth('${key}')">Record remaining fees paid (${formatInr(monthDue)})</button>` : ''}${list.length && !due.length ? `<button class="es-chip" onclick="fxDownloadReceipt('${h(stu.adm)}','${key}')"><i data-lucide="download" class="w-3.5 h-3.5 mr-1"></i>Receipt PDF</button>` : ''}</div></div></details>`;
      }).join('')}</div>`;
  } else if (cls) {
    const students = cls.students.filter(s => FX.feeStatus === 'all' || (FX.feeStatus === 'due' ? dueOf(s.adm) > 0 : FX.feeStatus === 'paid' ? paidOf(s.adm) > 0 && dueOf(s.adm) === 0 : true));
    body = `<div class="flex items-center justify-between gap-2"><div class="es-tabs"><button type="button" class="es-tab ${FX.feeStatus === 'all' ? 'es-tab--on' : ''}" onclick="FX.feeStatus='all';render()">All</button><button type="button" class="es-tab ${FX.feeStatus === 'paid' ? 'es-tab--on' : ''}" onclick="FX.feeStatus='paid';render()">Paid</button><button type="button" class="es-tab ${FX.feeStatus === 'due' ? 'es-tab--on' : ''}" onclick="FX.feeStatus='due';render()">Due</button></div><button type="button" class="es-chip" onclick="fxOpenBaseFees('${h(cls.key)}')">Base fees</button></div><section class="es-card p-4">${students.map(s => { const d = dueOf(s.adm), p = paidOf(s.adm); const status = d ? 'Due' : p ? 'Paid' : 'No fees'; return `<div class="es-row"><span class="es-row__icon"><i data-lucide="user-round" class="w-5 h-5"></i></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(s.name)}</p><p class="es-row__sub">ADM ${h(s.adm)} &bull; Paid ${formatInr(p)} &bull; Due ${formatInr(d)}</p></div><span class="es-badge ${d ? 'es-badge--warn' : ''}">${status}</span><button type="button" class="es-chip" onclick="FX.feeAdm='${h(s.adm)}';render()">Months</button></div>`; }).join('') || '<p class="es-empty">No students match this fee status.</p>'}</section>`;
  } else {
    const pending = fxMonthBalance(serviceData.fees);
    body = `<div class="es-tiles">${classes.map(c => esTile({ title: h(c.label), meta: `${c.students.length} students`, icon: 'school', tone: ['teal', 'blue', 'yellow', 'purple'][c.label.length % 4], onclick: `fxSelectFeeClass('${h(c.key)}')` })).join('') || '<p class="es-empty">No classes yet.</p>'}</div>
      <div class="flex items-center justify-between gap-2"><p class="text-[12px] font-bold text-[color:var(--es-ink-soft)]">Unpaid: ${formatInr(pending)}</p><div class="flex gap-2"><button type="button" onclick="fxOpenReceiptSettings()" class="es-chip">Receipt setup</button><button onclick="exportServiceFees()" class="es-chip">Export ledger</button></div></div>`;
  }
  return `<div class="space-y-4 animate-in">${crumb}${fxHero(FX.feeHistory ? 'Fee Transactions' : stu ? h(stu.name) : 'Class-wise Fees', FX.feeHistory ? 'Recent receipts and full payment history' : stu ? `${h(cls.label)} &bull; ADM ${h(stu.adm)}` : cls ? 'Choose a student' : 'Choose a class', 'wallet')}${body}</div>`;
}
function fxFeeMonthsForStudent(student, fees) {
  const joined = typeof student.doj === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(student.doj) ? student.doj.slice(0, 7) : '';
  if (!joined) return [...new Set(fees.map(f => f.month))].sort();
  const [year, month] = joined.split('-').map(Number);
  const scheduleMonths = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(year, month - 1 + index, 1);
    return fxMonthKey(date.getFullYear(), date.getMonth());
  });
  return [...new Set([...scheduleMonths, ...fees.map(fee => fee.month)])].sort();
}
function fxOpenBaseFees(classId) {
  const items = serviceData.baseFees?.[classId] || [{ category: 'Admission Fees', amount: '' }, { category: 'Tuition Fees', amount: '' }];
  const rows = items.map(item => `<tr class="fee-line border-b border-slate-100"><td class="py-2 pr-2"><input aria-label="Fee item name" name="category" value="${h(item.category)}" maxlength="80" class="fx-input"></td><td class="py-2"><input aria-label="Fee amount" name="amount" type="number" min="1" max="10000000" value="${h(item.amount)}" class="fx-input"></td></tr>`).join('');
  openModal(`<form onsubmit="fxSaveBaseFees(event,'${h(classId)}')" class="p-5 flex flex-col gap-3 overflow-y-auto"><h3 class="text-base font-extrabold">Default fee plan</h3><p class="text-xs text-[color:var(--es-ink-soft)]">Admission is billed only in the joining month. Other items recur monthly for 12 months, through the month before the joining month next year.</p><table class="w-full text-left text-xs"><thead><tr><th class="pb-1">Fee item</th><th class="pb-1">Amount (INR)</th></tr></thead><tbody id="base-fee-lines">${rows}</tbody></table><button type="button" class="es-chip self-start" onclick="fxAddBaseFeeRow()">+ Add a fee item</button><div class="flex gap-2"><button class="fx-btn flex-1" type="submit">Save and apply to class</button><button type="button" class="fx-btn fx-btn--ghost" onclick="closeModal()">Cancel</button></div></form>`);
}
function fxAddBaseFeeRow() {
  const tbody = document.getElementById('base-fee-lines');
  if (!tbody) return;
  const row = document.createElement('tr');
  row.className = 'fee-line border-b border-slate-100';
  row.innerHTML = '<td class="py-2 pr-2"><input aria-label="Fee item name" name="category" maxlength="80" placeholder="Other charges" class="fx-input"></td><td class="py-2"><input aria-label="Fee amount" name="amount" type="number" min="1" max="10000000" placeholder="0" class="fx-input"></td>';
  tbody.appendChild(row);
}
async function fxSaveBaseFees(event, classId) {
  event.preventDefault();
  const items = [...event.currentTarget.querySelectorAll('.fee-line')].map(row => ({ category: row.querySelector('[name="category"]').value.trim(), amount: Number(row.querySelector('[name="amount"]').value) })).filter(item => item.category && item.amount > 0);
  if (!items.length) { showToast('Enter at least one fee item.', 'error'); return; }
  try {
    const response = await fetch('/api/portal-services', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set-base-fees', classId, items }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to save default fees.');
    await loadServices(); closeModal(); render(); showToast('Default fees saved and applied to the class.', 'success');
  } catch (error) { showToast(error.message, 'error'); }
}
function exportServiceFees(classId) {
  const classes = fxServiceClasses();
  if (!classId) {
    openModal(`<div class="p-5 space-y-3"><h3 class="text-base font-extrabold">Export fee ledger</h3><p class="text-xs text-[color:var(--es-ink-soft)]">Choose a class to download its joining-month fee status ledger.</p><div class="space-y-2">${classes.map(c => `<button type="button" class="es-row w-full text-left" onclick="exportServiceFees('${h(c.key)}')">${h(c.label)} <i data-lucide="download" class="ml-auto h-4 w-4"></i></button>`).join('') || '<p class="es-empty">No classes available.</p>'}</div><button type="button" class="fx-btn fx-btn--ghost w-full" onclick="closeModal()">Cancel</button></div>`);
    return;
  }
  const cls = classes.find(item => item.key === classId);
  if (!cls) return;
  const teacher = state.db.teachers.find(item => item.schoolId === state.session.schoolId && item.assignedClassId === classId);
  const months = [...new Set(cls.students.flatMap(student => fxFeeMonthsForStudent(student, [])))].sort();
  const cell = value => { let str = String(value ?? ''); if (/^[\t\r ]*[=+@-]/.test(str)) str = "'" + str; return '"' + str.replace(/"/g, '""') + '"'; };
  const rows = [[`Class: ${cls.label}`, `Incharge: ${teacher?.name || 'Not assigned'}`, `Downloaded: ${new Date().toLocaleDateString('en-IN')}`], ['Admission number', 'Student name', ...months.map(month => `${month} (Paid/Unpaid)`)], ...cls.students.map(student => [student.adm, student.name, ...months.map(month => {
    if (!fxFeeMonthsForStudent(student, []).includes(month)) return '—';
    const entries = serviceData.fees.filter(fee => fee.studentAdm === student.adm && fee.month === month);
    const expected = (serviceData.baseFees?.[classId] || []).filter(item => month === fxFeeMonthsForStudent(student, [])[0] || !/admission/i.test(item.category));
    return entries.length ? fxMonthStatus(entries) : expected.length ? 'Unpaid' : 'No charge';
  })])];
  const url = URL.createObjectURL(new Blob([rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = `fee-ledger-class-${String(cls.label).replace(/[^a-z0-9-]/gi, '-')}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); closeModal();
}
function fxOpenReceiptSettings() {
  const assets = serviceData.receiptAssets || {};
  const upi = serviceData.upiDetails || {};
  const fields = [['letterheadUrl', 'School letterhead'], ['principalSignatureUrl', 'Principal signature'], ['accountantSignatureUrl', 'Accountant signature']];
  openModal(`<form onsubmit="fxSaveReceiptSettings(event)" class="p-5 flex flex-col gap-3 overflow-y-auto"><h3 class="text-base font-extrabold">Receipt letterhead & signatures</h3><p class="text-xs text-[color:var(--es-ink-soft)]">Upload the school letterhead for the top of the document and principal/accountant signatures for the bottom.</p>${fields.map(([key, label]) => `<label class="fx-label">${label}${assets[key] ? `<img src="${h(assets[key])}" alt="Current ${label.toLowerCase()}" class="mt-2 h-14 max-w-full object-contain">` : ''}<input type="file" name="${key}" accept="image/png,image/jpeg" class="fx-input mt-2"></label>`).join('')}<section class="border-t border-[color:var(--es-line)] pt-3 space-y-2"><h4 class="text-sm font-extrabold">Student UPI payment details</h4><p class="text-xs text-[color:var(--es-ink-soft)]">Students can open their UPI app to pay. The fee ledger updates only after you verify and record the payment.</p><label class="fx-label">School UPI ID<input name="upiVpa" type="text" inputmode="email" autocomplete="off" maxlength="160" value="${h(upi.vpa || '')}" placeholder="school@bank" class="fx-input mt-1"></label><label class="fx-label">Payee name<input name="upiPayeeName" type="text" autocomplete="organization" maxlength="100" value="${h(upi.payeeName || '')}" placeholder="School name" class="fx-input mt-1"></label></section><div class="flex flex-col gap-2"><button class="fx-btn w-full" type="submit">Save receipt and payment settings</button><button type="button" class="es-chip justify-center" onclick="fxDownloadSampleReceipt()">Download sample receipt</button><button type="button" class="fx-btn fx-btn--ghost" onclick="closeModal()">Cancel</button></div></form>`);
}
async function fxSaveReceiptSettings(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const assets = { ...(serviceData.receiptAssets || {}) };
  try {
    for (const key of ['letterheadUrl', 'principalSignatureUrl', 'accountantSignatureUrl']) {
      const file = form.elements[key].files[0];
      if (file) assets[key] = (await fxUpload([file]))[0].url;
    }
    const upiDetails = {
      vpa: String(form.elements.upiVpa.value || '').trim(),
      payeeName: String(form.elements.upiPayeeName.value || '').trim(),
    };
    const response = await fetch('/api/portal-services', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set-receipt-assets', assets, upiDetails }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to save receipt settings.');
    await loadServices(); closeModal(); render(); showToast('Receipt assets saved.', 'success');
  } catch (error) { showToast(error.message, 'error'); }
}
function fxReceiptTransactions(query = '') {
  const normalized = query.trim().toUpperCase();
  const groups = new Map();
  (serviceData.fees || []).forEach(fee => {
    const payments = Array.isArray(fee.payments) && fee.payments.length ? fee.payments : fee.paid && fee.receiptNo ? [{ amount: fee.amount, paidAt: fee.paidAt, paidBy: fee.paidBy, receiptNo: fee.receiptNo }] : [];
    payments.forEach(payment => {
      const receiptNo = String(payment.receiptNo || '');
      if (!receiptNo || normalized && !receiptNo.toUpperCase().includes(normalized)) return;
      const group = groups.get(receiptNo) || { receiptNo, fees: [], amount: 0, studentAdm: fee.studentAdm, month: fee.month, paidAt: payment.paidAt, paidBy: payment.paidBy };
      group.fees.push({ ...fee, amount: Number(payment.amount) || 0, paidAt: payment.paidAt, paidBy: payment.paidBy, receiptNo });
      group.amount += Number(payment.amount) || 0;
      if (String(payment.paidAt || '') > String(group.paidAt || '')) group.paidAt = payment.paidAt;
      if (!group.paidBy && payment.paidBy) group.paidBy = payment.paidBy;
      groups.set(receiptNo, group);
    });
  });
  return [...groups.values()].sort((a, b) => String(b.paidAt || '').localeCompare(String(a.paidAt || '')));
}
function fxReceiptSearchRows(query = '') {
  const transactions = fxReceiptTransactions(query).slice(0, 30);
  return transactions.length ? transactions.map(item => `<button type="button" class="es-row w-full text-left" onclick="fxShowVerifiedReceipt('${h(item.receiptNo)}')"><span class="es-row__icon"><i data-lucide="receipt-text" class="w-5 h-5"></i></span><span class="min-w-0 flex-1"><strong class="es-row__title block truncate">${h(serviceStudentName(item.studentAdm))} · ${h(item.receiptNo)}</strong><span class="es-row__sub block truncate">${h(item.month)} · ${formatInr(item.amount)}</span></span><span class="es-badge">Paid</span></button>`).join('') : '<p class="es-empty">No paid receipt matches that number.</p>';
}
function fxRefreshReceiptSearch(input, targetId) {
  const target = document.getElementById(targetId);
  if (target) target.innerHTML = fxReceiptSearchRows(input.value);
}
function fxReceiptSearchMarkup(targetId) {
  return `<form onsubmit="event.preventDefault();fxRefreshReceiptSearch(this.querySelector('input'),'${targetId}')" class="flex gap-2"><label class="sr-only" for="${targetId}-query">Receipt number</label><input id="${targetId}-query" name="receiptNumber" maxlength="80" autocomplete="off" placeholder="Enter receipt number" value="${h(FX.receiptSearch)}" oninput="FX.receiptSearch=this.value;fxRefreshReceiptSearch(this,'${targetId}')" class="fx-input min-w-0 flex-1"><button class="es-chip" type="submit">Search</button></form><div id="${targetId}" class="space-y-1">${fxReceiptSearchRows(FX.receiptSearch)}</div>`;
}
function fxOpenReceiptVerification() {
  FX.receiptSearch = '';
  openModal(`<div class="p-5 flex flex-col gap-3 overflow-y-auto"><div><h2 class="text-base font-extrabold">Verify fee receipt</h2><p class="text-xs text-[color:var(--es-ink-soft)]">Search paid receipts visible to your account.</p></div>${fxReceiptSearchMarkup('receipt-verify-results')}<button type="button" onclick="closeModal()" class="fx-btn fx-btn--ghost">Close</button></div>`);
}
function fxShowVerifiedReceipt(receiptNo) {
  const transaction = fxReceiptTransactions().find(item => item.receiptNo === receiptNo);
  if (!transaction) return fxAlert('Receipt not found', 'That number is not a paid receipt visible to your account. Check the number and try again.');
  const student = (serviceData.students || []).find(item => item.adm === transaction.studentAdm) || fxStudentOf(transaction.studentAdm) || {};
  const paidAt = transaction.paidAt ? new Date(transaction.paidAt).toLocaleString('en-IN') : 'Recorded payment';
  const rows = transaction.fees.map(fee => `<div class="es-row"><span class="min-w-0 flex-1"><strong class="es-row__title block">${h(fee.label)}</strong><span class="es-row__sub">${h(fee.month)} · ${h(fee.paidBy || transaction.paidBy || 'Accountant')}</span></span><span class="es-badge">${formatInr(fee.amount)}</span></div>`).join('');
  openModal(`<div class="p-5 flex flex-col gap-3 overflow-y-auto"><div class="flex items-start justify-between gap-3"><div><h2 class="text-base font-extrabold">Receipt verified</h2><p class="text-xs text-[color:var(--es-ink-soft)]">${h(transaction.receiptNo)}</p></div><span class="es-badge">Paid</span></div><section class="es-card p-3"><p class="es-row__title">${h(student.name || serviceStudentName(transaction.studentAdm))}</p><p class="es-row__sub">Admission ${h(transaction.studentAdm)} · ${h(student.studentClass || '')}</p><p class="es-row__sub">Paid ${h(paidAt)}</p><p class="es-row__sub">Received by ${h(transaction.paidBy || 'Accountant')}</p></section><section class="es-card p-3">${rows}<div class="es-row"><strong class="flex-1">Total paid</strong><strong>${formatInr(transaction.amount)}</strong></div></section><button type="button" onclick="fxOpenReceiptVerification()" class="es-chip justify-center">Verify another receipt</button><button type="button" onclick="closeModal()" class="fx-btn fx-btn--ghost">Close</button></div>`);
}
function renderReceiptVerificationPage() {
  const principal = state.session.role === 'principal';
  return `<div class="space-y-4 animate-in">${fxBack(principal ? 'Principal Dashboard' : 'Accountant Dashboard')}${fxHero('Verify fee receipt', principal ? 'Search receipts across your school' : 'Look up a receipt number and confirm payment details', 'badge-check')}<section class="es-card p-4 flex flex-col gap-3"><p class="text-xs text-[color:var(--es-ink-soft)]">Only recorded paid transactions have receipt numbers. Teacher searches are limited to their assigned class.</p>${fxReceiptSearchMarkup('receipt-page-results')}</section></div>`;
}
function renderReceiptTools() {
  return `<div class="space-y-4 animate-in">${fxBack('Accountant Dashboard')}${fxHero('Receipt setup & verification', 'Upload authorized signatures, preview the sample, and confirm paid receipts', 'receipt-text')}<section class="es-card p-4 flex flex-col gap-3"><h2 class="text-sm font-extrabold">Receipt branding</h2><p class="text-xs text-[color:var(--es-ink-soft)]">The letterhead appears at the top of receipts. Principal and accountant signatures appear at the bottom.</p><button type="button" class="fx-btn" onclick="fxOpenReceiptSettings()">Manage receipt assets</button></section><section class="es-card p-4 flex flex-col gap-3"><h2 class="text-sm font-extrabold">Verify a payment</h2><p class="text-xs text-[color:var(--es-ink-soft)]">Search by the receipt number issued when the accountant records a payment.</p>${fxReceiptSearchMarkup('receipt-tools-results')}</section></div>`;
}
async function fxDownloadSampleReceipt() {
  if (!window.jspdf) return showToast('Receipt PDF tools are unavailable. Please reload and try again.', 'error');
  const assets = serviceData.receiptAssets || {};
  const [letterhead, principalSignature, accountantSignature] = await Promise.all([
    fxReceiptImage(assets.letterheadUrl), fxReceiptImage(assets.principalSignatureUrl),
    fxReceiptImage(assets.accountantSignatureUrl),
  ]);
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  const line = (value, x, y, size = 10, style = 'normal') => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.text(String(value), x, y); };
  if (letterhead) doc.addImage(letterhead.data, letterhead.format, 40, 18, 515, 58);
  else { doc.setFillColor(21, 94, 99); doc.rect(0, 0, 595, 78, 'F'); doc.setTextColor(255, 255, 255); line(fxSchool().name || 'School', 40, 43, 20, 'bold'); }
  doc.setTextColor(30, 41, 59);
  line('SAMPLE FEE RECEIPT — NOT A PAYMENT', 40, 94, 12, 'bold');
  doc.setDrawColor(200, 220, 222); doc.line(40, 176, 555, 176);
  line('Receipt No: SAMPLE-ONLY', 40, 199); line('Student: Sample Student', 40, 220, 11, 'bold');
  line('Admission no: SAMPLE-001', 300, 220); line('Fee month: January 2026', 40, 240);
  const approvers = [
    ['Principal', principalSignature, fxSchool().principalName || 'Principal'],
    ['Accountant', accountantSignature, state.session.displayName || 'Accountant'],
  ];
  approvers.forEach(([label, image, name], index) => {
    const x = 80 + index * 300;
    line(label, x, 670, 9, 'bold');
    if (image) doc.addImage(image.data, image.format, x, 626, 110, 34);
    line(String(name).slice(0, 24), x, 688, 8);
  });
  line('Particulars', 40, 275, 10, 'bold'); line('Status', 380, 275, 10, 'bold'); line('Amount (INR)', 555, 275, 10, 'bold');
  doc.line(40, 283, 555, 283); line('Tuition fee', 40, 304); line('Paid', 380, 304); doc.text('5,000', 555, 304, { align: 'right' });
  doc.line(40, 320, 555, 320); line('Total', 40, 342, 11, 'bold'); doc.text('INR 5,000', 555, 342, { align: 'right' });
  line('Sample preview only. This document is not proof of payment.', 40, 390, 9);
  doc.save('sample-fee-receipt.pdf');
}
function fxAddFeeRow() {
  const tbody = document.getElementById('fee-lines');
  if (!tbody) return;
  const row = document.createElement('tr');
  row.className = 'fee-line border-b border-slate-100';
  row.innerHTML = '<td class="py-2 pr-2"><input aria-label="Fee item name" name="category" maxlength="80" placeholder="Other fee" class="fx-input"></td><td class="py-2"><input aria-label="Fee amount" name="amount" type="number" min="0" max="10000000" placeholder="0" class="fx-input"></td>';
  tbody.appendChild(row);
}
function fxOpenCharges(month) {
  const defaults = ['Admission Fees', 'Tuition Fees', 'Smart Class Fees', 'Van Fees'];
  const rows = defaults.map(cat => `<tr class="fee-line border-b border-slate-100"><td class="py-2 pr-2"><input aria-label="Fee item name" name="category" value="${cat}" maxlength="80" class="fx-input"></td><td class="py-2"><input aria-label="Fee amount" name="amount" type="number" min="0" max="10000000" placeholder="0" class="fx-input"></td></tr>`).join('');
  openModal(`<form onsubmit="fxSaveCharges(event,'${h(month)}')" class="p-5 flex flex-col gap-3 overflow-y-auto"><h3 class="text-base font-extrabold">Charges for ${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}</h3><p class="text-xs text-[color:var(--es-ink-soft)]">Enter amounts for the fee items; leave unused rows blank.</p>
    <table class="w-full text-left text-xs"><thead><tr><th class="pb-1">Fee item</th><th class="pb-1">Amount (INR)</th></tr></thead><tbody id="fee-lines">${rows}</tbody></table><button type="button" class="es-chip self-start" onclick="fxAddFeeRow()">+ Add a row</button>
    <div class="flex gap-2"><button class="fx-btn flex-1" type="submit">Add charges</button><button type="button" class="fx-btn fx-btn--ghost" onclick="closeModal()">Cancel</button></div></form>`);
}
async function fxSaveCharges(event, month) {
  event.preventDefault(); const f = event.currentTarget; const posts = [];
  f.querySelectorAll('.fee-line').forEach(row => { const cat = row.querySelector('[name="category"]').value.trim(); const amount = Math.round(Number(row.querySelector('[name="amount"]').value)); if (cat && amount > 0) posts.push({ action: 'add-fee', studentAdm: FX.feeAdm, month, category: cat.slice(0, 40), label: cat, amount }); });
  if (!posts.length) { showToast('Enter at least one amount.', 'error'); return; }
  try {
    for (const body of posts) {
      const response = await fetch('/api/portal-services', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Unable to add charge.');
    }
    FX.feeOpen = month; await loadServices(); closeModal(); render(); showToast('Charges added.', 'success');
  } catch (error) { showToast(error.message, 'error'); }
}
async function fxPayMonth(month) {
  try { FX.feeOpen = month; await serviceAction({ action: 'pay-month', studentAdm: FX.feeAdm, month }); showToast('Month marked as paid. Receipt is ready.', 'success'); } catch (error) { showToast(error.message, 'error'); }
}
function renderStudentServiceFees(student) {
  const fees = (serviceData.fees || []).filter(fee => fee.studentAdm === student.adm);
  const paidTotal = fxMonthPaid(fees);
  const pendingTotal = fxMonthBalance(fees);
  const total = paidTotal + pendingTotal;
  const months = new Map();
  fees.forEach(fee => {
    const month = String(fee.month || 'undated');
    const monthFees = months.get(month) || [];
    monthFees.push(fee);
    months.set(month, monthFees);
  });
  const monthLabel = month => {
    const match = /^(\d{4})-(\d{2})$/.exec(month);
    return match ? new Date(Number(match[1]), Number(match[2]) - 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : month === 'undated' ? 'Date not specified' : month;
  };
  const monthCards = [...months.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([month, items]) => {
    const monthPaid = fxMonthPaid(items);
    const monthPending = fxMonthBalance(items);
    return `<article class="rounded-2xl border border-[color:var(--es-line)] bg-white p-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div><h3 class="text-sm font-extrabold text-[color:var(--es-ink)]">${h(monthLabel(month))}</h3><p class="mt-1 text-[11px] text-[color:var(--es-ink-soft)]">${items.length} fee item${items.length === 1 ? '' : 's'}</p></div>
        <div class="text-right"><p class="text-sm font-extrabold">${formatInr(fxMonthTotal(items))}</p><p class="mt-1 text-[10px] text-[color:var(--es-ink-soft)]">${monthPending ? `${formatInr(monthPaid)} paid · ${formatInr(monthPending)} due` : 'Paid in full'}</p></div>
      </div>
      <div class="mt-3 divide-y divide-[color:var(--es-line)]">${items.map(fee => {
        const paid = fxFeePaidAmount(fee), balance = fxFeeBalance(fee);
        const status = balance === 0 ? 'Paid' : paid > 0 ? `${formatInr(paid)} paid · ${formatInr(balance)} due` : 'Due';
        return `<div class="flex items-center justify-between gap-3 py-2.5"><div class="min-w-0"><p class="truncate text-xs font-bold">${h(fee.label || fxFeeCategory(fee))}</p>${fee.receiptNo ? `<p class="mt-0.5 truncate text-[10px] text-[color:var(--es-ink-soft)]">Receipt ${h(fee.receiptNo)}</p>` : ''}</div><div class="flex shrink-0 items-center gap-2"><strong class="text-xs">${formatInr(fee.amount)}</strong><span class="es-badge ${balance ? 'es-badge--warn' : ''}">${h(status)}</span></div></div>`;
      }).join('')}</div>
    </article>`;
  }).join('');
  const paymentEvents = fees.flatMap(fee => {
    const events = Array.isArray(fee.payments) && fee.payments.length ? fee.payments : fee.paid ? [{ id: fee.id, amount: fee.amount, paidAt: fee.paidAt, receiptNo: fee.receiptNo }] : [];
    return events.map(payment => ({ ...payment, month: fee.month, label: fee.label || fxFeeCategory(fee) }));
  });
  const receiptGroups = new Map();
  paymentEvents.forEach(payment => {
    const key = payment.receiptNo || payment.id || `${payment.month || 'undated'}:${payment.paidAt || payment.label}`;
    const receipt = receiptGroups.get(key) || { receiptNo: payment.receiptNo, month: payment.month, paidAt: payment.paidAt, amount: 0, labels: [] };
    receipt.amount += Number(payment.amount) || 0;
    receipt.labels.push(payment.label);
    if (String(payment.paidAt || '') > String(receipt.paidAt || '')) receipt.paidAt = payment.paidAt;
    receiptGroups.set(key, receipt);
  });
  const paymentRows = [...receiptGroups.values()].sort((a, b) => String(b.paidAt || '').localeCompare(String(a.paidAt || ''))).map(receipt => {
    const paidDate = receipt.paidAt ? new Date(receipt.paidAt) : null;
    const paidDateLabel = paidDate && !Number.isNaN(paidDate.getTime()) ? paidDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date not recorded';
    return `<div class="flex items-center justify-between gap-3 py-3"><div class="min-w-0"><p class="truncate text-xs font-bold">${h(receipt.receiptNo || 'Payment recorded')}</p><p class="mt-1 truncate text-[11px] text-[color:var(--es-ink-soft)]">${h(monthLabel(String(receipt.month || 'undated')))} · ${h(receipt.labels.join(', '))}</p><p class="mt-0.5 text-[10px] text-[color:var(--es-ink-soft)]">${h(paidDateLabel)}</p></div><strong class="shrink-0 text-xs">${formatInr(receipt.amount)}</strong></div>`;
  }).join('');
  return `<section class="es-card p-4 space-y-3"><h2 class="es-section-title">Fee summary</h2><div class="grid grid-cols-3 gap-2"><div class="rounded-xl bg-slate-50 p-2"><span class="block text-[10px] text-[color:var(--es-ink-soft)]">Total fees</span><strong class="text-[12px]">${formatInr(total)}</strong></div><div class="rounded-xl bg-emerald-50 p-2"><span class="block text-[10px] text-emerald-700">Paid</span><strong class="text-[12px] text-emerald-800">${formatInr(paidTotal)}</strong></div><div class="rounded-xl bg-rose-50 p-2"><span class="block text-[10px] text-rose-700">Pending</span><strong class="text-[12px] text-rose-800">${formatInr(pendingTotal)}</strong></div></div></section>
    <section class="es-card p-4 space-y-3" aria-labelledby="student-fee-breakdown-title"><div class="flex items-start justify-between gap-3"><div><h2 id="student-fee-breakdown-title" class="es-section-title">Fee breakdown</h2><p class="mt-1 text-[11px] text-[color:var(--es-ink-soft)]">Recorded fee items and current status</p></div><i data-lucide="list-checks" class="h-5 w-5 text-[color:var(--es-teal-700)]" aria-hidden="true"></i></div>${monthCards || '<p class="es-empty">No fee items have been recorded for this account.</p>'}</section>
    <section class="es-card p-4 space-y-2" aria-labelledby="student-payment-history-title"><div class="flex items-center justify-between gap-3"><div><h2 id="student-payment-history-title" class="es-section-title">Payment history</h2><p class="mt-1 text-[11px] text-[color:var(--es-ink-soft)]">Payments already recorded by the school</p></div><span class="es-badge">${receiptGroups.size} payments</span></div><div class="divide-y divide-[color:var(--es-line)]">${paymentRows || '<p class="es-empty py-3">No payments have been recorded yet.</p>'}</div></section>`;
}
const _fxStudentFeePage = renderStudentFeesView;
renderStudentFeesView = function (school, student) {
  const fees = (serviceData.fees || []).filter(f => f.studentAdm === student.adm);
  const pending = fxMonthBalance(fees);
  const dueAmount = `INR ${pending.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return _fxStudentFeePage(school, { ...student, dueAmount });
};
async function fxReceiptImage(url) {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!['image/png', 'image/jpeg'].includes(blob.type)) return null;
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob);
    });
    return { data, format: blob.type === 'image/jpeg' ? 'JPEG' : 'PNG' };
  } catch { return null; }
}
async function fxDownloadReceipt(adm, month) {
  const list = serviceData.fees.filter(f => f.studentAdm === adm && f.month === month);
  if (!list.length || !window.jspdf) { showToast('Receipt could not be generated. Please try again.', 'error'); return; }
  const school = fxSchool(); const student = fxStudentOf(adm) || serviceData.students.find(s => s.adm === adm) || { name: adm };
  const paidItem = list.filter(f => f.paidAt).sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
  const paidAt = paidItem ? new Date(paidItem.paidAt) : new Date();
  const isPaid = list.every(f => fxFeeBalance(f) === 0);
  const receiptNo = list.find(f => f.receiptNo)?.receiptNo || `BILL-${adm}-${month}`;
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  const line = (text, x, y, size = 10, style = 'normal') => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.text(String(text), x, y); };
  const assets = serviceData.receiptAssets || {};
  const [letterhead, principalSignature, accountantSignature] = await Promise.all([
    fxReceiptImage(assets.letterheadUrl), fxReceiptImage(assets.principalSignatureUrl),
    fxReceiptImage(assets.accountantSignatureUrl),
  ]);
  if (letterhead) doc.addImage(letterhead.data, letterhead.format, 40, 18, 515, 58);
  else { doc.setFillColor(21, 94, 99); doc.rect(0, 0, 595, 78, 'F'); doc.setTextColor(255, 255, 255); line(school.name || 'School', 40, 43, 20, 'bold'); }
  doc.setTextColor(30, 41, 59);
  line(isPaid ? 'FEE RECEIPT' : 'FEE BILL', 40, 94, 12, 'bold');
  line(`Receipt No: ${receiptNo}`, 40, 112); line(`Date & time: ${paidAt.toLocaleString('en-IN')}`, 300, 112);
  line(`Student: ${student.name}`, 40, 202, 11, 'bold'); line(`Admission no: ${adm}`, 300, 202); line(`Class: ${student.studentClass || ''}`, 40, 222); line(`Fee month: ${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`, 300, 222);
  doc.setDrawColor(200, 220, 222); doc.line(40, 240, 555, 240);
  line('Particulars', 40, 260, 10, 'bold'); line('Status', 380, 260, 10, 'bold'); line('Amount (INR)', 555, 260, 10, 'bold');
  let y = 282;
  list.forEach(f => { const paid = fxFeePaidAmount(f), balance = fxFeeBalance(f); const status = balance === 0 ? 'Paid' : paid > 0 ? `Partial: INR ${paid.toLocaleString('en-IN')} paid` : 'Due'; line(`${fxFeeCategory(f)} - ${f.label}`.slice(0, 55), 40, y); line(status, 380, y); doc.text(Number(f.amount).toLocaleString('en-IN'), 555, y, { align: 'right' }); y += 22; });
  doc.line(40, y, 555, y); y += 24;
  line('Total', 40, y, 12, 'bold'); doc.setFont('helvetica', 'bold'); doc.text(`INR ${fxMonthTotal(list).toLocaleString('en-IN')}`, 555, y, { align: 'right' });
  y += 36; line(isPaid ? 'This is a computer generated receipt.' : 'Fee bill — payment is pending.', 40, y, 9);
  if (y > 680) doc.addPage();
  doc.setDrawColor(200, 220, 222); doc.line(40, 720, 555, 720);
  const approvers = [
    ['Principal', principalSignature, school.principalName || 'Principal'],
    ['Accountant', accountantSignature, (paidItem && paidItem.paidBy) || state.session.displayName || 'Accountant'],
  ];
  approvers.forEach(([label, image, name], index) => {
    const x = 80 + index * 300;
    line(label, x, 738, 8, 'bold');
    if (image) doc.addImage(image.data, image.format, x, 744, 110, 30);
    line(String(name).slice(0, 24), x, 790, 8);
  });
  doc.save(`${isPaid ? 'receipt' : 'fee-bill'}-${receiptNo}.pdf`);
}

// ----------------------------------------------------------------------------- timetable
function renderStudentTimetableView(school, student) {
  const lectures = state.db.lectures.filter(l => l.schoolId === school.id && l.classId === student.classId);
  const todayName = DAYS_OF_WEEK.includes(esWeekdayName()) ? esWeekdayName() : DAYS_OF_WEEK[0];
  const day = FX.ttDay || todayName;
  const list = lectures.filter(l => l.day === day).sort((a, b) => a.start24.localeCompare(b.start24));
  const isTodayTab = day === esWeekdayName();
  return `<div class="space-y-4 animate-in">${fxBack()}${fxHero('Time Table', `${h(student.studentClass)} &bull; day-wise lectures`, 'calendar-days')}
    <div class="es-tabs">${DAYS_OF_WEEK.map(d => `<button type="button" class="es-tab ${d === day ? 'es-tab--on' : ''}" onclick="FX.ttDay='${d}';render()">${d.slice(0, 3)}</button>`).join('')}</div>
    <section class="es-card p-4 es-timeline">${list.length ? list.map(l => {
      const st = isTodayTab && typeof esLectureStatusInfo === 'function' ? esLectureStatusInfo(l.start24, l.end24) : null;
      return `<div class="es-row"><span class="es-time">${formatTime12h(l.start24)}</span><span class="es-dot"></span><div class="min-w-0 flex-1"><p class="es-row__title truncate">${h(l.name)}</p><p class="es-row__sub truncate">${formatTime12h(l.start24)} - ${formatTime12h(l.end24)} &bull; ${h(l.room)} &bull; ${h(l.faculty)}</p></div>${st ? `<span class="${st.cls} shrink-0" data-live-lecture-start="${h(l.start24 || '')}" data-live-lecture-end="${h(l.end24 || '')}">${h(st.label)}</span>` : ''}</div>`;
    }).join('') : `<p class="es-empty">No lectures on ${day}.</p>`}</section></div>`;
}
const _fxAddLecture = addTeacherLecture;
addTeacherLecture = function (e) {
  const classId = document.getElementById('lec-class-input').value;
  const day = document.getElementById('lec-day-input').value;
  const start = document.getElementById('lec-start-input').value;
  const end = document.getElementById('lec-end-input').value;
  if (end <= start) { e.preventDefault(); fxAlert('Check the timing', 'The lecture must end after it starts.'); return; }
  const clash = state.db.lectures.find(l => l.schoolId === state.session.schoolId && l.classId === classId && l.day === day && start < l.end24 && end > l.start24);
  if (clash) { e.preventDefault(); fxAlert('Lecture already scheduled', `${clash.name} already runs from ${formatTime12h(clash.start24)} to ${formatTime12h(clash.end24)} on ${day} for this class. Choose a different time.`); return; }
  _fxAddLecture(e);
};

// ----------------------------------------------------------------------------- results (teacher entry: check, create, edit, delete)
const EXAM_TYPES = ['Pre-Mid Exam', 'Mid-Term Exam', 'Final Exam', 'Unit Test', 'Pre-Board Exam'];
function renderTeacherResultsView(school, teacher) {
  const activeTeacher = fxTeacherSelf() || teacher;
  const classes = getSchoolClasses(school.id);
  const classId = activeTeacher?.assignedClassId || FX.resultClass || (classes[0] || {}).id;
  const students = getSchoolStudents(school.id).filter(student => student.classId === classId);
  const savedExams = (extras.exams || []).filter(item => item.classId === classId);
  const legacyExams = students.flatMap(student => (student.exams || []).map(item => ({ ...item, classId, legacy: true })))
    .filter((item, index, all) => all.findIndex(other => other.id === item.id) === index && !savedExams.some(saved => saved.id === item.id));
  const exams = [...savedExams, ...legacyExams];
  const exam = exams.find(item => item.id === FX.resultExam) || exams[0];
  const results = extras.results || [];
  const legacyStudents = exam?.legacy ? students.filter(student => (student.exams || []).some(item => item.id === exam.id)) : [];
  return `<div class="space-y-4 animate-in">${fxBack('Teacher Dashboard')}${fxHero('Results & Marks', 'Check marks, create exams, publish updates, or delete exams and student results', 'file-spreadsheet')}
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"><select class="fx-input" aria-label="Class" ${activeTeacher?.assignedClassId ? 'disabled' : ''} onchange="FX.resultClass=this.value;FX.resultExam=null;render()">${fxClassOptions(classes, classId)}</select>
    <div class="flex gap-2"><select class="fx-input flex-1" aria-label="Exam folder" onchange="FX.resultExam=this.value;render()">${exams.map(item => `<option value="${h(item.id)}" ${exam && item.id === exam.id ? 'selected' : ''}>${h(item.title)}</option>`).join('') || '<option value="">No exams yet</option>'}</select>${exam ? `<button type="button" onclick="fxDeleteExam('${h(exam.id)}',${exam.legacy ? 'true' : 'false'})" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold shrink-0" title="Delete Exam"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}</div></div>
    <button type="button" class="fx-btn w-full" onclick="fxOpenNewExam('${h(classId)}')"><i data-lucide="plus" class="w-4 h-4 mr-1.5"></i>Create new exam</button>
    ${exam ? exam.legacy ? `<section class="es-card p-3 space-y-1.5"><div class="flex items-center justify-between px-1 pb-1"><h2 class="text-xs font-extrabold">${h(exam.title)} · student results</h2><span class="text-[11px] text-slate-500">${legacyStudents.length} checked</span></div>${legacyStudents.map(student => { const result = student.exams.find(item => item.id === exam.id); const total = result.subjects.reduce((sum, subject) => sum + Number(subject.obtained || 0), 0); const max = result.subjects.reduce((sum, subject) => sum + Number(subject.max || 0), 0); const pct = max ? Math.round((total / max) * 100) : 0; return `<div class="es-row"><button type="button" onclick="openExamDetailModal('${h(student.adm)}','${h(exam.id)}')" class="min-w-0 flex-1 text-left"><p class="es-row__title truncate">${h(student.name)}</p><p class="es-row__sub">ADM ${h(student.adm)} · ${h(result.date || exam.date || '')}</p></button><span class="es-badge">${total}/${max} (${pct}%)</span><button type="button" onclick="openTeacherEditStudentMarksModal('${h(student.adm)}','${h(exam.id)}')" class="es-chip">Edit</button><button type="button" onclick="fxDeleteLegacyStudentExam('${h(student.adm)}','${h(exam.id)}')" class="p-1.5 rounded-lg bg-rose-50 text-rose-600" aria-label="Delete result"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button></div>`; }).join('') || '<p class="es-empty">No results recorded.</p>'}</section>` : `<form onsubmit="fxSaveMarks(event,'${h(exam.id)}')" class="space-y-3">${students.map(student => { const result = results.find(item => item.examId === exam.id && item.studentAdm === student.adm); const sumObt = result ? (result.subjects || []).reduce((s, x) => s + Number(x.obtained || 0), 0) : 0; const sumMax = exam.subjects.reduce((s, x) => s + Number(x.max || 0), 0); const pct = result && sumMax ? Math.round((sumObt / sumMax) * 100) : 0; return `<section class="es-card p-4 space-y-2.5"><div class="flex flex-wrap items-center justify-between gap-2"><div><strong class="text-[13px]">${h(student.name)}</strong><span class="text-[11px] text-slate-500 ml-1.5">ADM ${h(student.adm)}</span></div><div class="flex items-center gap-1.5">${result ? `<span class="es-badge">${sumObt}/${sumMax} (${pct}%)</span><button type="button" onclick="fxDeleteExamResult('${h(exam.id)}','${h(student.adm)}')" class="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold">Delete</button>` : '<span class="es-badge es-badge--warn">Not entered</span>'}</div></div><div class="grid grid-cols-2 gap-2">${exam.subjects.map(subject => { const mark = result && result.subjects.find(item => item.code === subject.code); return `<label class="text-[11px] font-bold text-[color:var(--es-ink-soft)]">${h(subject.name)} (max ${subject.max})<input name="mark-${h(student.adm)}-${h(subject.code)}" type="number" min="0" max="${subject.max}" value="${mark ? mark.obtained : ''}" required class="fx-input mt-1" aria-label="${h(student.name)} ${h(subject.name)} marks"></label>`; }).join('')}</div></section>`; }).join('') || '<div class="es-card"><p class="es-empty">No students in this class.</p></div>'}
    ${students.length ? '<button type="submit" class="fx-btn w-full">Save and publish marks</button>' : ''}</form>` : '<div class="es-card"><p class="es-empty">Create an exam such as Pre-Mid or Mid-Term to begin entering results.</p></div>'}</div>`;
}
function fxDeleteExam(examId, isLegacy) {
  confirmDeleteModal({
    entityType: 'Exam & Results',
    entityName: examId,
    requiredId: 'DELETE',
    onConfirm: async () => {
      try {
        if (isLegacy) {
          state.db.students.forEach(s => {
            if (s.schoolId === state.session.schoolId && Array.isArray(s.exams)) {
              s.exams = s.exams.filter(ex => ex.id !== examId);
            }
          });
          await saveDB();
        } else {
          await extraAction({ action: 'delete-exam', examId });
        }
        FX.resultExam = null;
        render();
        showToast('Exam and results deleted.', 'success');
      } catch (error) { showToast(error.message, 'error'); }
    }
  });
}
function fxDeleteExamResult(examId, studentAdm) {
  const stu = fxStudentOf(studentAdm);
  confirmDeleteModal({
    entityType: 'Student Result',
    entityName: `${stu ? stu.name : studentAdm}`,
    requiredId: 'DELETE',
    onConfirm: async () => {
      try {
        await extraAction({ action: 'delete-exam-result', examId, studentAdm });
        render();
        showToast('Student result deleted.', 'success');
      } catch (error) { showToast(error.message, 'error'); }
    }
  });
}
function fxDeleteLegacyStudentExam(studentAdm, examId) {
  const stu = fxStudentOf(studentAdm);
  if (!stu) return;
  confirmDeleteModal({
    entityType: 'Student Result',
    entityName: `${stu.name} (${examId})`,
    requiredId: 'DELETE',
    onConfirm: async () => {
      stu.exams = (stu.exams || []).filter(ex => ex.id !== examId);
      await saveDB();
      render();
      showToast('Student result deleted.', 'success');
    }
  });
}
function fxOpenNewExam(classId) {
  const subjects = getSubjectsForClass(classId);
  if (!subjects.length) { fxAlert('No subjects configured', 'Add subjects to this class before creating an exam.'); return; }
  openModal(`<form onsubmit="fxCreateExam(event,'${h(classId)}')" class="p-5 space-y-3 overflow-y-auto"><h3 class="text-base font-extrabold">Add a new exam</h3>
    <div><label class="fx-label">Exam type</label><select name="type" class="fx-input" onchange="this.form.title.value=this.value">${EXAM_TYPES.map(type => `<option>${type}</option>`).join('')}</select></div>
    <div><label class="fx-label">Title</label><input name="title" required maxlength="80" value="${EXAM_TYPES[0]}" class="fx-input"></div>
    <div><label class="fx-label">Date</label><input name="date" type="date" required value="${toLocalDateStr()}" class="fx-input"></div>
    <div class="space-y-2"><p class="fx-label">Subjects and maximum marks</p>${subjects.map((subject, index) => `<label class="flex items-center justify-between gap-3 text-xs font-bold">${h(subject.name)}<input name="max-${index}" type="number" min="1" max="1000" required value="100" class="fx-input max-w-24" aria-label="Maximum marks for ${h(subject.name)}"></label>`).join('')}</div>
    <div class="flex gap-2"><button class="fx-btn flex-1" type="submit">Create exam</button><button type="button" class="fx-btn fx-btn--ghost" onclick="closeModal()">Cancel</button></div></form>`);
}
async function fxCreateExam(event, classId) {
  event.preventDefault(); const form = event.currentTarget; const available = getSubjectsForClass(classId);
  const subjects = available.map((subject, index) => ({ code: subject.code, name: subject.name, max: Number(form.elements[`max-${index}`].value) }));
  try {
    await extraAction({ action: 'create-exam', classId, title: form.title.value, type: form.type.value, date: form.date.value, subjects });
    FX.resultClass = classId; FX.resultExam = (extras.exams || []).find(item => item.classId === classId && item.title === form.title.value.trim())?.id || null;
    closeModal(); render(); showToast('Exam created. Enter the marks below.', 'success');
  } catch (error) { showToast(error.message, 'error'); }
}
async function fxSaveMarks(event, examId) {
  event.preventDefault(); const form = event.currentTarget; const exam = (extras.exams || []).find(item => item.id === examId);
  if (!exam) return;
  const students = getSchoolStudents(state.session.schoolId).filter(student => student.classId === exam.classId);
  const results = students.map(student => ({ studentAdm: student.adm, subjects: exam.subjects.map(subject => ({ code: subject.code, obtained: Number(new FormData(form).get(`mark-${student.adm}-${subject.code}`)) })) }));
  try { await extraAction({ action: 'save-exam-results', examId, results }); render(); showToast('Marks saved and published to students.', 'success'); }
  catch (error) { showToast(error.message, 'error'); }
}
function fxShowStudentResult(index) {
  const entry = FX.studentResults && FX.studentResults[index];
  if (!entry) return;
  const exam = entry.exam;
  const subjects = Array.isArray(entry.subjects) ? entry.subjects : [];
  const total = subjects.reduce((sum, subject) => sum + Number(subject.obtained || 0), 0);
  const max = subjects.reduce((sum, subject) => sum + Number(subject.max || 0), 0);
  openModal(`<div class="p-5 flex flex-col gap-3 overflow-y-auto"><div class="flex items-start justify-between gap-3"><div><h2 class="text-base font-extrabold">${h(exam?.title || 'Exam')}</h2><p class="text-xs text-[color:var(--es-ink-soft)]">${h(exam?.date || '')}</p></div><span class="es-badge">${total} / ${max}</span></div><section class="es-card p-3">${subjects.map(subject => `<div class="es-row"><div class="min-w-0 flex-1"><p class="es-row__title">${h(subject.name)}</p></div><strong class="text-sm">${h(subject.obtained)} / ${h(subject.max)}</strong></div>`).join('')}</section><button type="button" onclick="closeModal()" class="fx-btn">Close</button></div>`);
}
renderStudentResultsView = function (student) {
  const exams = new Map((extras.exams || []).map(exam => [exam.id, exam]));
  const resultRows = (extras.results || []).filter(result => result.studentAdm === student.adm && result.published).map(result => ({ ...result, exam: exams.get(result.examId) }));
  const seen = new Set(resultRows.map(result => result.examId));
  (student.exams || []).filter(exam => exam.published !== false && !seen.has(exam.id)).forEach(exam => resultRows.push({
    examId: exam.id,
    exam: { title: exam.title, date: exam.date },
    subjects: (exam.subjects || []).map(subject => ({ name: subject.name, max: subject.max, obtained: subject.obtained })),
  }));
  FX.studentResults = resultRows;
  return `<div class="space-y-4 animate-in">${fxBack()}${fxHero('Exam Results', 'Tap a result to see subject-wise marks', 'award')}${resultRows.length ? resultRows.map((result, index) => { const exam = result.exam; const total = result.subjects.reduce((sum, subject) => sum + Number(subject.obtained || 0), 0); const max = result.subjects.reduce((sum, subject) => sum + Number(subject.max || 0), 0); return `<button type="button" class="es-card p-4 w-full text-left flex items-center justify-between gap-3" onclick="fxShowStudentResult(${index})"><span class="min-w-0"><strong class="block text-sm">${h(exam?.title || 'Exam')}</strong><span class="text-xs text-[color:var(--es-ink-soft)]">${h(exam?.date || '')} · View detailed marks</span></span><span class="es-badge">${total} / ${max}</span></button>`; }).join('') : '<div class="es-card"><p class="es-empty">Your results will appear here after your teacher publishes them.</p></div>'}</div>`;
};

// ----------------------------------------------------------------------------- principal subscription billing
function renderPrincipalSubscriptionView(school) {
  const fallback = [
    { id: 'SUB-2026-10', month: '2026-10', label: 'October 2026', plan: 'EduSphere Campus Pro', amount: 4999, status: 'paid', paidAt: '2026-10-05T10:15:00.000Z', invoiceNo: 'SUB-INV-2610', items: [{ name: 'Campus Portal & LMS License', amount: 2999 }, { name: 'Live GPS Van & Parent Sync', amount: 1200 }, { name: 'Automated Results & PDF Receipts', amount: 800 }] },
    { id: 'SUB-2026-11', month: '2026-11', label: 'November 2026', plan: 'EduSphere Campus Pro', amount: 4999, status: 'paid', paidAt: '2026-11-04T09:40:00.000Z', invoiceNo: 'SUB-INV-2611', items: [{ name: 'Campus Portal & LMS License', amount: 2999 }, { name: 'Live GPS Van & Parent Sync', amount: 1200 }, { name: 'Automated Results & PDF Receipts', amount: 800 }] },
    { id: 'SUB-2026-12', month: '2026-12', label: 'December 2026', plan: 'EduSphere Campus Pro', amount: 4999, status: 'due', invoiceNo: 'SUB-INV-2612', items: [{ name: 'Campus Portal & LMS License', amount: 2999 }, { name: 'Live GPS Van & Parent Sync', amount: 1200 }, { name: 'Automated Results & PDF Receipts', amount: 800 }] },
    { id: 'SUB-2027-01', month: '2027-01', label: 'January 2027', plan: 'EduSphere Campus Pro', amount: 4999, status: 'upcoming', invoiceNo: 'SUB-INV-2701', items: [{ name: 'Campus Portal & LMS License', amount: 2999 }, { name: 'Live GPS Van & Parent Sync', amount: 1200 }, { name: 'Automated Results & PDF Receipts', amount: 800 }] },
  ];
  const months = (Array.isArray(extras.subscription) && extras.subscription.length) ? extras.subscription : fallback;
  const openId = FX.expandedSubId || (months.find(m => m.status === 'due') || months[0]).id;
  const totalPaid = months.filter(m => m.status === 'paid').reduce((s, m) => s + Number(m.amount || 0), 0);
  const totalPending = months.filter(m => m.status !== 'paid').reduce((s, m) => s + Number(m.amount || 0), 0);

  return `<div class="space-y-4 animate-in">
    ${fxBack('Principal Dashboard')}
    ${fxHero('School Subscription', `${h(school.name)} • Monthly platform billing (Oct – Jan)`, 'credit-card')}
    <section class="grid grid-cols-2 gap-3">
      <div class="es-card p-3.5"><p class="es-row__sub">Settled (Paid)</p><p class="text-base font-extrabold text-emerald-700">${formatInr(totalPaid)}</p></div>
      <div class="es-card p-3.5"><p class="es-row__sub">Due &amp; Upcoming</p><p class="text-base font-extrabold text-rose-700">${formatInr(totalPending)}</p></div>
    </section>
    <div class="space-y-3">
      ${months.map(m => {
        const isOpen = openId === m.id;
        const badgeCls = m.status === 'paid'
          ? 'bg-emerald-100 text-emerald-800'
          : m.status === 'due'
            ? 'bg-rose-100 text-rose-700'
            : 'bg-sky-100 text-sky-800';
        const statusLabel = m.status === 'paid' ? 'Paid' : m.status === 'due' ? 'Due Now' : 'Upcoming';
        return `
          <article class="es-card overflow-hidden border ${isOpen ? 'border-teal-400 ring-2 ring-teal-200/50' : ''}">
            <button type="button" onclick="FX.expandedSubId='${isOpen ? '__none' : h(m.id)}';render()" class="w-full p-4 flex items-center justify-between gap-3 text-left">
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h3 class="text-sm font-extrabold text-slate-900">${h(m.label)}</h3>
                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${badgeCls}">${statusLabel}</span>
                </div>
                <p class="text-[11px] text-slate-500 mt-0.5">${h(m.plan || 'EduSphere Campus Plan')} &bull; Invoice ${h(m.invoiceNo || m.id)}</p>
              </div>
              <div class="flex items-center gap-2.5 shrink-0">
                <strong class="text-sm font-extrabold text-slate-900">${formatInr(m.amount)}</strong>
                <i data-lucide="chevron-${isOpen ? 'up' : 'down'}" class="w-4 h-4 text-slate-400"></i>
              </div>
            </button>
            ${isOpen ? `
              <div class="border-t border-slate-100 bg-slate-50/70 p-4 space-y-3">
                <div class="bg-white rounded-2xl border border-slate-100 divide-y divide-slate-100">
                  ${(m.items || []).map(item => `
                    <div class="flex items-center justify-between px-3.5 py-2.5 text-xs">
                      <span class="font-semibold text-slate-700">${h(item.name)}</span>
                      <strong class="text-slate-900">${formatInr(item.amount)}</strong>
                    </div>
                  `).join('')}
                  <div class="flex items-center justify-between px-3.5 py-2.5 bg-teal-50/50 text-xs font-extrabold">
                    <span>Monthly Subscription Total</span>
                    <span class="text-teal-800">${formatInr(m.amount)}</span>
                  </div>
                </div>
                <div class="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>${m.paidAt ? `Paid on ${h(new Date(m.paidAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }))}` : 'Monthly campus subscription invoice'}</span>
                  ${m.status === 'paid'
                    ? '<span class="es-badge">Invoice Settled</span>'
                    : `<button type="button" onclick="fxPaySubscription('${h(m.id)}')" class="fx-btn">${m.status === 'due' ? 'Pay Subscription' : 'Pre-Pay Month'} (${formatInr(m.amount)})</button>`
                  }
                </div>
              </div>
            ` : ''}
          </article>
        `;
      }).join('')}
    </div>
  </div>`;
}
async function fxPaySubscription(id) {
  try {
    await extraAction({ action: 'pay-subscription', id });
    render();
    showToast('School subscription payment recorded.', 'success');
  } catch (error) { showToast(error.message, 'error'); }
}

// ----------------------------------------------------------------------------- class messages
function fxMessageClassId(school) {
  const session = state.session;
  const effectiveRole = session.inspectedStudentAdm ? 'student' : (session.inspectedProfile?.role || session.role);
  if (effectiveRole === 'principal') return FX.messageClass || (getSchoolClasses(school.id)[0] || {}).id || '';
  if (effectiveRole === 'teacher') return (fxTeacherSelf() || {}).assignedClassId || '';
  const targetAdm = session.inspectedStudentAdm || (session.inspectedProfile?.role === 'student' ? session.inspectedProfile.id : session.userId);
  const student = getSchoolStudents(school.id).find(item => item.adm === targetAdm || item.id === targetAdm);
  return student ? student.classId : '';
}
function renderClassMessagesView(school) {
  const inspecting = Boolean(state.session.inspectedStudentAdm || state.session.inspectedProfile);
  const role = state.session.inspectedStudentAdm ? 'student' : (state.session.inspectedProfile?.role || state.session.role);
  if (!['student', 'teacher', 'principal'].includes(role)) return fxBack('Dashboard') + '<div class="es-card p-4"><p class="es-empty">Class messaging is not available for this account.</p></div>';
  const classes = getSchoolClasses(school.id);
  const classId = fxMessageClassId(school);
  const classInfo = classes.find(item => item.id === classId);
  const messages = (extras.messages || []).filter(message => message.classId === classId).slice(-100);
  const canSend = !inspecting && (role === 'student' || role === 'teacher' || role === 'principal');
  const classPicker = role === 'principal' ? `<label class="fx-label" for="message-class">Class</label><select id="message-class" name="classId" class="fx-input" required onchange="FX.messageClass=this.value;render()">${classes.map(item => `<option value="${h(item.id)}" ${item.id === classId ? 'selected' : ''}>${h(fxClassLabel(item))}</option>`).join('')}</select>` : '';
  return `<div class="space-y-4 animate-in">${fxBack()}${fxHero('Class messages', classInfo ? fxClassLabel(classInfo) : 'Your class conversation', 'messages-square')}
    <section class="es-card p-4 space-y-3"><div class="flex items-center justify-between gap-3"><div><h2 class="text-sm font-extrabold">Conversation</h2><p class="text-xs text-[color:var(--es-ink-soft)]">Messages are visible only to this class and its assigned teacher.</p></div><button type="button" class="es-chip" onclick="fxRefreshMessages()" aria-label="Refresh messages">Refresh</button></div>
    <div class="space-y-2">${messages.length ? messages.map(message => `<article class="rounded-2xl bg-slate-50 p-3"><div class="flex items-center justify-between gap-2"><p class="text-xs font-bold truncate">${h(message.senderName || 'School member')}</p><time class="text-[10px] text-[color:var(--es-ink-soft)]">${h(new Date(message.createdAt).toLocaleString())}</time></div><p class="mt-1 text-sm leading-relaxed whitespace-pre-wrap break-words">${h(message.text)}</p></article>`).join('') : '<p class="es-empty">No messages yet. Start the class conversation.</p>'}</div>
    ${canSend && classId ? `<form onsubmit="fxSendClassMessage(event)" class="flex flex-col gap-2 border-t border-slate-100 pt-3">${classPicker}<label class="fx-label" for="class-message-text">Write a message</label><textarea id="class-message-text" name="text" maxlength="1200" rows="3" required placeholder="Share an update with your class" class="fx-input"></textarea><div class="flex items-center justify-between gap-3"><span class="text-[11px] text-[color:var(--es-ink-soft)]">Up to 1,200 characters</span><button type="submit" class="fx-btn">Send message</button></div></form>` : ''}</section></div>`;
}
async function fxSendClassMessage(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = { action: 'send-class-message', text: form.text.value };
  if (state.session.role === 'principal' && !state.session.inspectedProfile && !state.session.inspectedStudentAdm) payload.classId = form.classId.value;
  try { await extraAction(payload); form.reset(); render(); showToast('Message sent to the class.', 'success'); } catch (error) { showToast(error.message, 'error'); }
}
async function fxRefreshMessages() {
  await loadExtras();
  render();
}

// ----------------------------------------------------------------------------- notices with photos and student notifications
function renderNoticesBoardView(school) {
  const { role, inspectedStudentAdm, inspectedProfile } = state.session;
  const effectiveRole = inspectedStudentAdm ? 'student' : (inspectedProfile?.role || role);
  const inspecting = Boolean(inspectedStudentAdm || inspectedProfile);
  const canPost = (effectiveRole === 'principal' || effectiveRole === 'teacher') && !inspecting;
  const teacherName = (fxTeacherSelf() || {}).name;
  const canDelete = n => !inspecting && (effectiveRole === 'principal' || (effectiveRole === 'teacher' && (n.author === teacherName || n.author === `${teacherName} (Faculty)`)));
  const notices = getVisibleNoticesForSession();
  const notes = effectiveRole === 'student' ? (extras.notifications || []) : [];
  return `<div class="space-y-4 animate-in"><div class="flex items-center justify-between">${fxBack()}<div class="flex items-center gap-2">${canPost ? `<button onclick="openPostNoticeModal()" class="es-chip es-chip--solid"><i data-lucide="plus" class="w-3.5 h-3.5 mr-1"></i>Post notice</button>` : ''}<button type="button" onclick="navigatePortal('dashboard')" class="es-chip p-2" aria-label="Close notices"><i data-lucide="x" class="w-4 h-4" aria-hidden="true"></i></button></div></div>
    ${fxHero('Notices Board', `${notices.length} active announcements`, 'megaphone')}
    ${notes.length ? esPanel('For you', notes.slice(0, 6).map(n => `<div class="es-row"><span class="es-row__icon"><i data-lucide="bell" class="w-5 h-5"></i></span><div class="min-w-0 flex-1"><p class="es-row__title">${h(n.title)}</p><p class="es-row__sub">${h(n.body)}</p></div></div>`).join('')) : ''}
    ${notices.length ? notices.map(n => `<article class="es-card p-4 space-y-2"><div class="flex items-center justify-between gap-2"><div class="flex gap-1.5 flex-wrap"><span class="es-badge">${h(n.category)}</span><span class="es-badge es-badge--warn">${h(getAudienceLabel(n.targetAudience))}</span></div><div class="flex items-center gap-2"><span class="text-[11px] text-[color:var(--es-ink-soft)]">${h(n.date)}</span>${canDelete(n) ? `<button onclick="deleteNoticePrompt('${h(n.id)}')" class="text-rose-600" aria-label="Delete notice"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}</div></div>
      <h2 onclick="openNoticeDetailModal('${h(n.id)}')" class="cursor-pointer text-[14px] font-extrabold">${h(n.title)}</h2>
      ${n.photoUrl ? `<button type="button" onclick="fxViewImage('${h(n.photoUrl)}')" class="block w-full rounded-2xl overflow-hidden bg-slate-100"><img src="${h(n.photoUrl)}" alt="Notice photo" class="w-full max-h-48 object-cover"></button>` : ''}
      <p class="text-[12.5px] leading-relaxed text-[color:var(--es-ink-soft)] line-clamp-3">${h(n.body)}</p><div class="flex items-center justify-between text-[11px] text-[color:var(--es-ink-soft)]"><span>By ${h(n.author)}</span><button onclick="openNoticeDetailModal('${h(n.id)}')" class="font-bold text-[color:var(--es-teal-700)]">Read full</button></div></article>`).join('') : '<div class="es-card"><p class="es-empty">No notices yet.</p></div>'}</div>`;
}
function openNoticeDetailModal(noticeId) {
  const n = state.db.notices.find(item => item.id === noticeId && item.schoolId === state.session.schoolId);
  if (!n) return;
  if (n.unread) { n.unread = false; saveDB(); render(); }
  openModal(`<div class="p-5 space-y-3 overflow-y-auto"><div class="flex items-start justify-between gap-2"><div><div class="flex gap-1.5 flex-wrap"><span class="es-badge">${h(n.category)}</span><span class="es-badge es-badge--warn">${h(getAudienceLabel(n.targetAudience))}</span></div><h3 class="text-base font-extrabold mt-2">${h(n.title)}</h3><p class="text-[11px] text-[color:var(--es-ink-soft)]">${h(n.date)} &bull; ${h(n.author)}</p></div><button onclick="closeModal()" class="p-2 rounded-xl bg-slate-100" aria-label="Close"><i data-lucide="x" class="w-4 h-4"></i></button></div>
    ${n.photoUrl ? `<button type="button" onclick="fxViewImage('${h(n.photoUrl)}')" class="block w-full"><img src="${h(n.photoUrl)}" alt="Notice photo" class="w-full rounded-2xl"></button>` : ''}<p class="text-[13px] leading-relaxed whitespace-pre-wrap">${h(n.body)}</p></div>`);
}
const _fxOpenPostNotice = openPostNoticeModal;
openPostNoticeModal = function () {
  _fxOpenPostNotice();
  const submit = document.querySelector('form[onsubmit^="submitNewNotice"] button[type="submit"]');
  if (submit) submit.insertAdjacentHTML('beforebegin', '<div><label class="block text-xs font-bold text-slate-700 mb-1" for="notice-photo-input">Photo (optional)</label><input id="notice-photo-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"></div>');
};
const _fxSubmitNotice = submitNewNotice;
submitNewNotice = async function (e) {
  e.preventDefault();
  const file = (document.getElementById('notice-photo-input') || {}).files && document.getElementById('notice-photo-input').files[0];
  let photoUrl = '';
  if (file) {
    try { photoUrl = (await fxUpload([file]))[0].url; } catch (error) { showToast(error.message, 'error'); return; }
  }
  _fxSubmitNotice(e);
  if (photoUrl) { const latest = state.db.notices[0]; if (latest) { latest.photoUrl = photoUrl; saveDB(); render(); } }
};
const _fxUnread = getUnreadNoticeCount;
getUnreadNoticeCount = function () {
  const s = state.session;
  const extra = s && (s.role === 'student') ? (extras.notifications || []).filter(n => !n.read).length : 0;
  return _fxUnread() + extra;
};
const _fxMarkRead = markAllNoticesRead;
markAllNoticesRead = function () {
  _fxMarkRead();
  if (state.session && state.session.role === 'student' && (extras.notifications || []).some(n => !n.read)) {
    extras.notifications.forEach(n => { n.read = true; });
    extraAction({ action: 'read-notifications' }).catch(() => {});
  }
};
function fxShowNotifications() {
  const s = state.session;
  if (!s || s.role !== 'student' || s.inspectedStudentAdm || state.screen !== 'portal') return;
  const fresh = (extras.notifications || []).filter(n => !n.read && !FX.notifShown[n.id]);
  if (!fresh.length || document.getElementById('modal-root').innerHTML.trim()) return;
  fresh.forEach(n => { FX.notifShown[n.id] = true; });
  openModal(`<div class="p-6 space-y-3"><div class="flex items-center justify-between gap-2"><div class="flex items-center gap-2"><span class="es-stat__icon"><i data-lucide="bell" class="w-5 h-5"></i></span><h3 class="text-base font-extrabold">New for you</h3></div><button type="button" onclick="closeModal();markAllNoticesRead()" aria-label="Dismiss new updates" class="rounded-xl p-2 text-[color:var(--es-ink-soft)] hover:bg-slate-100"><i data-lucide="x" class="w-4 h-4"></i></button></div>${fresh.map(n => `<div class="es-card p-3"><p class="text-[13px] font-extrabold">${h(n.title)}</p><p class="text-[12px] text-[color:var(--es-ink-soft)] mt-0.5">${h(n.body)}</p></div>`).join('')}<button type="button" class="fx-btn w-full" onclick="closeModal();markAllNoticesRead()">OK</button></div>`);
}

function renderTeacherQuickAccessPage() {
  return `<div class="space-y-4 animate-in"><a href="/teacher/dashboard" class="es-chip inline-flex">Teacher Dashboard</a>${fxHero('Teacher shortcuts', 'More tools for your classroom', 'grid-2x2')}<section aria-label="More teacher shortcuts" class="es-tiles">
    ${esTile({ title: 'Fee verification', icon: 'wallet', tone: 'purple', onclick: "navigatePortal('teacher-fees')" })}
    ${esTile({ title: 'Van & Transport', icon: 'bus', tone: 'purple', onclick: "navigatePortal('teacher-van')" })}
    ${esTile({ title: 'Take Attendance', icon: 'clipboard-check', tone: 'teal', onclick: "navigatePortal('teacher-attendance')" })}
    ${esTile({ title: 'Gradebook', icon: 'trophy', tone: 'blue', onclick: "navigatePortal('teacher-results')" })}
    ${esTile({ title: 'Upload Today\'s Work', icon: 'upload', tone: 'yellow', onclick: 'openPublishAssignmentModal()' })}
    ${esTile({ title: 'Manage Students', icon: 'users', tone: 'purple', onclick: "navigatePortal('teacher-students')" })}
  </section></div>`;
}

function renderStudentQuickAccessPage(student) {
  const upcomingHomework = getTeacherAssignments().filter(assignment => assignmentDaysLeft(assignment.dueDate) >= 0 && assignment.classId === student.classId).length;
  return `<div class="space-y-4 animate-in">${fxBack()}${fxHero('Quick access', 'All student shortcuts in one place', 'grid-2x2')}<section aria-label="All quick access buttons" class="es-tiles">
    ${esTile({ title: 'Results', icon: 'trophy', tone: 'teal', onclick: "navigatePortal('results')" })}
    ${esTile({ title: 'Library', icon: 'library', tone: 'purple', onclick: "navigatePortal('library')" })}
    ${esTile({ title: 'Syllabus Tracker', icon: 'book-marked', tone: 'blue', onclick: "navigatePortal('classwork')" })}
    ${esTile({ title: 'Homework', meta: `${upcomingHomework} upcoming`, icon: 'notebook-pen', tone: 'blue', onclick: "navigatePortal('assignments')" })}
    ${esTile({ title: 'School notices', icon: 'megaphone', tone: 'yellow', onclick: "navigatePortal('notices')" })}
    ${esTile({ title: 'Apply Leave', icon: 'calendar-off', tone: 'blue', onclick: "navigatePortal('leave')" })}
    ${esTile({ title: 'E-Library', icon: 'book-open', tone: 'yellow', onclick: "navigatePortal('elibrary')" })}
    ${esTile({ title: 'Van & Transport', icon: 'bus', tone: 'purple', onclick: "navigatePortal('van')" })}
    ${esTile({ title: 'Full timetable', icon: 'calendar-days', tone: 'blue', onclick: "navigatePortal('timetable')" })}
  </section></div>`;
}
const _fxRenderPortalActiveView = renderPortalActiveView;
renderPortalActiveView = function (school) {
  const { role, userId, inspectedStudentAdm, inspectedProfile, activeView } = state.session;
  const effectiveRole = inspectedStudentAdm ? 'student' : (inspectedProfile?.role || role);
  if (activeView === 'teacher-more' && effectiveRole === 'teacher') return renderTeacherQuickAccessPage();
  if (activeView === 'student-more' && effectiveRole === 'student') {
    const targetAdm = inspectedStudentAdm || (inspectedProfile?.role === 'student' ? inspectedProfile.id : userId);
    const student = state.db.students.find(item => item.schoolId === school.id && item.adm === targetAdm);
    if (student) return renderStudentQuickAccessPage(student);
  }
  return _fxRenderPortalActiveView(school);
};

// ----------------------------------------------------------------------------- render hook
const _fxRender = render;
render = function (fromHistory) {
  _fxRender(fromHistory);
  try { fxLockLeaveButtons(); fxShowNotifications(); } catch (error) { /* decorative hooks must never break rendering */ }
};
if (state.screen === 'portal' && !state.booting) loadExtras().then(() => render());
