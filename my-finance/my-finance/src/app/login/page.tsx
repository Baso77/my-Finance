'use client'

import { useState, type FormEvent } from 'react'
import { supabase } from '@/lib/supabase'

type Mode = 'signin' | 'signup' | 'reset'

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const redirectTo = window.location.origin + window.location.pathname.replace(/login\/?$/, '')
    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setMessage({ text: error.message, ok: false })
    } else if (mode === 'signup') {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
      if (error) setMessage({ text: error.message, ok: false })
      else if (!data.session) setMessage({ text: 'Check your email to confirm the account, then sign in.', ok: true })
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
      setMessage(error ? { text: error.message, ok: false } : { text: 'Password reset link sent to your email.', ok: true })
    }
    setBusy(false)
  }

  const title = { signin: 'Sign in', signup: 'Create account', reset: 'Reset password' }[mode]

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <div>
          <div className="text-xl font-semibold text-gain">My Finance</div>
          <div className="text-sm text-gray-400">{title}</div>
        </div>
        <input className="input" type="email" required placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== 'reset' && (
          <input className="input" type="password" required minLength={8} placeholder="Password (min 8 characters)" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        )}
        {message && <div className={`text-sm ${message.ok ? 'text-gain' : 'text-loss'}`}>{message.text}</div>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Please wait…' : title}</button>
        <div className="flex justify-between text-xs text-gray-400">
          {mode === 'signin' ? (
            <>
              <button type="button" onClick={() => setMode('signup')}>Create account</button>
              <button type="button" onClick={() => setMode('reset')}>Forgot password?</button>
            </>
          ) : (
            <button type="button" onClick={() => setMode('signin')}>Back to sign in</button>
          )}
        </div>
      </form>
    </div>
  )
}
