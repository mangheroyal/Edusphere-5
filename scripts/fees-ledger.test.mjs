import test from 'node:test'
import assert from 'node:assert/strict'
import { buildUpiPaymentUrl, mapPortalFeesToMonths } from '../public/assets/aistudio/fees-ledger.mjs'

const monthLabel = (key) => `Month ${key}`

test('student fee dashboard mirrors accountant ledger amounts and paid status', () => {
  const months = mapPortalFeesToMonths([
    { studentAdm: 'S-1', month: '2026-11', category: 'Tuition', label: 'Monthly tuition', amount: 2500, paid: true, receiptNo: 'RC-11' },
    { studentAdm: 'S-1', month: '2026-12', category: 'Tuition', label: 'Monthly tuition', amount: 2500, paid: false },
    { studentAdm: 'S-1', month: '2026-12', category: 'Library', label: 'Library charge', amount: 500, paid: true },
    { studentAdm: 'S-1', month: 'invalid', label: 'Ignored record', amount: 900, paid: false },
  ], '2026-12', monthLabel)

  assert.deepEqual(months.map(({ key, paid, upcoming }) => ({ key, paid, upcoming })), [
    { key: '2026-11', paid: true, upcoming: false },
    { key: '2026-12', paid: false, upcoming: false },
  ])
  assert.equal(months[1].items.reduce((sum, item) => sum + item.amount, 0), 3000)
  assert.equal(months[1].paidAmount, 500)
  assert.equal(months[1].balance, 2500)
  assert.equal(months[1].items[0].balance, 2500)
  assert.equal(months[0].txnId, 'RC-11')
})

test('an empty ledger stays empty instead of showing demo fees', () => {
  assert.deepEqual(mapPortalFeesToMonths([], '2026-12', monthLabel), [])
})

test('UPI intent uses the accountant payee and exact remaining rupee balance', () => {
  const intent = buildUpiPaymentUrl({
    vpa: 'school.accounts@bank',
    payeeName: 'Bihar International School',
    amount: 2500,
    note: 'Fee 1001 2026-12',
  })

  const url = new URL(intent)
  assert.equal(url.protocol, 'upi:')
  assert.equal(url.hostname, 'pay')
  assert.equal(url.searchParams.get('pa'), 'school.accounts@bank')
  assert.equal(url.searchParams.get('pn'), 'Bihar International School')
  assert.equal(url.searchParams.get('am'), '2500.00')
  assert.equal(url.searchParams.get('cu'), 'INR')
  assert.equal(url.searchParams.get('tn'), 'Fee 1001 2026-12')
})

test('UPI intent rejects invalid payees and non-whole-rupee amounts', () => {
  assert.equal(buildUpiPaymentUrl({ vpa: 'invalid', payeeName: 'School', amount: 100, note: 'Fees' }), null)
  assert.equal(buildUpiPaymentUrl({ vpa: 'school@bank', payeeName: '', amount: 100, note: 'Fees' }), null)
  assert.equal(buildUpiPaymentUrl({ vpa: 'school@bank', payeeName: 'School', amount: 100.5, note: 'Fees' }), null)
  assert.equal(buildUpiPaymentUrl({ vpa: 'school@bank', payeeName: 'School', amount: 0, note: 'Fees' }), null)
})
