import test from 'node:test'
import assert from 'node:assert/strict'
import { mapPortalFeesToMonths } from '../public/assets/aistudio/fees-ledger.mjs'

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
  assert.equal(months[0].txnId, 'RC-11')
})

test('an empty ledger stays empty instead of showing demo fees', () => {
  assert.deepEqual(mapPortalFeesToMonths([], '2026-12', monthLabel), [])
})
