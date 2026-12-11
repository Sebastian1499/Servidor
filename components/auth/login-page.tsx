'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { apiRequest, errorMessage } from '@/lib/client-api'
import { inputClass, labelClass, Notice, primaryButton } from '@/components/operations/ui'

export function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [setupAvailable, setSetupAvailable] = useState(false)
  const [setupError, setSetupError] = useState('')

  useEffect(() => {
    apiRequest<{ available: boolean }>('/api/auth/setup')
      .then((result) => setSetupAvailable(result.available))
      .catch((err: unknown) => setSetupError(errorMessage(err)))
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      await apiRequest('/api/auth/login', { email, password })
      setPassword('')
      router.replace('/')
      router.refresh()
    } catch (err) {
      setError(errorMessage(err))
      setSaving(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-700 text-lg font-bold text-white">D</div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Iniciar sesión</h1>
          <p className="mt-2 text-sm text-slate-600">Accede al panel de tu distribuidora.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {error && <Notice message={error} />}
          <form onSubmit={submit} className="space-y-5">
            <label className={labelClass}>Correo electrónico<input className={inputClass} type="email" autoComplete="username" required maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} disabled={saving} /></label>
            <label className={labelClass}>Contraseña<input className={inputClass} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} disabled={saving} /></label>
            <button className={`${primaryButton} w-full`} disabled={saving}>{saving ? 'Ingresando...' : 'Entrar'}</button>
          </form>
        </div>
        <div className="mt-5 space-y-3 text-center text-sm">
          {setupError && <p role="alert" className="text-red-700">No se pudo comprobar la configuración inicial: {setupError}</p>}
          {setupAvailable && <p><Link className="font-semibold text-blue-700 hover:text-blue-900" href="/auth/setup">Crear cuenta de superadministrador</Link></p>}
          <p><Link className="font-semibold text-blue-700 hover:text-blue-900" href="/auth/register">Registrar una distribuidora</Link></p>
        </div>
      </div>
    </main>
  )
}
