import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Button, Field, Notice, Spinner } from '../components/ui'

export default function Login() {
  const { session, profile, loading, signIn, authError } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (loading) return <Spinner full />
  if (session && profile) return <Navigate to={location.state?.from?.pathname || '/'} replace />

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const { error } = await signIn(email.trim(), password)
    setBusy(false)
    if (error) setError(error)
    else navigate(location.state?.from?.pathname || '/', { replace: true })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="jp text-5xl font-bold text-navy">合格</p>
          <h1 className="mt-2 text-2xl font-bold text-navy">N3 GOUKAKU</h1>
          <p className="mt-1 text-sm text-navy/60">Masuk dengan akun yang diberikan admin</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 rounded-card border border-navy/10 bg-white p-6">
          {(error || authError) && <Notice tone="error">{error || authError}</Notice>}
          <Field id="email" label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field id="password" label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Memproses…' : 'Masuk'}</Button>
        </form>
      </div>
    </div>
  )
}
