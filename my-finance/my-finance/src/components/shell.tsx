'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowLeftRight, BarChart3, FileDown, HandCoins, Heart, LayoutDashboard, LogOut,
  PiggyBank, Receipt, Settings, Target, Wallet, Landmark, type LucideIcon,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'

const NAV: { href: string; label: string; icon: LucideIcon; ready: boolean }[] = [
  { href: '/', label: 'Overview', icon: LayoutDashboard, ready: true },
  { href: '/transactions', label: 'Transactions', icon: ArrowLeftRight, ready: false },
  { href: '/income', label: 'Income', icon: HandCoins, ready: false },
  { href: '/expenses', label: 'Expenses', icon: Receipt, ready: false },
  { href: '/family', label: 'Family Support', icon: Heart, ready: false },
  { href: '/accounts', label: 'Accounts', icon: Landmark, ready: true },
  { href: '/savings', label: 'Savings', icon: PiggyBank, ready: false },
  { href: '/budgets', label: 'Budgets', icon: Wallet, ready: false },
  { href: '/goals', label: 'Financial Goals', icon: Target, ready: false },
  { href: '/analytics', label: 'Analytics', icon: BarChart3, ready: false },
  { href: '/reports', label: 'Reports & Exports', icon: FileDown, ready: false },
  { href: '/settings', label: 'Settings', icon: Settings, ready: false },
]

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname()
  const router = useRouter()
  const [state, setState] = useState<'loading' | 'in' | 'out'>('loading')
  const isLogin = path.startsWith('/login')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState(data.session ? 'in' : 'out'))
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setState(session ? 'in' : 'out'))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (state === 'out' && !isLogin) router.replace('/login/')
    if (state === 'in' && isLogin) router.replace('/')
  }, [state, isLogin, router])

  if (isLogin) return <>{children}</>
  if (state !== 'in') return <div className="p-8 text-sm text-gray-400">Loading…</div>

  const ready = NAV.filter((n) => n.ready)
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href))

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-64 shrink-0 border-r border-white/5 bg-navy-900 p-4 md:block">
        <div className="mb-6 px-2 text-lg font-semibold text-gain">My Finance</div>
        <nav className="space-y-1">
          {NAV.map(({ href, label, icon: Icon, ready: ok }) =>
            ok ? (
              <Link key={href} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${active(href) ? 'bg-white/10 text-white' : 'text-gray-400 hover:bg-white/5'}`}>
                <Icon size={18} /> {label}
              </Link>
            ) : (
              <div key={href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-gray-600">
                <Icon size={18} /> {label}
              </div>
            ),
          )}
        </nav>
        <button className="btn-ghost mt-6 flex w-full items-center gap-2" onClick={() => supabase.auth.signOut()}>
          <LogOut size={16} /> Sign out
        </button>
      </aside>
      <main className="min-w-0 flex-1 p-4 pb-24 md:p-8 md:pb-8">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 flex justify-around border-t border-white/5 bg-navy-900/95 p-2 backdrop-blur md:hidden">
        {ready.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={`flex flex-col items-center gap-1 px-4 py-1 text-xs ${active(href) ? 'text-gain' : 'text-gray-400'}`}>
            <Icon size={20} /> {label}
          </Link>
        ))}
        <button className="flex flex-col items-center gap-1 px-4 py-1 text-xs text-gray-400" onClick={() => supabase.auth.signOut()}>
          <LogOut size={20} /> Sign out
        </button>
      </nav>
    </div>
  )
}
