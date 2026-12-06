'use client'

import { useEffect, useState } from 'react'
import { compareSummaries, formatINR, monthRange, previousMonthRange, summarize, totalBalance, type Paise } from '@/lib/finance'
import { fetchAccountsWithBalances, fetchTxns } from '@/lib/data'

interface View {
  income: Paise
  expenses: Paise
  family: Paise
  personal: Paise
  savings: Paise
  rate: number
  balance: Paise
  change: ReturnType<typeof compareSummaries>
}

function Delta({ value, goodWhenUp }: { value: number | null; goodWhenUp: boolean }) {
  if (value === null) return <span className="text-xs text-gray-500">new vs last month</span>
  const good = goodWhenUp ? value >= 0 : value <= 0
  return <span className={`text-xs ${good ? 'text-gain' : 'text-loss'}`}>{value >= 0 ? '▲' : '▼'} {Math.abs(value)}% vs last month</span>
}

export default function OverviewPage() {
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const now = new Date()
    const y = now.getFullYear()
    const m = now.getMonth() + 1
    const cur = monthRange(y, m)
    const prev = previousMonthRange(y, m)
    Promise.all([fetchTxns(prev.from, cur.to), fetchAccountsWithBalances(), fetchTxns('1970-01-01', '2999-12-31')])
      .then(([recent, accounts, all]) => {
        const s = summarize(recent, cur)
        const p = summarize(recent, prev)
        const balance = totalBalance(
          accounts.map((a) => ({ id: a.id, openingBalancePaise: a.opening_balance_paise, isLiability: a.is_liability })),
          all,
        )
        setView({
          income: s.incomePaise,
          expenses: s.expensesPaise,
          family: s.familySupportPaise,
          personal: s.personalSpendingPaise,
          savings: s.savingsPaise,
          rate: s.savingsRatePct,
          balance,
          change: compareSummaries(s, p),
        })
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  if (error) return <div className="text-loss">{error}</div>
  if (!view) return <div className="text-sm text-gray-400">Loading…</div>

  const cards = [
    { label: 'Total income', value: formatINR(view.income), delta: view.change.incomePct, up: true },
    { label: 'Total expenses', value: formatINR(view.expenses), delta: view.change.expensesPct, up: false },
    { label: 'Family support', value: formatINR(view.family), delta: view.change.familySupportPct, up: false },
    { label: 'Personal spending', value: formatINR(view.personal), delta: view.change.personalSpendingPct, up: false },
    { label: 'Savings this month', value: formatINR(view.savings), delta: view.change.savingsPct, up: true },
    { label: 'Savings rate', value: `${view.rate}%`, delta: undefined, up: true },
    { label: 'Available balance', value: formatINR(view.balance), delta: undefined, up: true },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Overview</h1>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card">
            <div className="text-xs uppercase tracking-wide text-gray-400">{c.label}</div>
            <div className={`mt-1 text-2xl font-semibold ${c.label === 'Available balance' && view.balance < 0 ? 'text-loss' : ''}`}>{c.value}</div>
            {c.delta !== undefined && <Delta value={c.delta} goodWhenUp={c.up} />}
          </div>
        ))}
      </div>
    </div>
  )
}
