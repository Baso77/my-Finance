'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { formatINR, toPaise } from '@/lib/finance'
import { fetchAccountsWithBalances } from '@/lib/data'
import { supabase } from '@/lib/supabase'

const TYPES = [
  ['primary_bank', 'Primary bank'],
  ['secondary_bank', 'Secondary bank'],
  ['savings', 'Savings account'],
  ['cash', 'Cash wallet'],
  ['upi', 'UPI-linked'],
  ['other', 'Other'],
] as const

type Row = Awaited<ReturnType<typeof fetchAccountsWithBalances>>[number]

export default function AccountsPage() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [name, setName] = useState('')
  const [type, setType] = useState<string>('primary_bank')
  const [opening, setOpening] = useState('0')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    fetchAccountsWithBalances().then(setRows).catch((e: Error) => setError(e.message))
  }, [])

  useEffect(load, [load])

  async function add(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { data } = await supabase.auth.getUser()
      if (!data.user) throw new Error('Not signed in')
      const { error: err } = await supabase.from('accounts').insert({
        user_id: data.user.id,
        name: name.trim(),
        type,
        opening_balance_paise: toPaise(opening || '0'),
      })
      if (err) throw err
      setName('')
      setOpening('0')
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add account')
    }
    setBusy(false)
  }

  async function remove(row: Row) {
    if (!confirm(`Delete "${row.name}"? This only works if it has no transactions.`)) return
    const { error: err } = await supabase.from('accounts').delete().eq('id', row.id)
    if (err) setError(err.message.includes('foreign key') ? 'This account has transactions and cannot be deleted.' : err.message)
    else load()
  }

  const total = (rows ?? []).filter((r) => !r.is_liability).reduce((s, r) => s + r.balancePaise, 0)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-semibold">Accounts</h1>
        <div className="text-right">
          <div className="text-xs uppercase text-gray-400">Total balance</div>
          <div className={`text-xl font-semibold ${total < 0 ? 'text-loss' : 'text-gain'}`}>{formatINR(total)}</div>
        </div>
      </div>

      {error && <div className="text-sm text-loss">{error}</div>}

      <form onSubmit={add} className="card grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <input className="input" required placeholder="Account name" value={name} onChange={(e) => setName(e.target.value)} />
        <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input className="input sm:w-36" inputMode="decimal" placeholder="Opening ₹" value={opening} onChange={(e) => setOpening(e.target.value)} />
        <button className="btn" disabled={busy}>Add</button>
      </form>

      {rows === null ? (
        <div className="text-sm text-gray-400">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="card text-sm text-gray-400">No accounts yet. Add your bank accounts and cash wallet above, with today's balance as the opening balance.</div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id} className="card flex items-center justify-between">
              <div>
                <div className="font-medium">{r.name}</div>
                <div className="text-xs text-gray-400">{TYPES.find(([v]) => v === r.type)?.[1] ?? r.type}</div>
              </div>
              <div className="flex items-center gap-3">
                <div className={`font-semibold ${r.balancePaise < 0 ? 'text-loss' : ''}`}>{formatINR(r.balancePaise)}</div>
                <button aria-label="Delete account" className="text-gray-500 hover:text-loss" onClick={() => remove(r)}>
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
