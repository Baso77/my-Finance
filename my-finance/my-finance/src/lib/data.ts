import { supabase } from './supabase'
import type { Account, Txn, TxnKind } from './finance'

interface TxnRow {
  id: string
  account_id: string
  kind: TxnKind
  amount_paise: number
  occurred_on: string
  category_id: string | null
  merchant_id: string | null
  recipient_id: string | null
  refund_of: string | null
  income_source: string | null
}

export interface AccountRow {
  id: string
  name: string
  type: string
  opening_balance_paise: number
  is_liability: boolean
}

export async function fetchTxns(from: string, to: string): Promise<Txn[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('id,account_id,kind,amount_paise,occurred_on,category_id,merchant_id,recipient_id,refund_of,income_source')
    .gte('occurred_on', from)
    .lte('occurred_on', to)
  if (error) throw error
  return (data as TxnRow[]).map((r) => ({
    id: r.id,
    accountId: r.account_id,
    kind: r.kind,
    amountPaise: r.amount_paise,
    occurredOn: r.occurred_on,
    categoryId: r.category_id,
    merchantId: r.merchant_id,
    recipientId: r.recipient_id,
    refundOf: r.refund_of,
    incomeSource: r.income_source,
  }))
}

export async function fetchAccountsWithBalances() {
  const [accounts, balances] = await Promise.all([
    supabase.from('accounts').select('id,name,type,opening_balance_paise,is_liability').order('created_at'),
    supabase.from('account_balances').select('account_id,balance_paise'),
  ])
  if (accounts.error) throw accounts.error
  if (balances.error) throw balances.error
  const map = new Map((balances.data as { account_id: string; balance_paise: number }[]).map((b) => [b.account_id, b.balance_paise]))
  return (accounts.data as AccountRow[]).map((a) => ({ ...a, balancePaise: map.get(a.id) ?? a.opening_balance_paise }))
}

export type { Account }
