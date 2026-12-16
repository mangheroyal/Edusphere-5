import { buildUpiPaymentUrl, mapPortalFeesToMonths } from './fees-ledger.mjs'

export function mountFeesDashboard(root, admissionNumber = '') {
  const getById = (id) => root.querySelector('#' + id);

    function monthKeyFromOffset(offset) {
      const now = new Date();
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }

    function formatMonthLabel(key) {
      const [y, m] = key.split('-').map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }

    const state = {
      student: { name: 'Student', className: '', adm: admissionNumber, schoolName: 'School' },
      months: [],
      expandedMonthKey: monthKeyFromOffset(0),
      syncing: false,
      upiDetails: { vpa: '', payeeName: '' },
      receiptAssets: {},
    };

    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const formatINR = (num) => '₹' + Number(num || 0).toLocaleString('en-IN');
    const monthTotal = (m) => m.items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const monthPaidTotal = (m) => m.items.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0);
    const monthBalance = (m) => Math.max(0, monthTotal(m) - monthPaidTotal(m));

    function updateRealTimeClock() {
      const now = new Date();
      const clockEl = getById('live-fees-clock');
      const dateEl = getById('live-fees-date');
      if (clockEl) {
        clockEl.textContent = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      }
      if (dateEl) {
        dateEl.textContent = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      }
    }

    async function syncFromPortalApi() {
      if (state.syncing) return;
      state.syncing = true;
      const status = getById('accountant-sync-status');
      try {
        const targetAdm = admissionNumber || new URLSearchParams(window.location.search).get('adm') || '';
        if (!targetAdm) throw new Error('Student admission number is unavailable.');
        const [dataRes, svcRes] = await Promise.all([
          fetch('/api/portal-data', { cache: 'no-store' }),
          fetch('/api/portal-services', { cache: 'no-store' })
        ]);
        if (!svcRes.ok) throw new Error('Accountant ledger is unavailable.');
        const svc = await svcRes.json();
        const ledgerFees = Array.isArray(svc.fees) ? svc.fees : [];
        const studentFees = ledgerFees.filter((fee) => String(fee.studentAdm) === String(targetAdm));
        const currKey = monthKeyFromOffset(0);
        state.months = mapPortalFeesToMonths(studentFees, currKey, formatMonthLabel).map((month) => ({
          ...month,
          items: month.items.map((item) => ({
            ...item,
            icon: iconForCategory(item.name),
          })),
        }));
        state.upiDetails = svc.upiDetails || { vpa: '', payeeName: '' };
        state.receiptAssets = svc.receiptAssets || {};
        window.dispatchEvent(new CustomEvent('portal-student-fees-updated', {
          detail: { studentAdm: targetAdm, fees: studentFees, receiptAssets: state.receiptAssets, upiDetails: state.upiDetails },
        }));
        if (!state.months.some((month) => month.key === state.expandedMonthKey)) {
          state.expandedMonthKey = state.months.find((month) => month.key === currKey)?.key || state.months[0]?.key || null;
        }
        if (dataRes.ok) {
          const payload = await dataRes.json();
          const student = (payload?.data?.students || []).find((item) => String(item.adm) === String(targetAdm));
          const school = payload?.data?.schools?.[0];
          if (student) {
            state.student.name = student.name || state.student.name;
            state.student.className = student.studentClass || state.student.className;
          }
          if (school?.name) state.student.schoolName = school.name;
          const studentLabel = getById('student-label');
          if (studentLabel) studentLabel.textContent = `${state.student.name} (${state.student.className} • ADM ${targetAdm})`;
          const schoolLabel = getById('school-sub-label');
          if (schoolLabel) schoolLabel.textContent = `${state.student.schoolName} • Monthly Fees`;
        }
        state.student.adm = targetAdm;
        if (status) status.textContent = 'Synced from the accountant ledger';
      } catch (_) {
        if (status) status.textContent = 'Unable to sync accountant ledger. Use Refresh to try again.';
      } finally {
        state.syncing = false;
        renderFees();
      }
    }

    function iconForCategory(category) {
      const value = String(category || '').toLowerCase();
      if (value.includes('admission')) return 'fa-id-card';
      if (value.includes('smart')) return 'fa-display';
      if (value.includes('van') || value.includes('transport')) return 'fa-bus';
      if (value.includes('lab') || value.includes('library')) return 'fa-flask';
      if (value.includes('exam') || value.includes('activity')) return 'fa-award';
      return 'fa-book-open';
    }

    function showToast(message, type = 'info') {
      const container = getById('toast-container');
      const toast = document.createElement('div');
      const palette = type === 'success' ? 'bg-emerald-600 text-white' : 'bg-fee-700 text-white';
      toast.className = `${palette} pointer-events-auto px-4 py-3 rounded-2xl shadow-xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 transition-all duration-300`;
      toast.innerHTML = `
        <span class="flex items-center gap-2">
          <i class="fa-solid ${type === 'success' ? 'fa-circle-check' : 'fa-circle-info'}"></i>
          <span>${message}</span>
        </span>
        <button type="button" data-fee-action="remove-toast" class="text-white/75 hover:text-white text-xs">✕</button>
      `;
      container.appendChild(toast);
      setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
      }, 3200);
    }

    function toggleMonthCard(monthKey) {
      state.expandedMonthKey = state.expandedMonthKey === monthKey ? null : monthKey;
      renderFees();
    }

    function renderFees() {
      const el = getById('view-fees');
      const monthCardsHtml = state.months.map((m) => {
        const total = monthTotal(m);
        const isOpen = state.expandedMonthKey === m.key;
        const isCurrent = m.key === monthKeyFromOffset(0);
        const amountPaid = monthPaidTotal(m);
        const balance = monthBalance(m);
        const hasUpi = Boolean(state.upiDetails.vpa && state.upiDetails.payeeName);
        const badgeHtml = m.paid
          ? `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70">Paid</span>`
          : m.upcoming
            ? `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200/70">Upcoming</span>`
            : amountPaid > 0
              ? `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200/70">Partially paid</span>`
              : `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200/70">Due Now</span>`;

        const prescriptionHtml = isOpen
          ? `
            <div class="border-t border-slate-100 bg-slate-50/70 px-5 sm:px-6 py-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="text-[11px] font-extrabold uppercase tracking-wider text-fee-700">Prescription of Charges &bull; ${m.monthName}</p>
                  <p class="text-[11px] text-slate-500 mt-0.5">Due Date: ${m.dueDate}${m.paid && m.txnId ? ` &bull; Receipt: <strong>${m.txnId}</strong>` : ''}</p>
                </div>
                <span class="text-xs font-bold text-slate-500">${m.items.length} charge heads</span>
              </div>

              <div class="bg-white rounded-2xl border border-slate-100 divide-y divide-slate-100">
                ${m.items.map((item) => `
                  <div class="flex items-center justify-between gap-3 px-4 py-3">
                    <div class="flex items-center gap-3 min-w-0">
                      <span class="w-8 h-8 rounded-xl bg-fee-50 text-fee-600 flex items-center justify-center shrink-0 text-xs">
                        <i class="fa-solid ${item.icon}"></i>
                      </span>
                      <div class="min-w-0">
                        <p class="text-xs sm:text-sm font-bold text-slate-800 truncate">${esc(item.name)}</p>
                        <p class="text-[11px] text-slate-400 truncate">${esc(item.note)} &bull; ${item.paidAmount ? `${formatINR(item.paidAmount)} paid` : 'Unpaid in accountant ledger'}${item.balance > 0 && item.paidAmount ? ` · ${formatINR(item.balance)} due` : ''}</p>
                      </div>
                    </div>
                    <span class="text-xs sm:text-sm font-extrabold text-slate-800 shrink-0">${formatINR(item.amount)}</span>
                  </div>
                `).join('')}
                <div class="flex items-center justify-between gap-3 px-4 py-3 bg-fee-50/40 rounded-b-2xl">
                  <span><span class="block text-xs sm:text-sm font-extrabold text-slate-800">Monthly Total</span><span class="block text-[11px] text-slate-500">${formatINR(amountPaid)} paid · ${formatINR(balance)} due</span></span>
                  <span class="text-sm sm:text-base font-extrabold text-fee-700">${formatINR(total)}</span>
                </div>
              </div>

              <div class="space-y-2.5 pt-1">
                <p role="status" aria-live="polite" class="text-xs font-semibold text-slate-500">${hasUpi ? 'UPI payments remain pending until the accountant verifies and records them.' : 'The accountant has not configured school UPI details yet.'}</p>
                <div class="flex flex-wrap justify-end gap-2.5">
                  <button type="button" data-fee-action="pay-upi" data-month-key="${m.key}" ${balance > 0 && hasUpi ? '' : 'disabled'} class="px-4 py-2 rounded-xl bg-fee-500 text-white text-xs font-bold flex items-center gap-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 disabled:opacity-100"><i class="fa-solid fa-mobile-screen-button" aria-hidden="true"></i> ${balance > 0 ? hasUpi ? `Pay ${formatINR(balance)} with UPI` : 'UPI not configured' : 'Paid in full'}</button>
                  <button type="button" data-fee-action="download-template" data-month-key="${m.key}" class="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold flex items-center gap-2 hover:bg-slate-50"><i class="fa-solid fa-download" aria-hidden="true"></i> Download accountant template</button>
                </div>
              </div>
            </div>
          `
          : '';

        return `
          <article class="bg-white rounded-[22px] shadow-fee border ${isOpen ? 'border-fee-300 ring-2 ring-fee-200/50' : 'border-slate-100'} overflow-hidden transition">
            <button
              type="button"
              data-fee-action="toggle-month" data-month-key="${m.key}"
              aria-expanded="${isOpen ? 'true' : 'false'}"
              class="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition cursor-pointer"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-2xl ${isCurrent ? 'bg-fee-500 text-white' : 'bg-fee-50 text-fee-700'} flex items-center justify-center shrink-0">
                  <i class="fa-regular fa-calendar-check"></i>
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <h3 class="text-sm sm:text-base font-extrabold text-slate-800">${m.monthName}</h3>
                    ${isCurrent ? '<span class="text-[10px] font-extrabold uppercase tracking-wider text-fee-600 bg-fee-50 px-2 py-0.5 rounded-full">Current</span>' : ''}
                  </div>
                  <p class="text-[11px] text-slate-400 mt-0.5">Click to ${isOpen ? 'hide' : 'view'} charge prescription</p>
                </div>
              </div>

              <div class="flex items-center gap-3 shrink-0">
                <span class="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums">${formatINR(total)}</span>
                ${badgeHtml}
                <i class="fa-solid fa-chevron-${isOpen ? 'up' : 'down'} text-xs text-slate-400"></i>
              </div>
            </button>
            ${prescriptionHtml}
          </article>
        `;
      }).join('');

      const paidMonths = state.months.filter((m) => m.paid);

      el.innerHTML = `
        ${state.months.length ? `<div class="space-y-3">${monthCardsHtml}</div>` : '<div class="rounded-2xl border border-slate-100 bg-white p-6 text-center text-sm font-semibold text-slate-600">No fee entries are currently recorded for this student. The accountant ledger will appear here after fees are added.</div>'}

        <div class="bg-white rounded-[24px] p-5 sm:p-6 shadow-fee border border-slate-100">
          <div class="flex items-center justify-between mb-4">
            <h4 class="text-base font-bold text-slate-800">Payment History &amp; Receipts</h4>
            <span class="text-xs font-semibold text-slate-400">${paidMonths.length} Paid</span>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead>
                <tr class="text-xs text-slate-400 border-b border-slate-100">
                  <th class="pb-3 pr-3 font-semibold">Receipt No</th>
                  <th class="pb-3 pr-3 font-semibold">Month</th>
                  <th class="pb-3 pr-3 font-semibold">Date</th>
                  <th class="pb-3 pr-3 font-semibold">Amount</th>
                  <th class="pb-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${
                  paidMonths.length
                    ? paidMonths.map((m) => `
                        <tr class="hover:bg-slate-50/70">
                          <td class="py-3 pr-3 font-bold text-fee-600">
                            <button type="button" data-fee-action="download-template" data-month-key="${m.key}" class="hover:underline">${m.txnId || 'REC-' + m.key}</button>
                          </td>
                          <td class="py-3 pr-3 text-slate-700 font-medium">${m.monthName}</td>
                          <td class="py-3 pr-3 text-slate-500">${m.paymentDate || 'Recorded'}</td>
                          <td class="py-3 pr-3 font-bold text-slate-800">${formatINR(monthTotal(m))}</td>
                          <td class="py-3">
                            <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-600">Paid</span>
                          </td>
                        </tr>
                      `).join('')
                    : '<tr><td colspan="5" class="py-4 text-center text-xs text-slate-400">No payments recorded yet.</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    function openUpiPayment(monthKey) {
      const month = state.months.find((item) => item.key === monthKey);
      if (!month || monthBalance(month) < 1) return;
      const url = buildUpiPaymentUrl({
        vpa: state.upiDetails.vpa,
        payeeName: state.upiDetails.payeeName,
        amount: monthBalance(month),
        note: `Fee ${state.student.adm} ${month.key}`,
      });
      if (!url) {
        showToast('The accountant has not configured valid UPI payment details.', 'info');
        return;
      }
      window.location.href = url;
    }

    function downloadAccountantTemplate(monthKey) {
      if (!state.months.some((item) => item.key === monthKey)) return;
      if (typeof window.fxDownloadReceipt !== 'function') {
        showToast('Accountant receipt template is unavailable. Please reload and try again.', 'info');
        return;
      }
      window.fxDownloadReceipt(state.student.adm, monthKey);
    }

    function showReceiptModal(monthKey) {
      const m = state.months.find((item) => item.key === monthKey);
      if (!m) return;
      const total = monthTotal(m);
      const modal = getById('payment-modal');
      const body = getById('payment-modal-body');

      body.innerHTML = `
        <div id="printable-receipt-area" class="text-center py-2">
          <div class="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-xl mx-auto mb-2.5 no-print">
            <i class="fa-solid fa-check"></i>
          </div>
          <p class="text-[11px] font-bold uppercase tracking-widest text-fee-700">EduSphere &bull; ${state.student.schoolName}</p>
          <h4 class="text-lg font-extrabold text-slate-800 mt-0.5">Official Monthly Fee Receipt</h4>
          <p class="text-xs text-slate-500 mt-1">Transaction ID: <span class="font-bold text-slate-700">${m.txnId || 'REC-' + m.key}</span></p>

          <div class="bg-slate-50 rounded-2xl p-4 my-4 text-left text-xs space-y-2 border border-slate-100">
            <div class="flex justify-between">
              <span class="text-slate-500">Student Name</span>
              <span class="font-bold text-slate-800">${state.student.name} (${state.student.className})</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-500">Admission No</span>
              <span class="font-bold text-slate-800">ADM ${state.student.adm}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-500">Billing Month</span>
              <span class="font-bold text-slate-800">${m.monthName}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-500">Payment Mode</span>
              <span class="font-bold text-slate-800">${m.paymentMethod}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-500">Payment Date</span>
              <span class="font-bold text-slate-800">${m.paymentDate}</span>
            </div>
            <div class="pt-2 border-t border-slate-200 space-y-1">
              ${m.items.map((i) => `<div class="flex justify-between text-[11px] text-slate-600"><span>${i.name}</span><span class="font-semibold">${formatINR(i.amount)}</span></div>`).join('')}
            </div>
            <div class="flex justify-between pt-2 border-t border-slate-200 text-sm">
              <span class="font-bold text-slate-700">Total Paid</span>
              <span class="font-extrabold text-emerald-600">${formatINR(total)}.00</span>
            </div>
          </div>
        </div>

        <div class="flex gap-2.5 no-print">
          <button
            type="button"
            data-fee-action="print-receipt"
            class="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition flex items-center justify-center gap-1.5"
          >
            <i class="fa-solid fa-print"></i> Print Receipt
          </button>
          <button
            type="button"
            data-fee-action="close-modal" data-modal-id="payment-modal"
            class="flex-1 py-2.5 rounded-xl bg-fee-500 hover:bg-fee-600 text-white font-bold text-xs transition"
          >
            Done
          </button>
        </div>
      `;

      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function closeModal(id) {
      const modal = getById(id);
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    function onFeeDashboardClick(event) {
      const control = event.target.closest('[data-fee-action]');
      if (!control || !root.contains(control)) return;
      const monthKey = control.dataset.monthKey;
      switch (control.dataset.feeAction) {
        case 'toggle-month': toggleMonthCard(monthKey); break;
        case 'refresh-ledger': syncFromPortalApi(); break;
        case 'pay-upi': openUpiPayment(monthKey); break;
        case 'download-template': downloadAccountantTemplate(monthKey); break;
        case 'show-receipt': showReceiptModal(monthKey); break;
        case 'close-modal': closeModal(control.dataset.modalId); break;
        case 'remove-toast': control.parentElement.remove(); break;
        case 'print-receipt':
          document.body.classList.add('fees-print-mode');
          window.addEventListener('afterprint', () => document.body.classList.remove('fees-print-mode'), { once: true });
          window.print();
          break;
      }
    }

    document.addEventListener('click', onFeeDashboardClick);
    updateRealTimeClock();
    const clockInterval = setInterval(updateRealTimeClock, 1000);
    const ledgerInterval = setInterval(syncFromPortalApi, 30000);
    renderFees();
    syncFromPortalApi();
    return () => {
      clearInterval(clockInterval);
      clearInterval(ledgerInterval);
      document.removeEventListener('click', onFeeDashboardClick);
    };
}
