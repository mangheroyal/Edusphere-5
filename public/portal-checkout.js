let fxCheckoutStartInFlight = false;
let fxCheckoutReturnInFlight = false;
let fxCheckoutReturnDone = '';
let fxCheckoutCancelHandled = false;
let fxCheckoutReturnErrorShown = '';

const fxLoadServicesBeforeCheckout = loadServices;
loadServices = async function (options) {
  await fxLoadServicesBeforeCheckout(options);
if (state.session?.role === 'student') {
  if (state.screen === 'portal' && !state.booting) render();
  void fxHandleCheckoutReturn();
}
};

const fxRenderStudentFeesBeforeCheckout = renderStudentServiceFees;
renderStudentServiceFees = function (student) {
  const html = fxRenderStudentFeesBeforeCheckout(student);
  const dueFees = (serviceData.fees || []).filter(fee => fee.studentAdm === student.adm && !fee.paid);
  if (!dueFees.length) return html;
  const dueTotal = dueFees.reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
  const checkoutControls = `<div class="mt-3 rounded-2xl border border-[color:var(--es-line)] bg-slate-50 p-3"><p class="text-xs font-bold">Pay all outstanding fees securely online</p><p class="mt-1 text-[11px] text-[color:var(--es-ink-soft)]">${dueFees.length} fee item${dueFees.length === 1 ? '' : 's'} · ${formatInr(dueTotal)}</p><button type="button" onclick="fxStartStudentCheckout(this)" class="fx-btn mt-3 w-full" aria-label="Pay ${formatInr(dueTotal)} of outstanding school fees">Continue to secure checkout</button><p class="mt-2 text-[10px] text-[color:var(--es-ink-soft)]">Payments are confirmed by Stripe before the school ledger is updated.</p></div>`;
  return html.replace('<h2 class="es-section-title">Fee summary</h2>', `<h2 class="es-section-title">Fee summary</h2>${checkoutControls}`);
};

function fxCheckoutCleanQuery() {
  const url = new URL(window.location.href);
  url.searchParams.delete('checkout_session_id');
  url.searchParams.delete('operation_id');
  url.searchParams.delete('payment');
  window.history.replaceState({}, '', url);
}

async function fxHandleCheckoutReturn() {
  if (fxCheckoutReturnInFlight || !state.session || state.session.role !== 'student') return;
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get('checkout_session_id');
  const operationId = params.get('operation_id');
  const cancelled = params.get('payment') === 'cancelled';

  if (cancelled && operationId && !fxCheckoutCancelHandled) {
    fxCheckoutCancelHandled = true;
    try {
      const response = await fetch('/api/portal-payments/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operationId }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to close checkout.');
      fxCheckoutCleanQuery();
      showToast(result.status === 'expired' ? 'Checkout was closed. No payment was recorded.' : 'Payment status is still being confirmed.', result.status === 'expired' ? 'success' : 'info');
      await fxLoadServicesBeforeCheckout({ silent: true });
      render();
    } catch (error) {
      showToast(error.message || 'Unable to close checkout.', 'error');
    }
    return;
  }

  if (!sessionId || fxCheckoutReturnDone === sessionId) return;
  fxCheckoutReturnInFlight = true;
  try {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await fetch('/api/portal-payments/return', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to confirm this payment.');
      if (result.status === 'paid') {
        await fxLoadServicesBeforeCheckout({ silent: true });
        render();
        showToast('Payment confirmed. Your fee ledger has been updated.', 'success');
        fxCheckoutCleanQuery();
        fxCheckoutReturnDone = sessionId;
        return;
      }
      if (['expired', 'failed', 'refunded'].includes(result.status)) {
        await fxLoadServicesBeforeCheckout({ silent: true });
        render();
        showToast(result.status === 'refunded' ? 'This payment was refunded because the fee changed before confirmation.' : 'Payment was not completed. Your fees remain due.', result.status === 'refunded' ? 'error' : 'info');
        fxCheckoutCleanQuery();
        fxCheckoutReturnDone = sessionId;
        return;
      }
      await new Promise(resolve => window.setTimeout(resolve, 5000));
    }
    fxCheckoutReturnDone = sessionId;
    fxCheckoutCleanQuery();
    showToast('Payment is still processing. The fee ledger will refresh when Stripe confirms it.', 'info');
  } catch (error) {
    if (fxCheckoutReturnErrorShown !== sessionId) {
      showToast(error.message || 'Unable to confirm this payment.', 'error');
      fxCheckoutReturnErrorShown = sessionId;
    }
  } finally {
    fxCheckoutReturnInFlight = false;
  }
}

async function fxStartStudentCheckout(button) {
  if (fxCheckoutStartInFlight || state.session?.role !== 'student') return;
  const feeIds = (serviceData.fees || [])
    .filter(fee => !fee.paid)
    .map(fee => fee.id);
  if (!feeIds.length) return showToast('There are no outstanding fees to pay.', 'info');

  fxCheckoutStartInFlight = true;
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'Opening secure checkout…';
  try {
    const response = await fetch('/api/portal-payments/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feeIds }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Unable to start checkout.');
    if (result.status === 'paid') {
      await fxLoadServicesBeforeCheckout({ silent: true });
      render();
      showToast('Payment confirmed. Your fee ledger has been updated.', 'success');
      return;
    }
    if (result.status === 'pending') {
      showToast('A payment is still processing. Your fee ledger will update after Stripe confirms it.', 'info');
      return;
    }
    if (['expired', 'failed', 'refunded'].includes(result.status)) {
      showToast(result.status === 'refunded' ? 'The payment was refunded. Refresh your fees before retrying.' : 'This checkout is no longer active. Refresh your fees and try again.', 'info');
      return;
    }
    const checkoutUrl = new URL(result.url);
    if (checkoutUrl.origin !== 'https://checkout.stripe.com') throw new Error('Stripe returned an unexpected checkout destination.');
    window.location.assign(checkoutUrl.href);
  } catch (error) {
    showToast(error.message || 'Unable to start checkout.', 'error');
    button.disabled = false;
    button.textContent = originalText;
  } finally {
    fxCheckoutStartInFlight = false;
  }
}

if (state.session?.role === 'student') void fxHandleCheckoutReturn();
