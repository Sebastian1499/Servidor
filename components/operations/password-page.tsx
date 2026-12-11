'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { apiRequest, errorMessage } from '@/lib/client-api'
import { inputClass, labelClass, Notice, PageHeading, primaryButton } from './ui'

export function PasswordPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (fields.get('newPassword') !== fields.get('confirmPassword')) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await apiRequest('/api/auth/change-password', {
        currentPassword: fields.get('currentPassword'), newPassword: fields.get('newPassword'),
        confirmPassword: fields.get('confirmPassword'),
      })
      router.replace('/auth/login')
      router.refresh()
    } catch (err) {
      setError(errorMessage(err))
      setSaving(false)
    }
  }

  return <>
    <PageHeading eyebrow="Mi cuenta" title="Cambiar contraseña" description="Al cambiarla se cerrarán todas tus sesiones." />
    <div className="max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      {error && <Notice message={error} />}
      <form onSubmit={submit} className="space-y-4">
        <label className={labelClass}>Contraseña actual<input name="currentPassword" type="password" autoComplete="current-password" className={inputClass} required disabled={saving} /></label>
        <label className={labelClass}>Nueva contraseña<input name="newPassword" type="password" autoComplete="new-password" className={inputClass} minLength={12} required disabled={saving} /></label>
        <label className={labelClass}>Confirmar contraseña<input name="confirmPassword" type="password" autoComplete="new-password" className={inputClass} minLength={12} required disabled={saving} /></label>
        <p className="text-sm text-slate-600">Mínimo 12 caracteres y máximo 72 bytes.</p>
        <button type="submit" className={primaryButton} disabled={saving}>{saving ? 'Guardando...' : 'Cambiar contraseña'}</button>
      </form>
    </div>
  </>
}
