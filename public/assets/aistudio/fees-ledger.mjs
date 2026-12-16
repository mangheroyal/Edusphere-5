export function buildUpiPaymentUrl({ vpa, payeeName, amount, note }) {
  const validVpa = /^[A-Za-z0-9][A-Za-z0-9._-]{1,159}@[A-Za-z0-9][A-Za-z0-9.-]{0,62}$/.test(String(vpa || ''))
  const numericAmount = Number(amount)
  if (!validVpa || !String(payeeName || '').trim() || !Number.isSafeInteger(numericAmount) || numericAmount < 1) return null
  const params = new URLSearchParams({
    pa: String(vpa),
    pn: String(payeeName).trim().slice(0, 100),
    am: numericAmount.toFixed(2),
    cu: 'INR',
    tn: String(note || '').trim().slice(0, 80),
  })
  return `upi://pay?${params.toString()}`
}

export function mapPortalFeesToMonths(fees, currentMonth, formatMonthLabel) {
  const byMonth = new Map()
  for (const fee of Array.isArray(fees) ? fees : []) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(fee.month || '')) continue
    const monthFees = byMonth.get(fee.month) || []
    monthFees.push(fee)
    byMonth.set(fee.month, monthFees)
  }

  return [...byMonth.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, items]) => {
      const paidFee = items.find((item) => item.paidAt || item.receiptNo)
      const paidDate = paidFee?.paidAt
        ? new Date(paidFee.paidAt).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
        : ''
      const label = formatMonthLabel(key)
      const mappedItems = items.map((item) => {
        const amount = Math.max(0, Number(item.amount) || 0)
        const recordedPaid = Number(item.paidAmount)
        const paidAmount = Math.min(amount, Math.max(0, Number.isFinite(recordedPaid) ? recordedPaid : item.paid ? amount : 0))
        const balance = Math.max(0, amount - paidAmount)
        return {
          name: item.category || item.label || 'School fee',
          note: item.label || item.category || 'School fee',
          amount,
          paidAmount,
          balance,
          paid: balance === 0,
        }
      })
      const amount = mappedItems.reduce((sum, item) => sum + item.amount, 0)
      const paidAmount = mappedItems.reduce((sum, item) => sum + item.paidAmount, 0)
      return {
        key,
        monthName: label,
        dueDate: `${label.split(' ')[0]} 15, ${key.slice(0, 4)}`,
        paid: mappedItems.every((item) => item.paid),
        amount,
        paidAmount,
        balance: Math.max(0, amount - paidAmount),
        upcoming: key > currentMonth,
        txnId: paidFee?.receiptNo || '',
        paymentDate: paidDate,
        paymentMethod: 'Accountant ledger',
        items: mappedItems,
      }
    })
}
