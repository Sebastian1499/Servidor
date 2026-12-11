'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { apiRequest, errorMessage } from '@/lib/client-api'
import { inputClass, labelClass, Notice, primaryButton, secondaryButton } from '@/components/operations/ui'

export function RegistrationPage({ initialSetup }: { initialSetup: boolean }) {
  const [available, setAvailable] = useState<boolean | null>(initialSetup ? null : true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (initialSetup) {
      apiRequest<{ available: boolean }>('/api/auth/setup')
        .then((result) => setAvailable(result.available))
        .catch((err: unknown) => { setError(errorMessage(err)); setAvailable(false) })
    }
  }, [initialSetup])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    if (fields.get('password') !== fields.get('confirmPassword')) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await apiRequest(initialSetup ? '/api/auth/setup' : '/api/auth/register', {
        distributorName: fields.get('distributorName'), name: fields.get('name'), email: fields.get('email'),
        password: fields.get('password'), confirmPassword: fields.get('confirmPassword'),
      })
      form.reset()
      setSuccess(true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-700 text-lg font-bold text-white">D</div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">{initialSetup ? 'Crear superadministrador' : 'Registrar distribuidora'}</h1>
          <p className="mt-2 text-sm text-slate-600">{initialSetup ? 'Crea la cuenta principal de la plataforma y tu distribuidora.' : 'Crea una distribuidora independiente y su cuenta administradora.'}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {error && <Notice message={error} />}
          {success ? <><Notice kind="success" message="Cuenta creada correctamente. Ya puedes iniciar sesión." /><Link href="/auth/login" className={`${primaryButton} w-full`}>Ir a iniciar sesión</Link></> :
            available === null ? <p className="text-sm text-slate-600">Comprobando configuración inicial...</p> :
            !available ? <><p className="mb-5 text-sm text-slate-700">La configuración web inicial no está disponible. Si ya creaste la cuenta, inicia sesión; en producción usa la configuración local por terminal.</p><Link href="/auth/login" className={secondaryButton}>Volver</Link></> :
            <form onSubmit={submit} className="space-y-4">
              <label className={labelClass}>Nombre de la distribuidora<input name="distributorName" className={inputClass} required minLength={2} maxLength={255} disabled={saving} /></label>
              <label className={labelClass}>Tu nombre<input name="name" className={inputClass} required minLength={2} maxLength={255} autoComplete="name" disabled={saving} /></label>
              <label className={labelClass}>Correo electrónico<input name="email" type="email" className={inputClass} required maxLength={255} autoComplete="email" disabled={saving} /></label>
              <label className={labelClass}>Contraseña<input name="password" type="password" className={inputClass} required minLength={12} autoComplete="new-password" disabled={saving} /></label>
              <label className={labelClass}>Confirmar contraseña<input name="confirmPassword" type="password" className={inputClass} required minLength={12} autoComplete="new-password" disabled={saving} /></label>
              <p className="text-xs text-slate-600">Usa al menos 12 caracteres y máximo 72 bytes.</p>
              <button className={`${primaryButton} w-full`} disabled={saving}>{saving ? 'Creando cuenta...' : initialSetup ? 'Crear superadministrador' : 'Crear distribuidora'}</button>
            </form>}
        </div>
        {!success && <p className="mt-5 text-center text-sm"><Link href="/auth/login" className="font-semibold text-blue-700 hover:text-blue-900">Volver a iniciar sesión</Link></p>}
      </div>
    </main>
  )
}
