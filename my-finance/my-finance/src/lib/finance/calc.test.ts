import { describe, expect, it } from 'vitest'
import {
  accountBalance,
  bonusTotals,
  budgetStatus,
  changePct,
  dedupe,
  findDuplicates,
  formatINR,
  goalProgress,
  makeTransfer,
  monthRange,
  netWorth,
  receiveBonus,
  rolloverBudget,
  summarize,
  toPaise,
  totalBalance,
  type Account,
  type Bonus,
  type Txn,
} from './index'

const range = monthRange(2026, 12)
let n = 0
const id = () => `t${++n}`

const txn = (p: Partial<Txn> & Pick<Txn, 'kind' | 'amountPaise'>): Txn => ({
  id: id(),
  accountId: 'A',
  occurredOn: '2026-12-05',
  ...p,
})

const accounts: Account[] = [
  { id: 'A', openingBalancePaise: toPaise(10000) },
  { id: 'B', openingBalancePaise: toPaise(2000) },
]

describe('money', () => {
  it('parses decimals without float error', () => {
    expect(toPaise('0.1') + toPaise('0.2')).toBe(30)
    expect(toPaise('₹1,00,000.50')).toBe(10000050)
    expect(toPaise(19.99)).toBe(1999)
  })
  it('rejects bad input', () => {
    expect(() => toPaise('12.345')).toThrow()
    expect(() => toPaise('abc')).toThrow()
  })
  it('formats en-IN', () => {
    expect(formatINR(toPaise(100000))).toBe('₹1,00,000')
    expect(formatINR(toPaise('1234.5'))).toBe('₹1,234.50')
    expect(formatINR(-500)).toBe('-₹5')
  })
  it('handles percent change from zero', () => {
    expect(changePct(100, 0)).toBeNull()
    expect(changePct(115, 100)).toBe(15)
  })
})

describe('acceptance scenarios', () => {
  it('T1: salary 33,000 + OT 2,000 = 35,000 income', () => {
    const s = summarize(
      [
        txn({ kind: 'income', amountPaise: toPaise(33000), incomeSource: 'salary' }),
        txn({ kind: 'income', amountPaise: toPaise(2000), incomeSource: 'ot' }),
      ],
      range,
    )
    expect(s.incomePaise).toBe(toPaise(35000))
    expect(s.incomeBySource).toEqual({ salary: toPaise(33000), ot: toPaise(2000) })
  })

  it('T2: father 8,000 + mother 5,000 = 13,000 family support', () => {
    const s = summarize(
      [
        txn({ kind: 'family_support', amountPaise: toPaise(8000), recipientId: 'father' }),
        txn({ kind: 'family_support', amountPaise: toPaise(5000), recipientId: 'mother' }),
      ],
      range,
    )
    expect(s.familySupportPaise).toBe(toPaise(13000))
    expect(s.personalSpendingPaise).toBe(0)
    expect(s.familyByRecipient).toEqual({ father: toPaise(8000), mother: toPaise(5000) })
  })

  it('T3: Blinkit 1,500 raises personal spending only', () => {
    const s = summarize([txn({ kind: 'expense', amountPaise: toPaise(1500), merchantId: 'blinkit', categoryId: 'shopping' })], range)
    expect(s.personalSpendingPaise).toBe(toPaise(1500))
    expect(s.familySupportPaise).toBe(0)
  })

  it('T4: own-account transfer keeps combined balance and expenses unchanged', () => {
    const [out, inn] = makeTransfer({
      outId: 'o1',
      inId: 'i1',
      fromAccountId: 'A',
      toAccountId: 'B',
      amountPaise: toPaise(5000),
      occurredOn: '2026-12-05',
    })
    const before = totalBalance(accounts, [])
    const all = [out, inn]
    expect(accountBalance(accounts[0]!, all)).toBe(toPaise(5000))
    expect(accountBalance(accounts[1]!, all)).toBe(toPaise(7000))
    expect(totalBalance(accounts, all)).toBe(before)
    expect(netWorth(accounts, all)).toBe(netWorth(accounts, []))
    const s = summarize(all, range)
    expect(s.expensesPaise).toBe(0)
    expect(s.incomePaise).toBe(0)
    expect(s.savingsPaise).toBe(0)
  })

  it('T5 + T6: expected bonus is not income until received', () => {
    const bonus: Bonus = { id: 'b1', type: 'quarterly', expectedPaise: toPaise(10000), status: 'expected' }
    expect(summarize([], range).incomePaise).toBe(0)
    expect(bonusTotals([bonus])).toEqual({ expectedPaise: toPaise(10000), receivedPaise: 0 })

    const { bonus: received, income } = receiveBonus(bonus, {
      txnId: 'bt1',
      accountId: 'A',
      amountPaise: toPaise(10000),
      receivedOn: '2026-12-10',
    })
    expect(received.status).toBe('received')
    expect(summarize([income], range).incomePaise).toBe(toPaise(10000))
    expect(bonusTotals([received])).toEqual({ expectedPaise: 0, receivedPaise: toPaise(10000) })
    expect(() => receiveBonus(received, { txnId: 'x', accountId: 'A', amountPaise: 1, receivedOn: '2026-12-11' })).toThrow()
  })

  it('T7: 2,000 food budget with 1,500 spent is 75% with 500 remaining', () => {
    const status = budgetStatus(
      toPaise(2000),
      'food',
      [txn({ kind: 'expense', amountPaise: toPaise(1500), categoryId: 'food' })],
      range,
    )
    expect(status.utilizationPct).toBe(75)
    expect(status.remainingPaise).toBe(toPaise(500))
    expect(status.level).toBe('warn70')
  })

  it('T10: summary equals the sum of ledger rows', () => {
    const ledger = [
      txn({ kind: 'income', amountPaise: toPaise('33000.50'), incomeSource: 'salary' }),
      txn({ kind: 'expense', amountPaise: toPaise('1499.99'), categoryId: 'food' }),
      txn({ kind: 'family_support', amountPaise: toPaise(8000), recipientId: 'father' }),
    ]
    const s = summarize(ledger, range)
    expect(s.incomePaise).toBe(3300050)
    expect(s.expensesPaise).toBe(149999 + 800000)
    expect(s.savingsPaise).toBe(3300050 - 149999 - 800000)
  })
})

describe('accounting rules', () => {
  it('budget levels at 70, 90, 100 and custom thresholds', () => {
    const spend = (amt: number) => [txn({ kind: 'expense', amountPaise: toPaise(amt), categoryId: 'food' })]
    expect(budgetStatus(toPaise(1000), 'food', spend(699), range).level).toBe('ok')
    expect(budgetStatus(toPaise(1000), 'food', spend(700), range).level).toBe('warn70')
    expect(budgetStatus(toPaise(1000), 'food', spend(900), range).level).toBe('warn90')
    expect(budgetStatus(toPaise(1000), 'food', spend(1000), range).level).toBe('over')
    expect(budgetStatus(toPaise(1000), 'food', spend(500), range, [50, 80, 100]).level).toBe('warn70')
  })

  it('refund offsets the original expense category', () => {
    const original = txn({ id: 'e1', kind: 'expense', amountPaise: toPaise(1000), categoryId: 'shopping' })
    const refund = txn({ kind: 'refund', amountPaise: toPaise(400), refundOf: 'e1' })
    const s = summarize([original, refund], range)
    expect(s.personalSpendingPaise).toBe(toPaise(600))
    expect(s.expensesByCategory.shopping).toBe(toPaise(600))
    expect(s.incomePaise).toBe(0)
  })

  it('reimbursement is never salary income', () => {
    const s = summarize(
      [
        txn({ kind: 'expense', amountPaise: toPaise(2000), categoryId: 'travel' }),
        txn({ kind: 'reimbursement', amountPaise: toPaise(2000), categoryId: 'travel' }),
      ],
      range,
    )
    expect(s.incomePaise).toBe(0)
    expect(s.personalSpendingPaise).toBe(0)
  })

  it('recovered family transfer reduces family support, not income', () => {
    const s = summarize(
      [
        txn({ kind: 'family_support', amountPaise: toPaise(5000), recipientId: 'father' }),
        txn({ kind: 'recovery', amountPaise: toPaise(2000), recipientId: 'father' }),
      ],
      range,
    )
    expect(s.familySupportPaise).toBe(toPaise(3000))
    expect(s.incomePaise).toBe(0)
  })

  it('account balance reflects every flow direction', () => {
    const all = [
      txn({ kind: 'income', amountPaise: toPaise(500), incomeSource: 'salary' }),
      txn({ kind: 'expense', amountPaise: toPaise(300) }),
      txn({ kind: 'family_support', amountPaise: toPaise(200), recipientId: 'mother' }),
      txn({ kind: 'refund', amountPaise: toPaise(50) }),
    ]
    expect(accountBalance(accounts[0]!, all)).toBe(toPaise(10050))
  })

  it('shows negative balances', () => {
    const all = [txn({ kind: 'expense', amountPaise: toPaise(12000) })]
    expect(accountBalance(accounts[0]!, all)).toBe(toPaise(-2000))
  })

  it('net worth subtracts liabilities', () => {
    const accs: Account[] = [...accounts, { id: 'L', openingBalancePaise: toPaise(-3000), isLiability: true }]
    expect(netWorth(accs, [])).toBe(toPaise(12000) - toPaise(3000))
  })

  it('dedupes by id and detects likely duplicate entries', () => {
    const a = txn({ id: 'dup', kind: 'expense', amountPaise: 100 })
    expect(dedupe([a, a])).toHaveLength(1)
    expect(summarize([a, a], range).personalSpendingPaise).toBe(100)
    const x = txn({ kind: 'expense', amountPaise: 999, merchantId: 'm', categoryId: 'c' })
    const y = txn({ kind: 'expense', amountPaise: 999, merchantId: 'm', categoryId: 'c' })
    expect(findDuplicates([x, y])).toHaveLength(1)
  })

  it('date range excludes other months', () => {
    const s = summarize([txn({ kind: 'income', amountPaise: 100, incomeSource: 'salary', occurredOn: '2026-11-30' })], range)
    expect(s.incomePaise).toBe(0)
    expect(monthRange(2024, 2).to).toBe('2024-02-29')
  })

  it('goal progress and rollover', () => {
    expect(goalProgress(toPaise(50000), [toPaise(10000), toPaise(15000)])).toEqual({
      currentPaise: toPaise(25000),
      remainingPaise: toPaise(25000),
      completionPct: 50,
    })
    expect(rolloverBudget(toPaise(2000), toPaise(1500))).toBe(toPaise(2500))
    expect(rolloverBudget(toPaise(2000), toPaise(2500))).toBe(toPaise(2000))
  })

  it('rejects invalid transfers', () => {
    const base = { outId: 'a', inId: 'b', amountPaise: 100, occurredOn: '2026-12-01' }
    expect(() => makeTransfer({ ...base, fromAccountId: 'A', toAccountId: 'A' })).toThrow()
    expect(() => makeTransfer({ ...base, amountPaise: 0, fromAccountId: 'A', toAccountId: 'B' })).toThrow()
  })
})
