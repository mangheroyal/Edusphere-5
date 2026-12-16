let serviceData = { issues: [], fees: [], students: [], staff: [], baseFees: {}, receiptAssets: {}, upiDetails: { vpa: '', payeeName: '' } };
let servicesRequestInFlight = null;

async function loadServices() {
  if (servicesRequestInFlight) return servicesRequestInFlight;
  if (!state.session || !['principal', 'librarian', 'accountant', 'student'].includes(state.session.role)) {
    serviceData = { issues: [], fees: [], students: [], staff: [], baseFees: {}, receiptAssets: {}, upiDetails: { vpa: '', payeeName: '' } };
    return;
  }
  servicesRequestInFlight = (async () => {
    try {
      const response = await fetch('/api/portal-services', { cache: 'no-store' });
      if (!response.ok) throw new Error('Unable to load library and fee records.');
      serviceData = await response.json();
    } catch (error) { showToast(error.message, 'error'); }
    finally { servicesRequestInFlight = null; }
  })();
  return servicesRequestInFlight;
}

async function syncStudentDashboardServices() {
  if (document.visibilityState !== 'visible' || state.session?.role !== 'student') return;
  const viewBeforeRefresh = state.session.activeView;
  const scroller = document.getElementById('portal-main-scroll');
  const scrollTop = scroller?.scrollTop || 0;
  await loadServices();
  if (state.session?.role !== 'student' || state.session?.activeView !== viewBeforeRefresh) return;
  if (['dashboard', 'library'].includes(viewBeforeRefresh)) {
    render();
    document.getElementById('portal-main-scroll')?.scrollTo({ top: scrollTop });
  }
}

window.addEventListener('portal-student-fees-updated', event => {
  const detail = event.detail || {};
  if (state.session?.role !== 'student' || String(state.session.userId) !== String(detail.studentAdm)) return;
  serviceData.fees = Array.isArray(detail.fees) ? detail.fees : [];
  serviceData.receiptAssets = detail.receiptAssets || serviceData.receiptAssets;
  serviceData.upiDetails = detail.upiDetails || serviceData.upiDetails;
});

setInterval(syncStudentDashboardServices, 60000);
document.addEventListener('visibilitychange', syncStudentDashboardServices);

async function serviceAction(body) {
  const response = await fetch('/api/portal-services', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Unable to save.');
  await loadServices();
  render();
}

function serviceStudentOptions() {
  return serviceData.students.map(s => `<option value="${escapeHtml(s.adm)}">${escapeHtml(s.name)} • ${escapeHtml(s.adm)} • ${escapeHtml(s.studentClass || s.classId || '')}</option>`).join('');
}
function serviceStudentName(adm) {
  const student = serviceData.students.find(s => s.adm === adm);
  return student ? `${student.name} (${student.adm})` : adm;
}
const serviceInput = 'w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs';
const serviceButton = 'px-3.5 py-2 rounded-xl bg-indigo-950 text-white text-xs font-bold';
const formatServiceAmount = value => `INR ${Number(value || 0).toLocaleString('en-IN')}`;

function renderServiceStaff() {
  return `<div class="space-y-4 animate-in"><button onclick="navigatePortal('dashboard')" class="px-3 py-2 rounded-xl bg-white border text-xs font-bold">Dashboard</button>
    <div class="bg-lavenderCard rounded-3xl p-4"><h1 class="text-lg font-extrabold text-slate-900">Library & Accounts Staff</h1><p class="text-xs text-slate-600 mt-1">Create staff accounts for your school.</p></div>
    <form onsubmit="createServiceStaff(event)" class="bg-white rounded-2xl p-4 border space-y-3">
      <label class="block text-xs font-bold">Full name<input name="name" required maxlength="160" class="${serviceInput} mt-1"></label>
      <label class="block text-xs font-bold">Staff ID<input name="loginId" required maxlength="120" class="${serviceInput} mt-1"></label>
      <label class="block text-xs font-bold">Role<select name="role" class="${serviceInput} mt-1"><option value="librarian">Librarian</option><option value="accountant">Accountant</option></select></label>
      <label class="block text-xs font-bold">Initial password<input name="password" type="password" minlength="4" maxlength="256" required class="${serviceInput} mt-1"></label>
      <p class="text-xs text-slate-500">Staff must change their password on first sign-in.</p><button class="${serviceButton}" type="submit">Add staff</button>
    </form><div class="space-y-2">${serviceData.staff.length ? serviceData.staff.map(s => `<div class="bg-white rounded-2xl p-4 border flex justify-between items-center gap-2"><div class="min-w-0"><button type="button" onclick="inspectPortalProfile('${escapeHtml(s.role)}','${escapeHtml(s.id)}','${escapeHtml(s.name)}')" class="text-sm font-bold text-indigo-950 hover:text-teal-700 hover:underline text-left block truncate">${escapeHtml(s.name)}</button><p class="text-xs text-slate-500 capitalize">${escapeHtml(s.role)} • ${escapeHtml(s.id)} • Click name to open live portal</p></div><div class="flex items-center gap-2 shrink-0"><button type="button" onclick="inspectPortalProfile('${escapeHtml(s.role)}','${escapeHtml(s.id)}','${escapeHtml(s.name)}')" class="px-3 py-1.5 rounded-xl bg-teal-50 text-teal-800 text-xs font-bold">Open live</button><button type="button" data-id="${escapeHtml(s.id)}" onclick="removeServiceStaff(this)" class="text-xs font-bold text-rose-700">Deactivate</button></div></div>`).join('') : '<p class="text-xs text-slate-500">No library or accounts staff yet.</p>'}</div></div>`;
}
async function createServiceStaff(event) {
  event.preventDefault(); const form = new FormData(event.currentTarget);
  try {
    const response = await fetch('/api/portal-accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: form.get('name'), loginId: form.get('loginId'), role: form.get('role'), password: form.get('password') }) });
    const result = await response.json(); if (!response.ok) throw new Error(result.error);
    await loadServices(); render(); showToast('Staff account created.', 'success');
  } catch (error) { showToast(error.message || 'Unable to create account.', 'error'); }
}
function removeServiceStaff(button) {
  const staff = serviceData.staff.find(s => s.id === button.dataset.id); if (!staff) return;
  confirmDeleteModal({ entityType: 'Staff', entityName: staff.name, requiredId: staff.id, onConfirm: async () => {
    try { const response = await fetch(`/api/portal-accounts?loginId=${encodeURIComponent(staff.id)}`, { method: 'DELETE' }); const result = await response.json(); if (!response.ok) throw new Error(result.error); await loadServices(); render(); showToast('Staff account deactivated.', 'success'); } catch (error) { showToast(error.message, 'error'); }
  }});
}
function renderServiceSettings() {
  if (state.session?.inspectedProfile) {
    return `<div class="bg-white rounded-3xl p-5 border space-y-2"><h1 class="text-base font-extrabold">Password Settings</h1><p class="text-xs text-amber-800 bg-amber-50 rounded-xl p-3">Read-only preview mode: password updates are disabled while inspecting another staff member&apos;s live portal.</p></div>`;
  }
  return `<div class="bg-white rounded-3xl p-5 border space-y-3"><h1 class="text-base font-extrabold">Password Settings</h1><form onsubmit="updateOwnPassword(event)" class="space-y-3"><label class="block text-xs font-bold">Current password<input name="currentPassword" type="password" autocomplete="current-password" required class="${serviceInput} mt-1"></label><label class="block text-xs font-bold">New password<input name="newPassword" type="password" minlength="4" autocomplete="new-password" required class="${serviceInput} mt-1"></label><label class="block text-xs font-bold">Confirm new password<input name="confirmPassword" type="password" minlength="4" autocomplete="new-password" required class="${serviceInput} mt-1"></label><button class="${serviceButton}">Update password</button></form></div>`;
}
function renderServiceDashboard(role) {
  if (role === 'librarian') return renderLibrarianServices();
  return renderAccountantServices();
}
function renderLibrarianServices() {
  const active = serviceData.issues.filter(i => !i.returned);
  return `<div class="space-y-4 animate-in"><div class="bg-sageCard rounded-3xl p-4"><h1 class="text-lg font-extrabold">Librarian Desk</h1><p class="text-xs text-slate-600 mt-1">${active.length} books currently issued</p></div>
    <form onsubmit="issueServiceBook(event)" class="bg-white rounded-2xl border p-4 space-y-3"><h2 class="text-sm font-extrabold">Issue a book</h2>
      <label class="block text-xs font-bold">Student<select name="studentAdm" required class="${serviceInput} mt-1"><option value="">Select student</option>${serviceStudentOptions()}</select></label>
      <label class="block text-xs font-bold">Book title<input name="title" maxlength="150" required class="${serviceInput} mt-1"></label>
      <div class="grid grid-cols-2 gap-2"><label class="block text-xs font-bold">Issue date<input name="issueDate" type="date" value="${toLocalDateStr()}" required class="${serviceInput} mt-1"></label><label class="block text-xs font-bold">Renewal date<input name="renewalDate" type="date" value="${toLocalDateStr()}" required class="${serviceInput} mt-1"></label></div><button class="${serviceButton}">Issue book</button></form>
    <h2 class="text-xs font-extrabold uppercase text-slate-500">Book records</h2>${serviceData.issues.length ? serviceData.issues.map(i => `<div class="bg-white rounded-2xl border p-4 space-y-2"><div class="text-sm font-bold">${escapeHtml(i.title)}</div><p class="text-xs text-slate-600">${escapeHtml(serviceStudentName(i.studentAdm))} • ${i.returned ? 'Returned' : 'Issued'}</p><p class="text-xs text-slate-500">Issued ${escapeHtml(i.issueDate)} • Renewal ${escapeHtml(i.renewalDate)}</p><div class="flex gap-2"><button type="button" data-id="${escapeHtml(i.id)}" onclick="openServiceFine(this)" class="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">Add fine</button>${!i.returned ? `<button type="button" data-id="${escapeHtml(i.id)}" onclick="returnServiceBook(this)" class="px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold">Mark returned</button>` : ''}</div></div>`).join('') : '<p class="bg-white p-4 rounded-2xl text-xs text-slate-500">No books issued yet.</p>'}</div>`;
}
async function issueServiceBook(event) {
  event.preventDefault(); const f = new FormData(event.currentTarget);
  try { await serviceAction({ action: 'issue', studentAdm: f.get('studentAdm'), title: f.get('title'), issueDate: f.get('issueDate'), renewalDate: f.get('renewalDate') }); showToast('Book issued.', 'success'); } catch (error) { showToast(error.message, 'error'); }
}
async function returnServiceBook(button) { try { await serviceAction({ action: 'return', id: button.dataset.id }); showToast('Book marked returned.', 'success'); } catch (error) { showToast(error.message, 'error'); } }
function openServiceFine(button) {
  const issue = serviceData.issues.find(i => i.id === button.dataset.id); if (!issue) return;
  openModal(`<form onsubmit="saveServiceFine(event)" data-id="${escapeHtml(issue.id)}" class="p-5 space-y-3"><h2 class="text-base font-extrabold">Add library fine</h2><p class="text-xs">${escapeHtml(issue.title)} • ${escapeHtml(serviceStudentName(issue.studentAdm))}</p><label class="block text-xs font-bold">Amount (INR)<input name="amount" type="number" min="1" max="10000000" required class="${serviceInput} mt-1"></label><label class="block text-xs font-bold">Fee month<input name="month" type="month" required value="${toLocalDateStr().slice(0, 7)}" class="${serviceInput} mt-1"></label><label class="block text-xs font-bold">Reason<input name="reason" required maxlength="150" class="${serviceInput} mt-1"></label><div class="flex gap-2"><button class="${serviceButton}">Add fine</button><button type="button" onclick="closeModal()" class="px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold">Cancel</button></div></form>`);
}
async function saveServiceFine(event) { event.preventDefault(); const form = event.currentTarget, f = new FormData(form); try { await serviceAction({ action: 'fine', id: form.dataset.id, amount: Number(f.get('amount')), month: f.get('month'), reason: f.get('reason') }); closeModal(); showToast('Fine added to student fees.', 'success'); } catch (error) { showToast(error.message, 'error'); } }
function renderAccountantServices() {
  const pending = serviceData.fees.reduce((sum, fee) => {
    const amount = Number(fee.amount) || 0;
    const recordedPaid = Number(fee.paidAmount);
    const paid = Math.min(amount, Math.max(0, Number.isFinite(recordedPaid) ? recordedPaid : fee.paid ? amount : 0));
    return sum + Math.max(0, amount - paid);
  }, 0);
  return `<div class="space-y-4 animate-in"><div class="bg-blushCard rounded-3xl p-4"><h1 class="text-lg font-extrabold">Accountant Fee Ledger</h1><p class="text-xs text-slate-600 mt-1">Recorded unpaid fees: INR ${pending.toLocaleString('en-IN')}</p></div>
    <form onsubmit="addServiceFee(event)" class="bg-white rounded-2xl border p-4 space-y-3"><h2 class="text-sm font-extrabold">Add fee item</h2><label class="block text-xs font-bold">Student<select name="studentAdm" required class="${serviceInput} mt-1"><option value="">Select student</option>${serviceStudentOptions()}</select></label><label class="block text-xs font-bold">Fee description<input name="label" required maxlength="150" class="${serviceInput} mt-1"></label><div class="grid grid-cols-2 gap-2"><label class="block text-xs font-bold">Month<input name="month" type="month" required value="${toLocalDateStr().slice(0, 7)}" class="${serviceInput} mt-1"></label><label class="block text-xs font-bold">Amount (INR)<input name="amount" type="number" min="1" max="10000000" required class="${serviceInput} mt-1"></label></div><button class="${serviceButton}">Add fee</button></form>
    <div class="flex items-center justify-between"><h2 class="text-xs font-extrabold uppercase text-slate-500">Fee items</h2><button onclick="exportServiceFees()" class="text-xs font-bold text-indigo-700">Download CSV</button></div>
    ${serviceData.fees.length ? serviceData.fees.map(f => {
      const amount = Number(f.amount) || 0;
      const recordedPaid = Number(f.paidAmount);
      const paidAmount = Math.min(amount, Math.max(0, Number.isFinite(recordedPaid) ? recordedPaid : f.paid ? amount : 0));
      const balance = Math.max(0, amount - paidAmount);
      return `<div class="bg-white rounded-2xl border p-4 space-y-2"><h3 class="text-sm font-bold">${escapeHtml(f.label)}</h3><p class="text-xs text-slate-600">${escapeHtml(serviceStudentName(f.studentAdm))} • ${escapeHtml(f.month)}</p><div class="flex flex-wrap items-center justify-between gap-2"><span class="text-xs font-extrabold">${formatServiceAmount(amount)} total • ${formatServiceAmount(paidAmount)} paid • ${formatServiceAmount(balance)} due</span><div class="flex gap-2">${balance > 0 ? `<button type="button" data-id="${escapeHtml(f.id)}" data-balance="${balance}" onclick="openServiceFeePayment(this)" class="px-3 py-2 rounded-xl bg-sageCard text-sageIcon text-xs font-bold">Record payment</button>` : '<span class="text-xs font-bold text-emerald-700">Paid in full</span>'}${f.issueId || paidAmount > 0 ? '' : `<button type="button" data-id="${escapeHtml(f.id)}" onclick="deleteServiceFee(this)" class="text-xs text-rose-700 font-bold">Remove</button>`}</div></div></div>`;
    }).join('') : '<p class="bg-white p-4 rounded-2xl text-xs text-slate-500">No fee items recorded yet.</p>'}</div>`;
}
async function addServiceFee(event) { event.preventDefault(); const f = new FormData(event.currentTarget); try { await serviceAction({ action: 'add-fee', studentAdm: f.get('studentAdm'), label: f.get('label'), month: f.get('month'), amount: Number(f.get('amount')) }); showToast('Fee added.', 'success'); } catch (error) { showToast(error.message, 'error'); } }
function openServiceFeePayment(button) {
  const fee = serviceData.fees.find(item => item.id === button.dataset.id);
  const balance = Number(button.dataset.balance);
  if (!fee || !Number.isSafeInteger(balance) || balance < 1) return;
  openModal(`<form onsubmit="recordServiceFeePayment(event)" data-id="${escapeHtml(fee.id)}" data-payment-id="${crypto.randomUUID()}" class="p-5 space-y-3"><h2 class="text-base font-extrabold">Record fee payment</h2><p class="text-xs text-slate-600">${escapeHtml(fee.label)} • ${escapeHtml(serviceStudentName(fee.studentAdm))}</p><p class="text-xs font-bold">Remaining balance: ${formatServiceAmount(balance)}</p><label class="block text-xs font-bold">Amount received (INR)<input name="amount" type="number" min="1" max="${balance}" step="1" value="${balance}" required class="${serviceInput} mt-1"></label><div class="flex gap-2"><button class="${serviceButton}">Save payment</button><button type="button" onclick="closeModal()" class="px-3 py-2 rounded-xl bg-slate-100 text-xs font-bold">Cancel</button></div></form>`);
}
async function recordServiceFeePayment(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  try {
    await serviceAction({ action: 'record-payment', id: form.dataset.id, paymentId: form.dataset.paymentId, amount: Number(values.get('amount')) });
    closeModal();
    showToast('Payment recorded and fee balance updated.', 'success');
  } catch (error) { showToast(error.message, 'error'); }
}
async function deleteServiceFee(button) { try { await serviceAction({ action: 'delete-fee', id: button.dataset.id }); showToast('Fee removed.', 'success'); } catch (error) { showToast(error.message, 'error'); } }
function exportServiceFees() {
  const cell = value => { let str = String(value ?? ''); if (/^[\s]*[=+@\-\t\r]/.test(str)) str = "'" + str; return '"' + str.replace(/"/g, '""') + '"'; };
  const rows = [['Admission', 'Student', 'Month', 'Description', 'Amount', 'Paid', 'Due', 'Status'], ...serviceData.fees.map(f => {
    const amount = Number(f.amount) || 0;
    const recordedPaid = Number(f.paidAmount);
    const paid = Math.min(amount, Math.max(0, Number.isFinite(recordedPaid) ? recordedPaid : f.paid ? amount : 0));
    const due = Math.max(0, amount - paid);
    return [f.studentAdm, serviceStudentName(f.studentAdm), f.month, f.label, amount, paid, due, due === 0 ? 'Paid' : paid ? 'Partially paid' : 'Unpaid'];
  })];
  const url = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = 'fee-ledger.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function renderStudentLibraryView(student) {
  const issues = serviceData.issues.filter(i => i.studentAdm === student.adm);
  const fines = serviceData.fees.filter(f => f.studentAdm === student.adm && f.issueId);
  return `<div class="space-y-4"><button onclick="navigatePortal('dashboard')" class="px-3 py-2 rounded-xl bg-white border text-xs font-bold">Dashboard</button><div class="bg-sageCard rounded-3xl p-4"><h1 class="text-lg font-extrabold">Library</h1><p class="text-xs text-slate-600">Your books and fines</p></div><h2 class="text-xs font-extrabold uppercase text-slate-500">Books</h2>${issues.length ? issues.map(i => `<div class="bg-white rounded-2xl border p-4"><h3 class="text-sm font-bold">${escapeHtml(i.title)}</h3><p class="text-xs text-slate-500 mt-1">${i.returned ? 'Returned' : 'Issued'} • ${escapeHtml(i.issueDate)} • Renewal ${escapeHtml(i.renewalDate)}</p></div>`).join('') : '<p class="text-xs text-slate-500">No books issued.</p>'}<h2 class="text-xs font-extrabold uppercase text-slate-500">Library fines</h2>${fines.length ? fines.map(f => `<div class="bg-white rounded-2xl border p-4 text-xs"><strong>${escapeHtml(f.label)}</strong><p class="mt-1">${escapeHtml(f.month)} • INR ${Number(f.amount).toLocaleString('en-IN')} • ${f.paid ? 'Paid' : 'Unpaid'}</p></div>`).join('') : '<p class="text-xs text-slate-500">No library fines.</p>'}</div>`;
}
function renderStudentServiceFees(student) {
  const fees = serviceData.fees.filter(f => f.studentAdm === student.adm);
  if (!fees.length) return '';
  return `<div class="space-y-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Additional fee items</h2>${fees.map(f => `<div class="bg-white rounded-2xl border p-4 flex justify-between gap-2 text-xs"><div><strong>${escapeHtml(f.label)}</strong><p class="text-slate-500 mt-1">${escapeHtml(f.month)} • ${f.paid ? 'Paid' : 'Unpaid'}</p></div><strong>INR ${Number(f.amount).toLocaleString('en-IN')}</strong></div>`).join('')}</div>`;
}
