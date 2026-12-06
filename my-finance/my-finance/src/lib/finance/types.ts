export type Paise = number

export type TxnKind =
  | 'income'
  | 'expense'
  | 'family_support'
  | 'transfer_out'
  | 'transfer_in'
  | 'refund'
  | 'reimbursement'
  | 'recovery'

export interface Txn {
  id: string
  accountId: string
  kind: TxnKind
  amountPaise: Paise
  occurredOn: string
  categoryId?: string | null
  merchantId?: string | null
  recipientId?: string | null
  refundOf?: string | null
  incomeSource?: string | null
}

export interface Account {
  id: string
  openingBalancePaise: Paise
  isLiability?: boolean
}

export interface DateRange {
  from: string
  to: string
}

export interface Summary {
  incomePaise: Paise
  expensesPaise: Paise
  familySupportPaise: Paise
  personalSpendingPaise: Paise
  savingsPaise: Paise
  savingsRatePct: number
  incomeBySource: Record<string, Paise>
  expensesByCategory: Record<string, Paise>
  familyByRecipient: Record<string, Paise>
}

export type BudgetLevel = 'ok' | 'warn70' | 'warn90' | 'over'

export interface BudgetStatus {
  budgetPaise: Paise
  spentPaise: Paise
  remainingPaise: Paise
  utilizationPct: number
  level: BudgetLevel
}

export type BonusStatus = 'expected' | 'received' | 'cancelled'

export interface Bonus {
  id: string
  type: string
  expectedPaise: Paise
  actualPaise?: Paise | null
  status: BonusStatus
}
