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

    function buildDefaultMonths() {
      const prevKey = monthKeyFromOffset(-1); // November 2026
      const currKey = monthKeyFromOffset(0);  // December 2026
      const nextKey = monthKeyFromOffset(1);  // January 2027

      return [
        {
          key: prevKey,
          monthName: formatMonthLabel(prevKey),
          dueDate: `${formatMonthLabel(prevKey).split(' ')[0]} 10, ${prevKey.slice(0, 4)}`,
          paid: true,
          txnId: 'RC-20261106-1001',
          paymentDate: 'Nov 06, 2026',
          paymentMethod: 'UPI (GPay / PhonePe / Paytm)',
          items: [
            { name: 'Admission Charges', note: 'Annual Admission & Registration Charges', amount: 1500, icon: 'fa-id-card' },
            { name: 'Tuition Fee', note: 'Monthly Classroom Tuition', amount: 2500, icon: 'fa-book-open' },
            { name: 'Smart Class Charges', note: 'Smart Board & Digital Content Fee', amount: 800, icon: 'fa-display' },
            { name: 'Van / Transport', note: 'School Van Route R-04', amount: 700, icon: 'fa-bus' }
          ]
        },
        {
          key: currKey,
          monthName: formatMonthLabel(currKey),
          dueDate: `${formatMonthLabel(currKey).split(' ')[0]} 15, ${currKey.slice(0, 4)}`,
          paid: false,
          txnId: '',
          paymentDate: '',
          paymentMethod: 'UPI (GPay / PhonePe / Paytm)',
          items: [
            { name: 'Tuition Fee', note: 'Monthly Classroom Tuition', amount: 2500, icon: 'fa-book-open' },
            { name: 'Smart Class Charges', note: 'Smart Board & Digital Content Fee', amount: 800, icon: 'fa-display' },
            { name: 'Library & Science Lab', note: 'Lab Equipment & Library Access', amount: 500, icon: 'fa-flask' },
            { name: 'Van / Transport', note: 'School Van Route R-04', amount: 700, icon: 'fa-bus' }
          ]
        },
        {
          key: nextKey,
          monthName: formatMonthLabel(nextKey),
          dueDate: `${formatMonthLabel(nextKey).split(' ')[0]} 10, ${nextKey.slice(0, 4)}`,
          paid: false,
          upcoming: true,
          txnId: '',
          paymentDate: '',
          paymentMethod: 'UPI (GPay / PhonePe / Paytm)',
          items: [
            { name: 'Tuition Fee', note: 'Monthly Classroom Tuition', amount: 2500, icon: 'fa-book-open' },
            { name: 'Smart Class Charges', note: 'Smart Board & Digital Content Fee', amount: 800, icon: 'fa-display' },
            { name: 'Exam & Activity Charges', note: 'Practical Exam & Sports Charges', amount: 600, icon: 'fa-award' },
            { name: 'Van / Transport', note: 'School Van Route R-04', amount: 700, icon: 'fa-bus' }
          ]
        }
      ];
    }

    const state = {
      student: { name: 'Aarav Kumar', className: 'Class 9', adm: '1001', schoolName: 'Bihar International' },
      months: buildDefaultMonths(),
      expandedMonthKey: monthKeyFromOffset(0), // Open December by default; clicking any month opens its prescription
      selectedPaymentMethod: 'UPI (GPay / PhonePe / Paytm)'
    };

    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const formatINR = (num) => '₹' + Number(num || 0).toLocaleString('en-IN');
    const monthTotal = (m) => m.items.reduce((sum, item) => sum + Number(item.amount || 0), 0);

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
      try {
        const queryAdm = admissionNumber || new URLSearchParams(window.location.search).get('adm') || '';
        const [dataRes, svcRes] = await Promise.all([
          fetch('/api/portal-data', { cache: 'no-store' }),
          fetch('/api/portal-services', { cache: 'no-store' })
        ]);
        let targetAdm = queryAdm;
        if (dataRes.ok) {
          const payload = await dataRes.json();
          const students = payload?.data?.students || [];
          const stu = (targetAdm ? students.find((s) => s.adm === targetAdm) : null) || students[0];
          const sch = payload?.data?.schools?.[0];
          if (stu) {
            state.student.name = stu.name || state.student.name;
            state.student.className = stu.studentClass || state.student.className;
            state.student.adm = stu.adm || state.student.adm;
            if (!targetAdm) targetAdm = stu.adm || '';
          }
          if (sch?.name) {
            state.student.schoolName = sch.name;
          }
          const stuEl = getById('student-label');
          if (stuEl) stuEl.textContent = `${state.student.name} (${state.student.className} • ADM ${state.student.adm})`;
          const subEl = getById('school-sub-label');
          if (subEl) subEl.innerHTML = `${esc(state.student.schoolName)} &bull; Monthly Fees`;
        }
        if (svcRes.ok) {
          const svc = await svcRes.json();
          const rawFees = Array.isArray(svc.fees) ? svc.fees : [];
          const filteredFees = targetAdm ? rawFees.filter((f) => f.studentAdm === targetAdm) : rawFees;
          if (filteredFees.length) {
            const byMonth = new Map();
            filteredFees.forEach((f) => {
              const key = f.month;
              if (!key) return;
              if (!byMonth.has(key)) byMonth.set(key, []);
              byMonth.get(key).push(f);
            });
            const currKey = monthKeyFromOffset(0);
            const iconFor = (cat) => {
              const c = String(cat || '').toLowerCase();
              if (c.includes('admission')) return 'fa-id-card';
              if (c.includes('smart')) return 'fa-display';
              if (c.includes('van') || c.includes('transport')) return 'fa-bus';
              if (c.includes('lab') || c.includes('library')) return 'fa-flask';
              if (c.includes('exam') || c.includes('activity')) return 'fa-award';
              return 'fa-book-open';
            };
            const merged = [...byMonth.entries()]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, items]) => {
                const paidAll = items.every((i) => i.paid);
                const firstPaid = items.find((i) => i.paidAt || i.receiptNo);
                const paidDate = firstPaid?.paidAt
                  ? new Date(firstPaid.paidAt).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
                  : '';
                return {
                  key,
                  monthName: formatMonthLabel(key),
                  dueDate: `${formatMonthLabel(key).split(' ')[0]} 15, ${key.slice(0, 4)}`,
                  paid: paidAll,
                  upcoming: key > currKey,
                  txnId: firstPaid?.receiptNo || '',
                  paymentDate: paidDate,
                  paymentMethod: 'School Account Ledger',
                  items: items.map((i) => ({
                    name: i.category || i.label,
                    note: i.label || i.category || 'School Fee',
                    amount: Number(i.amount) || 0,
                    icon: iconFor(i.category || i.label)
                  }))
                };
              });
            if (merged.length) {
              state.months = merged;
              if (!state.months.some((m) => m.key === state.expandedMonthKey)) {
                state.expandedMonthKey = (state.months.find((m) => m.key === currKey) || state.months[0]).key;
              }
            }
          }
        }
      } catch (_) {
        // Standalone fallback already initialized
      }
      renderFees();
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
      const statusPill = getById('launcher-status-pill');
      const statusDesc = getById('launcher-status-desc');
      const currKey = monthKeyFromOffset(0);
      const currMonthObj = state.months.find((m) => m.key === currKey);
      const currentDue = currMonthObj && !currMonthObj.paid ? monthTotal(currMonthObj) : 0;
      const totalUnpaid = state.months.filter((m) => !m.paid).reduce((sum, m) => sum + monthTotal(m), 0);

      if (statusPill) {
        if (currentDue > 0) {
          statusPill.className = 'px-3 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-700 shrink-0';
          statusPill.textContent = `${currMonthObj.monthName.split(' ')[0]}: ${formatINR(currentDue)} Due`;
        } else if (totalUnpaid > 0) {
          statusPill.className = 'px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-700 shrink-0';
          statusPill.textContent = `${formatINR(totalUnpaid)} Upcoming`;
        } else {
          statusPill.className = 'px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-700 shrink-0';
          statusPill.textContent = 'All Months Paid';
        }
      }
      if (statusDesc) {
        statusDesc.textContent = 'Click any month row to inspect the itemized prescription of charges (Admission, Tuition, Smart Class, Lab, Transport).';
      }

      const monthCardsHtml = state.months.map((m) => {
        const total = monthTotal(m);
        const isOpen = state.expandedMonthKey === m.key;
        const isCurrent = m.key === currKey;
        const badgeHtml = m.paid
          ? `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/70">Paid</span>`
          : m.upcoming
            ? `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200/70">Upcoming</span>`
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
                        <p class="text-xs sm:text-sm font-bold text-slate-800 truncate">${item.name}</p>
                        <p class="text-[11px] text-slate-400 truncate">${item.note}</p>
                      </div>
                    </div>
                    <span class="text-xs sm:text-sm font-extrabold text-slate-800 shrink-0">${formatINR(item.amount)}</span>
                  </div>
                `).join('')}
                <div class="flex items-center justify-between px-4 py-3 bg-fee-50/40 rounded-b-2xl">
                  <span class="text-xs sm:text-sm font-extrabold text-slate-800">Monthly Total</span>
                  <span class="text-sm sm:text-base font-extrabold text-fee-700">${formatINR(total)}</span>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                ${
                  m.paid
                    ? `<button type="button" data-fee-action="show-receipt" data-month-key="${m.key}" class="px-5 py-2.5 rounded-xl bg-fee-500 hover:bg-fee-600 text-white text-xs sm:text-sm font-bold shadow-sm flex items-center gap-2 transition active:scale-95">
                        <i class="fa-solid fa-receipt"></i> View Official Receipt
                      </button>`
                    : `<button type="button" data-fee-action="open-payment" data-month-key="${m.key}" class="px-5 py-2.5 rounded-xl bg-fee-500 hover:bg-fee-600 text-white text-xs sm:text-sm font-bold shadow-sm flex items-center gap-2 transition active:scale-95">
                        <i class="fa-solid fa-lock"></i> Pay ${m.monthName.split(' ')[0]} Fee (${formatINR(total)})
                      </button>`
                }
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
        <div class="space-y-3">
          ${monthCardsHtml}
        </div>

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
                            <button type="button" data-fee-action="show-receipt" data-month-key="${m.key}" class="hover:underline">${m.txnId || 'REC-' + m.key}</button>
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

    function openPaymentModal(monthKey) {
      const m = state.months.find((item) => item.key === monthKey);
      if (!m) return;
      if (m.paid) {
        showReceiptModal(monthKey);
        return;
      }

      const total = monthTotal(m);
      const modal = getById('payment-modal');
      const body = getById('payment-modal-body');

      const methods = [
        { label: 'UPI (GPay / PhonePe / Paytm)', icon: 'fa-mobile-screen-button' },
        { label: 'Credit / Debit Card', icon: 'fa-regular fa-credit-card' },
        { label: 'Net Banking', icon: 'fa-building-columns' }
      ];

      body.innerHTML = `
        <div class="bg-slate-50 rounded-2xl p-4 mb-4 flex items-center justify-between border border-slate-100">
          <div>
            <p class="text-xs text-slate-500">Student: <strong class="text-slate-700">${state.student.name} (${state.student.className})</strong></p>
            <p class="text-xs text-slate-500 mt-0.5">Fee Month: <strong class="text-slate-700">${m.monthName}</strong></p>
          </div>
          <p class="text-xl font-extrabold text-fee-600">${formatINR(total)}</p>
        </div>

        <p class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">Select Payment Method</p>

        <div id="payment-methods-list" class="space-y-2 mb-5">
          ${methods.map((method, idx) => {
            const isSelected = state.selectedPaymentMethod === method.label || (idx === 0 && !state.selectedPaymentMethod);
            return `
              <label
                data-fee-action="select-method" data-payment-method="${method.label}"
                class="pay-method-option flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition ${isSelected ? 'border-fee-500 bg-fee-50/50' : 'border-slate-200 hover:border-fee-300'}"
              >
                <div class="flex items-center gap-3">
                  <input type="radio" name="paymethod" ${isSelected ? 'checked' : ''} class="accent-fee-600" />
                  <span class="text-sm font-bold text-slate-800">${method.label}</span>
                </div>
                <i class="fa-solid ${method.icon} ${isSelected ? 'text-fee-600' : 'text-slate-500'}"></i>
              </label>
            `;
          }).join('')}
        </div>

        <button
          type="button"
          data-fee-action="process-payment" data-month-key="${m.key}"
          class="w-full py-3.5 rounded-xl bg-fee-500 hover:bg-fee-600 text-white font-bold text-sm shadow-lg shadow-fee-500/20 transition active:scale-95 flex items-center justify-center gap-2"
        >
          <i class="fa-solid fa-shield-check"></i>
          <span>Confirm &amp; Pay ${formatINR(total)}</span>
        </button>
      `;

      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function selectPayMethod(label, el) {
      state.selectedPaymentMethod = label;
      root.querySelectorAll(".pay-method-option").forEach((opt) => {
        opt.classList.remove('border-fee-500', 'bg-fee-50/50');
        opt.classList.add('border-slate-200');
      });
      el.classList.remove('border-slate-200');
      el.classList.add('border-fee-500', 'bg-fee-50/50');
    }

    function processFeePayment(monthKey) {
      const m = state.months.find((item) => item.key === monthKey);
      if (!m) return;
      m.paid = true;
      m.upcoming = false;
      m.txnId = 'TXN-' + Math.floor(100000 + Math.random() * 900000);
      m.paymentDate = new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
      m.paymentMethod = state.selectedPaymentMethod;

      renderFees();
      showReceiptModal(monthKey);
      showToast(`${m.monthName} fee paid! Receipt ${m.txnId} generated.`, 'success');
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
        case 'open-payment': openPaymentModal(monthKey); break;
        case 'show-receipt': showReceiptModal(monthKey); break;
        case 'select-method': selectPayMethod(control.dataset.paymentMethod, control); break;
        case 'process-payment': processFeePayment(monthKey); break;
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
    renderFees();
    syncFromPortalApi();
    return () => {
      clearInterval(clockInterval);
      document.removeEventListener('click', onFeeDashboardClick);
    };
}
