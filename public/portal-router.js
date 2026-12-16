/**
 * EduSphere routing + navigation.
 * Every role has its own URL namespace: /student/attendance, /teacher/homework,
 * /principal/classes, /accountant/ledger, /librarian/books, /admin/schools ...
 * The URL is the source of truth after a refresh, together with the session cookie.
 */
const ROLE_ROUTES = {
  student: {
    dashboard: 'dashboard', assignments: 'homework', tests: 'tests', attendance: 'attendance', 'subject-calendar': 'attendance/calendar',
    timetable: 'timetable', results: 'results', fees: 'fees', library: 'library', notices: 'notices', messages: 'messages', profile: 'profile'
  },
  teacher: {
    dashboard: 'dashboard', 'teacher-assignments': 'homework', 'teacher-tests': 'tests', 'teacher-lectures': 'lectures', 'teacher-attendance': 'attendance',
    'teacher-students': 'students', 'teacher-results': 'results', 'teacher-more': 'shortcuts', notices: 'notices', messages: 'messages', settings: 'settings'
  },
  principal: {
    dashboard: 'dashboard', 'principal-classes': 'classes', 'class-students': 'classes/students', 'principal-teachers': 'teachers',
    'principal-staff': 'staff', 'principal-fees': 'fees', 'receipt-verification': 'receipts', 'principal-subscription': 'subscription',
    notices: 'notices', messages: 'messages', settings: 'settings'
  },
  accountant: { dashboard: 'dashboard', ledger: 'ledger', 'receipt-tools': 'receipts', notices: 'notices', settings: 'settings' },
  librarian: { dashboard: 'dashboard', books: 'books', notices: 'notices', settings: 'settings' }
};

const PORTAL_NAV = {
  student: {
    tabs: [
      ['dashboard', 'Dashboard', 'house', ['dashboard']],
      ['assignments', 'Academics', 'graduation-cap', ['assignments', 'tests', 'attendance', 'subject-calendar', 'timetable', 'results']],
      ['fees', 'Fees', 'wallet', ['fees']],
      ['library', 'Library', 'library', ['library']],
      ['profile', 'Profile', 'user-round', ['profile']]
    ],
    drawer: [
      ['dashboard', 'Dashboard', 'layout-grid'], ['assignments', 'Homework & Assignments', 'notebook-pen'],
      ['tests', 'Online Tests', 'file-check-2'], ['attendance', 'Attendance', 'calendar-check-2'], ['timetable', 'Class Timetable', 'calendar-days'],
      ['results', 'Exam Results', 'award'], ['fees', 'Fee Payments', 'wallet'], ['library', 'Library', 'library'],
      ['notices', 'Notices & Circulars', 'megaphone'], ['messages', 'Class Messages', 'messages-square'], ['profile', 'Student Profile', 'id-card']
    ],
    subTabs: [['assignments', 'Homework', ['assignments']], ['attendance', 'Attendance', ['attendance', 'subject-calendar']], ['timetable', 'Timetable', ['timetable']], ['results', 'Results', ['results']]]
  },
  teacher: {
    tabs: [
      ['dashboard', 'Dashboard', 'house', ['dashboard']],
      ['teacher-assignments', 'Academics', 'graduation-cap', ['teacher-assignments', 'teacher-tests', 'teacher-lectures', 'teacher-attendance', 'teacher-results']],
      ['teacher-students', 'Students', 'users', ['teacher-students']],
      ['notices', 'Notices', 'megaphone', ['notices']],
      ['settings', 'Profile', 'user-round', ['settings']]
    ],
    drawer: [
      ['dashboard', 'Dashboard', 'layout-grid'], ['teacher-assignments', 'Homework & Assignments', 'notebook-pen'],
      ['teacher-tests', 'Online Tests', 'file-check-2'], ['teacher-lectures', 'Lectures & Schedule', 'clock'], ['teacher-attendance', 'Attendance Register', 'calendar-check-2'],
      ['teacher-students', 'Students Directory', 'users'], ['teacher-results', 'Results & Marks', 'file-spreadsheet'],
      ['notices', 'Notices & Circulars', 'megaphone'], ['messages', 'Class Messages', 'messages-square'], ['settings', 'Password Settings', 'settings']
    ],
    subTabs: [['teacher-assignments', 'Homework', ['teacher-assignments']], ['teacher-lectures', 'Lectures', ['teacher-lectures']], ['teacher-attendance', 'Attendance', ['teacher-attendance']], ['teacher-results', 'Results', ['teacher-results']]]
  },
  principal: {
    tabs: [
      ['dashboard', 'Dashboard', 'house', ['dashboard']],
      ['principal-classes', 'Academics', 'building-2', ['principal-classes', 'class-students', 'principal-teachers', 'principal-staff']],
      ['principal-fees', 'Fees', 'wallet', ['principal-fees', 'receipt-verification', 'principal-subscription']],
      ['notices', 'Notices', 'megaphone', ['notices']],
      ['settings', 'Profile', 'user-round', ['settings']]
    ],
    drawer: [
      ['dashboard', 'Dashboard', 'layout-grid'], ['principal-classes', 'Classes & Students', 'building-2'],
      ['principal-teachers', 'Teachers Roster', 'graduation-cap'], ['principal-staff', 'Library & Accounts Staff', 'users'],
      ['principal-fees', 'Class Fees & Installments', 'wallet'], ['receipt-verification', 'Verify Fee Receipt', 'badge-check'],
      ['principal-subscription', 'Subscription', 'credit-card'], ['notices', 'Notices & Circulars', 'megaphone'],
      ['messages', 'Class Messages', 'messages-square'], ['settings', 'Principal Settings', 'settings']
    ],
    subTabs: [['principal-classes', 'Classes', ['principal-classes', 'class-students']], ['principal-teachers', 'Teachers', ['principal-teachers']], ['principal-staff', 'Staff', ['principal-staff']]]
  },
  accountant: {
    tabs: [
      ['dashboard', 'Dashboard', 'house', ['dashboard']],
      ['ledger', 'Fees', 'wallet', ['ledger', 'receipt-tools', 'accountant-van']],
      ['notices', 'Notices', 'megaphone', ['notices']],
      ['settings', 'Profile', 'user-round', ['settings']]
    ],
    drawer: [['dashboard', 'Dashboard', 'layout-grid'], ['ledger', 'Fee Ledger', 'wallet'], ['receipt-tools', 'Receipt setup & verification', 'badge-check'], ['notices', 'Notices & Circulars', 'megaphone'], ['settings', 'Password Settings', 'settings']],
    subTabs: []
  },
  librarian: {
    tabs: [
      ['dashboard', 'Dashboard', 'house', ['dashboard']],
      ['books', 'Library', 'library', ['books']],
      ['notices', 'Notices', 'megaphone', ['notices']],
      ['settings', 'Profile', 'user-round', ['settings']]
    ],
    drawer: [['dashboard', 'Dashboard', 'layout-grid'], ['books', 'Book Records', 'library'], ['notices', 'Notices & Circulars', 'megaphone'], ['settings', 'Password Settings', 'settings']],
    subTabs: []
  }
};

function portalNavKey() {
  const s = state.session;
  if (!s) return null;
  if (s.inspectedStudentAdm) return 'student';
  if (s.inspectedProfile && s.inspectedProfile.role) return s.inspectedProfile.role;
  return s.role;
}

function pathForState() {
  if (state.booting) return null;
  if (state.screen === 'school_login') return '/login';
  if (state.screen === 'admin_login') return '/admin/login';
  if (state.screen === 'admin_portal') return '/admin/' + (state.adminTab || 'schools');
  if (state.screen === 'portal' && state.session) {
    const s = state.session;
    const targetRole = portalNavKey() || s.role;
    const map = ROLE_ROUTES[targetRole];
    if (!map) return '/';
    const seg = map[s.activeView] || map.dashboard;
    if (s.inspectedStudentAdm) return `/${s.role}/view-student/${seg}`;
    if (s.inspectedProfile && s.inspectedProfile.role) return `/${s.role}/live-${s.inspectedProfile.role}/${seg}`;
    return `/${s.role}/${seg}`;
  }
  return '/';
}

function syncUrl(replace) {
  const next = pathForState();
  if (!next || next === location.pathname) return;
  try { history[replace ? 'replaceState' : 'pushState'](null, '', next); } catch (e) { /* sandboxed frame */ }
}

function applyPathToState() {
  const parts = location.pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (state.screen === 'admin_portal') {
    if (parts[0] === 'admin' && parts[1] && parts[1] !== 'login') state.adminTab = parts[1];
    return;
  }
  if (state.screen !== 'portal' || !state.session) return;
  const s = state.session;
  if (parts[0] !== s.role) { s.activeView = 'dashboard'; return; }
  let rest = parts.slice(1);
  let targetRole = s.role;
  if (rest[0] === 'view-student') {
    rest = rest.slice(1);
    if (s.inspectedStudentAdm) targetRole = 'student';
  } else if (rest[0] && rest[0].startsWith('live-') && s.inspectedProfile) {
    targetRole = s.inspectedProfile.role || s.role;
    rest = rest.slice(1);
  }
  const seg = rest.join('/') || 'dashboard';
  const map = ROLE_ROUTES[targetRole] || {};
  const view = Object.keys(map).find(key => map[key] === seg) || 'dashboard';
  s.activeView = view;
  if (view === 'subject-calendar' && !s.selectedSubjectCode) s.activeView = 'attendance';
  if (view === 'class-students' && !s.selectedClassId) s.activeView = 'principal-classes';
}

window.addEventListener('popstate', () => {
  if (state.booting) return;
  if (state.screen === 'portal' || state.screen === 'admin_portal') applyPathToState();
  render(true);
});

function renderSplash() {
  return `<div class="es-splash"><div class="es-logo"><span class="es-logo__mark">e</span><span class="es-logo__name">EduSphere</span></div><div class="es-spinner" role="status" aria-label="Loading"></div></div>`;
}

function renderPortalBottomNav(isStudentMode, role, activeView) {
  const key = isStudentMode ? 'student' : (portalNavKey() || role);
  const tabs = (PORTAL_NAV[key] || PORTAL_NAV.student).tabs;
  return `<nav class="sticky bottom-0 z-20 shrink-0 es-nav lg:hidden" aria-label="Primary">${tabs.map(([view, label, icon, views]) => `
    <button onclick="navigatePortal('${view}')" class="es-nav__item ${views.includes(activeView) ? 'es-nav__item--on' : ''}" ${views.includes(activeView) ? 'aria-current="page"' : ''}>
      <i data-lucide="${icon}"></i><span>${label}</span></button>`).join('')}</nav>`;
}

function renderDrawerNav(isStudentMode, role, activeView, unreadCount) {
  const key = isStudentMode ? 'student' : (portalNavKey() || role);
  const links = (PORTAL_NAV[key] || PORTAL_NAV.student).drawer;
  const related = { attendance: ['subject-calendar'], 'principal-classes': ['class-students'] };
  return links.map(([view, label, icon]) => {
    const on = activeView === view || (related[view] || []).includes(activeView);
    return `<button onclick="navigatePortal('${view}')" class="es-drawer-link ${on ? 'es-drawer-link--on' : ''}">
      <span class="es-drawer-link__l"><i data-lucide="${icon}" class="w-4 h-4"></i>${label}</span>
      ${view === 'notices' && unreadCount > 0 ? `<span class="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">${unreadCount}</span>` : ''}
    </button>`;
  }).join('');
}

function renderSubTabs(isStudentMode, role, activeView) {
  const key = isStudentMode ? 'student' : (portalNavKey() || role);
  const group = (PORTAL_NAV[key] || {}).subTabs || [];
  if (!group.some(([, , views]) => views.includes(activeView))) return '';
  return `<div class="es-tabs animate-in" role="tablist">${group.map(([view, label, views]) =>
    `<button role="tab" onclick="navigatePortal('${view}')" class="es-tab ${views.includes(activeView) ? 'es-tab--on' : ''}" aria-selected="${views.includes(activeView)}">${label}</button>`).join('')}</div>`;
}
