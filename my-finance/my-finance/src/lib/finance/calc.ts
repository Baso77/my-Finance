import { changePct, pct, sumPaise } from './money'
import type {
  Account,
  Bonus,
  BudgetLevel,
  BudgetStatus,
  DateRange,
  Paise,
  Summary,
  Txn,
} from './types'

const INFLOW = new Set(['income', 'refund', 'reimbursement', 'recovery', 'transfer_in'])

export function inRange(txns: readonly Txn[], range: DateRange): Txn[] {
  return txns.filter((t) => t.occurredOn >= range.from && t.occurredOn <= range.to)
}

export function monthRange(year: number, month: number): DateRange {
  const mm = String(month).padStart(2, '0')
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${String(last).padStart(2, '0')}` }
}

export function previousMonthRange(year: number, month: number): DateRange {
  return month === 1 ? monthRange(year - 1, 12) : monthRange(year, month - 1)
}

export function dedupe(txns: readonly Txn[]): Txn[] {
  const seen = new Map<string, Txn>()
  for (const t of txns) seen.set(t.id, t)
  return [...seen.values()]
}

function add(map: Record<string, Paise>, key: string, amount: Paise) {
  map[key] = (map[key] ?? 0) + amount
}

function categoryOf(t: Txn, byId: Map<string, Txn>): string {
  if (t.categoryId) return t.categoryId
  const original = t.refundOf ? byId.get(t.refundOf) : undefined
  return original?.categoryId ?? 'uncategorized'
}

export function summarize(allTxns: readonly Txn[], range: DateRange): Summary {
  const unique = dedupe(allTxns)
  const byId = new Map(unique.map((t) => [t.id, t]))
  const txns = inRange(unique, range)

  const incomeBySource: Record<string, Paise> = {}
  const expensesByCategory: Record<string, Paise> = {}
  const familyByRecipient: Record<string, Paise> = {}
  let income = 0
  let expenseGross = 0
  let expenseOffsets = 0
  let familyGross = 0
  let familyRecovered = 0

  for (const t of txns) {
    switch (t.kind) {
      case 'income':
        income += t.amountPaise
        add(incomeBySource, t.incomeSource ?? 'other', t.amountPaise)
        break
      case 'expense':
        expenseGross += t.amountPaise
        add(expensesByCategory, categoryOf(t, byId), t.amountPaise)
        break
      case 'refund':
      case 'reimbursement':
        expenseOffsets += t.amountPaise
        add(expensesByCategory, categoryOf(t, byId), -t.amountPaise)
        break
      case 'family_support':
        familyGross += t.amountPaise
        add(familyByRecipient, t.recipientId ?? 'unknown', t.amountPaise)
        break
      case 'recovery':
        familyRecovered += t.amountPaise
        add(familyByRecipient, t.recipientId ?? 'unknown', -t.amountPaise)
        break
      default:
        break
    }
  }

  const personalSpending = expenseGross - expenseOffsets
  const familySupport = familyGross - familyRecovered
  const savings = income - personalSpending - familySupport

  return {
    incomePaise: income,
    expensesPaise: personalSpending + familySupport,
    familySupportPaise: familySupport,
    personalSpendingPaise: personalSpending,
    savingsPaise: savings,
    savingsRatePct: pct(savings, income),
    incomeBySource,
    expensesByCategory,
    familyByRecipient,
  }
}

export function accountBalance(account: Account, txns: readonly Txn[]): Paise {
  const own = dedupe(txns).filter((t) => t.accountId === account.id)
  const delta = sumPaise(own.map((t) => (INFLOW.has(t.kind) ? t.amountPaise : -t.amountPaise)))
  return account.openingBalancePaise + delta
}

export function totalBalance(accounts: readonly Account[], txns: readonly Txn[]): Paise {
  return sumPaise(accounts.filter((a) => !a.isLiability).map((a) => accountBalance(a, txns)))
}

export function netWorth(accounts: readonly Account[], txns: readonly Txn[]): Paise {
  const assets = totalBalance(accounts, txns)
  const liabilities = sumPaise(
    accounts.filter((a) => a.isLiability).map((a) => Math.abs(accountBalance(a, txns))),
  )
  return assets - liabilities
}

export function budgetStatus(
  budgetPaise: Paise,
  categoryId: string,
  txns: readonly Txn[],
  range: DateRange,
  thresholds: readonly [number, number, number] = [70, 90, 100],
): BudgetStatus {
  const summary = summarize(txns, range)
  const spent = summary.expensesByCategory[categoryId] ?? 0
  const utilization = pct(spent, budgetPaise)
  let level: BudgetLevel = 'ok'
  if (budgetPaise > 0 || spent > 0) {
    if (utilization >= thresholds[2]) level = 'over'
    else if (utilization >= thresholds[1]) level = 'warn90'
    else if (utilization >= thresholds[0]) level = 'warn70'
  }
  return {
    budgetPaise,
    spentPaise: spent,
    remainingPaise: budgetPaise - spent,
    utilizationPct: utilization,
    level,
  }
}

export function rolloverBudget(budgetPaise: Paise, previousSpentPaise: Paise): Paise {
  return budgetPaise + Math.max(0, budgetPaise - previousSpentPaise)
}

export function compareSummaries(current: Summary, previous: Summary) {
  return {
    incomePct: changePct(current.incomePaise, previous.incomePaise),
    expensesPct: changePct(current.expensesPaise, previous.expensesPaise),
    familySupportPct: changePct(current.familySupportPaise, previous.familySupportPaise),
    personalSpendingPct: changePct(current.personalSpendingPaise, previous.personalSpendingPaise),
    savingsPct: changePct(current.savingsPaise, previous.savingsPaise),
  }
}

export function makeTransfer(input: {
  outId: string
  inId: string
  fromAccountId: string
  toAccountId: string
  amountPaise: Paise
  occurredOn: string
}): [Txn, Txn] {
  if (input.fromAccountId === input.toAccountId) throw new Error('Accounts must differ')
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) throw new Error('Invalid amount')
  return [
    { id: input.outId, accountId: input.fromAccountId, kind: 'transfer_out', amountPaise: input.amountPaise, occurredOn: input.occurredOn },
    { id: input.inId, accountId: input.toAccountId, kind: 'transfer_in', amountPaise: input.amountPaise, occurredOn: input.occurredOn },
  ]
}

export function receiveBonus(
  bonus: Bonus,
  input: { txnId: string; accountId: string; amountPaise: Paise; receivedOn: string },
): { bonus: Bonus; income: Txn } {
  if (bonus.status !== 'expected') throw new Error('Bonus is not in expected status')
  return {
    bonus: { ...bonus, status: 'received', actualPaise: input.amountPaise },
    income: {
      id: input.txnId,
      accountId: input.accountId,
      kind: 'income',
      amountPaise: input.amountPaise,
      occurredOn: input.receivedOn,
      incomeSource: 'bonus',
    },
  }
}

export function bonusTotals(bonuses: readonly Bonus[]) {
  return {
    expectedPaise: sumPaise(bonuses.filter((b) => b.status === 'expected').map((b) => b.expectedPaise)),
    receivedPaise: sumPaise(bonuses.filter((b) => b.status === 'received').map((b) => b.actualPaise ?? 0)),
  }
}

export function goalProgress(targetPaise: Paise, allocationsPaise: readonly Paise[]) {
  const current = sumPaise(allocationsPaise)
  return {
    currentPaise: current,
    remainingPaise: Math.max(0, targetPaise - current),
    completionPct: Math.min(100, pct(current, targetPaise)),
  }
}

export function findDuplicates(txns: readonly Txn[]): Txn[][] {
  const groups = new Map<string, Txn[]>()
  for (const t of txns) {
    const key = [t.accountId, t.kind, t.amountPaise, t.occurredOn, t.merchantId ?? '', t.categoryId ?? ''].join('|')
    groups.set(key, [...(groups.get(key) ?? []), t])
  }
  return [...groups.values()].filter((g) => g.length > 1)
}
