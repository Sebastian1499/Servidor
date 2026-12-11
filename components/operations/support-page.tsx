'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiRequest, errorMessage } from '@/lib/client-api'
import { EmptyState, inputClass, labelClass, Notice, PageHeading, primaryButton, secondaryButton, tableCell, tableHeading } from './ui'

interface SupportUser {
  id: string
  name: string
  email: string
  role: 'ADMIN' | 'MANAGER' | 'STAFF'
  active: boolean
  isSuperAdmin: boolean
}

interface SupportDistributor {
  id: string
  name: string
  active: boolean
  users: SupportUser[]
}

export function SupportPage() {
  const [distributors, setDistributors] = useState<SupportDistributor[] | null>(null)
  const [selectedUser, setSelectedUser] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')

  const load = useCallback(async () => {
    setDistributors(await apiRequest<SupportDistributor[]>('/api/admin'))
  }, [])

  useEffect(() => {
    load().catch((err: unknown) => setError(errorMessage(err)))
  }, [load])

  async function perform(body: object, message: string, passwordForm = false) {
    setError('')
    setFormError('')
    setSuccess('')
    setSaving(true)
    try {
      await apiRequest('/api/admin', body)
      setSelectedUser(null)
      setSuccess(message)
      try { await load() } catch (err) { setError(`Cambio guardado, pero no se pudo actualizar la lista: ${errorMessage(err)}`) }
    } catch (err) {
      if (passwordForm) setFormError(errorMessage(err))
      else setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  function toggleDistributor(distributor: SupportDistributor) {
    const active = !distributor.active
    if (!window.confirm(`${active ? '¿Reactivar' : '¿Suspender'} el acceso de ${distributor.name}?${active ? '' : ' Se cerrarán las sesiones de sus usuarios.'}`)) return
    void perform({ action: 'distributor', distributorId: distributor.id, active }, active ? 'Distribuidora reactivada.' : 'Distribuidora suspendida y sesiones revocadas.')
  }

  function toggleUser(distributor: SupportDistributor, user: SupportUser) {
    const active = !user.active
    if (!window.confirm(`${active ? '¿Activar' : '¿Desactivar'} a ${user.name}?${active ? '' : ' Se cerrará su sesión.'}`)) return
    void perform({ action: 'user', distributorId: distributor.id, userId: user.id, active }, active ? 'Usuario activado.' : 'Usuario desactivado y sesión revocada.')
  }

  function resetPassword(event: FormEvent<HTMLFormElement>, distributor: SupportDistributor, user: SupportUser) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    if (fields.get('password') !== fields.get('confirmation')) {
      setFormError('Las contraseñas no coinciden.')
      return
    }
    if (!window.confirm(`¿Restablecer la contraseña de ${user.name}? Se cerrará su sesión.`)) return
    void perform({ action: 'password', distributorId: distributor.id, userId: user.id, password: fields.get('password') }, 'Contraseña restablecida y sesión revocada. Comunícala por un medio seguro.', true)
  }

  return (
    <>
      <PageHeading eyebrow="Superadministrador" title="Soporte de plataforma" description="Administra el acceso de distribuidoras y usuarios, sin operar sus ventas ni inventarios." />
      {error && <Notice message={error} />}
      {success && <Notice kind="success" message={success} />}
      {!distributors ? <div className="rounded-xl border border-slate-200 bg-white"><EmptyState>{error ? 'No se pudo cargar el panel.' : 'Cargando distribuidoras...'}</EmptyState></div> :
        distributors.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white"><EmptyState>No hay distribuidoras registradas.</EmptyState></div> :
        <div className="space-y-5">{distributors.map((distributor) => {
          const protectedDistributor = distributor.users.some((user) => user.isSuperAdmin)
          return <section key={distributor.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5">
              <div><h2 className="text-lg font-semibold">{distributor.name}</h2><p className="mt-1 text-sm text-slate-600">{distributor.active ? 'Activa' : 'Suspendida'} · {distributor.users.length} {distributor.users.length === 1 ? 'usuario' : 'usuarios'}</p></div>
              {protectedDistributor ? <span className="text-sm text-slate-600">Cuenta principal protegida</span> : <button type="button" className={secondaryButton} disabled={saving} onClick={() => toggleDistributor(distributor)} aria-label={`${distributor.active ? 'Suspender' : 'Reactivar'} ${distributor.name}`}>{distributor.active ? 'Suspender distribuidora' : 'Reactivar distribuidora'}</button>}
            </div>
            <div className="overflow-x-auto"><table className="w-full">
              <thead className="bg-slate-50"><tr>{['Usuario', 'Correo', 'Rol', 'Estado', 'Acciones'].map((h) => <th key={h} scope="col" className={tableHeading}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{distributor.users.map((user) => <UserRows key={user.id} user={user} distributor={distributor} selected={selectedUser === user.id} saving={saving} formError={formError}
                onToggle={() => toggleUser(distributor, user)} onChoose={() => { setSelectedUser(user.id); setFormError('') }}
                onCancel={() => { setSelectedUser(null); setFormError('') }} onReset={(event) => resetPassword(event, distributor, user)} />)}</tbody>
            </table></div>
          </section>
        })}</div>}
    </>
  )
}

function UserRows({ user, distributor, selected, saving, formError, onToggle, onChoose, onCancel, onReset }: {
  user: SupportUser; distributor: SupportDistributor; selected: boolean; saving: boolean; formError: string
  onToggle: () => void; onChoose: () => void; onCancel: () => void; onReset: (event: FormEvent<HTMLFormElement>) => void
}) {
  const role = user.isSuperAdmin ? 'Superadministrador' : user.role === 'ADMIN' ? 'Administrador' : user.role === 'MANAGER' ? 'Gerente' : 'Personal'
  return <>
    <tr>
      <td className={`${tableCell} font-semibold text-slate-900`}>{user.name}</td><td className={tableCell}>{user.email}</td>
      <td className={tableCell}>{role}</td><td className={tableCell}>{!distributor.active ? 'Distribuidora suspendida' : user.active ? 'Activo' : 'Inactivo'}</td>
      <td className={tableCell}>{user.isSuperAdmin ? <span className="text-slate-500">Cuenta protegida</span> : <div className="flex flex-wrap gap-2">
        <button type="button" className={secondaryButton} disabled={saving} onClick={onToggle} aria-label={`${user.active ? 'Desactivar' : 'Activar'} ${user.name}, ${user.email}`}>{user.active ? 'Desactivar' : 'Activar'}</button>
        <button type="button" className={secondaryButton} disabled={saving} onClick={onChoose} aria-label={`Restablecer contraseña de ${user.name}, ${user.email}`}>Restablecer contraseña</button>
      </div>}</td>
    </tr>
    {selected && <tr><td colSpan={5} className="bg-blue-50 px-5 py-5">
      <form onSubmit={onReset}>
        <h3 className="font-semibold">Restablecer contraseña de {user.name}</h3>
        <p className="mt-1 text-sm text-slate-600">Se cerrarán sus sesiones. Comunica la nueva contraseña por un medio seguro.</p>
        {formError && <div className="mt-4"><Notice message={formError} /></div>}
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className={`${labelClass} w-52`}>Nueva contraseña<input name="password" type="password" autoComplete="new-password" className={inputClass} required minLength={12} disabled={saving} /></label>
          <label className={`${labelClass} w-52`}>Confirmar contraseña<input name="confirmation" type="password" autoComplete="new-password" className={inputClass} required minLength={12} disabled={saving} /></label>
          <button type="submit" className={primaryButton} disabled={saving}>{saving ? 'Guardando...' : 'Restablecer'}</button>
          <button type="button" className={secondaryButton} disabled={saving} onClick={onCancel}>Cancelar</button>
        </div>
        <p className="mt-2 text-xs text-slate-600">Mínimo 12 caracteres y máximo 72 bytes.</p>
      </form>
    </td></tr>}
  </>
}
