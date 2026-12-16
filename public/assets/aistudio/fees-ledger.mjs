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
      return {
        key,
        monthName: label,
        dueDate: `${label.split(' ')[0]} 15, ${key.slice(0, 4)}`,
        paid: items.every((item) => item.paid),
        upcoming: key > currentMonth,
        txnId: paidFee?.receiptNo || '',
        paymentDate: paidDate,
        paymentMethod: 'Accountant ledger',
        items: items.map((item) => ({
          name: item.category || item.label || 'School fee',
          note: item.label || item.category || 'School fee',
          amount: Number(item.amount) || 0,
          paidAmount: Math.min(Number(item.amount) || 0, Math.max(0, Number(item.paidAmount) || (item.paid ? Number(item.amount) || 0 : 0))),
          paid: Boolean(item.paid),
        })),
      }
    })
}
