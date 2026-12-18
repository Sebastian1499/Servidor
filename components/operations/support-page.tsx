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

interface RegistrationRequest {
  id: string
  distributorName: string
  name: string
  email: string
  createdAt: string
}

export function SupportPage() {
  const [distributors, setDistributors] = useState<SupportDistributor[] | null>(null)
  const [requests, setRequests] = useState<RegistrationRequest[] | null>(null)
  const [selectedUser, setSelectedUser] = useState<string | null>(null)
  const [creatingDistributor, setCreatingDistributor] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [createError, setCreateError] = useState('')
  const [success, setSuccess] = useState('')

  const load = useCallback(async () => {
    const [distributorData, requestData] = await Promise.all([
      apiRequest<SupportDistributor[]>('/api/admin'),
      apiRequest<RegistrationRequest[]>('/api/admin/requests'),
    ])
    setDistributors(distributorData)
    setRequests(requestData)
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

  function reviewRequest(request: RegistrationRequest, approve: boolean) {
    const question = approve
      ? `¿Aprobar ${request.distributorName}? El correo no está verificado; confirma la identidad por otro medio.`
      : `¿Rechazar la solicitud de ${request.distributorName}?`
    if (!window.confirm(question)) return
    void perform(
      { action: approve ? 'approveRegistration' : 'rejectRegistration', requestId: request.id },
      approve ? 'Solicitud aprobada. Avisa al gerente por un medio seguro; no se envía correo automático.' : 'Solicitud rechazada.',
    )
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

  async function createUser(event: FormEvent<HTMLFormElement>, distributor: SupportDistributor) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    setCreateError('')
    if (fields.get('password') !== fields.get('confirmation')) {
      setCreateError('Las contraseñas no coinciden.')
      return
    }
    setError('')
    setSuccess('')
    setSaving(true)
    try {
      await apiRequest('/api/admin', {
        action: 'createUser', distributorId: distributor.id, name: fields.get('name'),
        email: fields.get('email'), role: fields.get('role'), password: fields.get('password'),
      })
      form.reset()
      setCreatingDistributor(null)
      setSuccess('Usuario creado. Comparte la contraseña por un medio seguro.')
      try { await load() } catch (err) { setError(`Usuario creado, pero no se pudo actualizar la lista: ${errorMessage(err)}`) }
    } catch (err) {
      setCreateError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeading eyebrow="Superadministrador" title="Soporte de plataforma" description="Administra el acceso de distribuidoras y usuarios, sin operar sus ventas ni inventarios." />
      {error && <Notice message={error} />}
      {success && <Notice kind="success" message={success} />}
      <section className="mb-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="requests-title">
        <div className="border-b border-slate-100 px-5 py-5">
          <h2 id="requests-title" className="text-lg font-semibold">Solicitudes de registro</h2>
          <p className="mt-1 text-sm text-slate-600">Confirma la identidad por otro medio: los correos no se verifican y no se envían avisos automáticos.</p>
        </div>
        {!requests ? <EmptyState>{error ? 'No se pudieron cargar las solicitudes.' : 'Cargando solicitudes...'}</EmptyState> :
          requests.length === 0 ? <EmptyState>No hay solicitudes pendientes.</EmptyState> :
          <div className="overflow-x-auto"><table className="w-full">
            <thead className="bg-slate-50"><tr>{['Fecha', 'Distribuidora', 'Solicitante', 'Correo', 'Acciones'].map((h) => <th key={h} scope="col" className={tableHeading}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{requests.map((request) => <tr key={request.id}>
              <td className={tableCell}>{new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(new Date(request.createdAt))}</td>
              <td className={`${tableCell} font-semibold`}>{request.distributorName}</td>
              <td className={tableCell}>{request.name}</td><td className={tableCell}>{request.email}</td>
              <td className={tableCell}><div className="flex flex-wrap gap-2">
                <button type="button" className={primaryButton} disabled={saving} onClick={() => reviewRequest(request, true)} aria-label={`Aprobar ${request.distributorName}, ${request.email}`}>Aprobar</button>
                <button type="button" className={secondaryButton} disabled={saving} onClick={() => reviewRequest(request, false)} aria-label={`Rechazar ${request.distributorName}, ${request.email}`}>Rechazar</button>
              </div></td>
            </tr>)}</tbody>
          </table></div>}
      </section>
      {!distributors ? <div className="rounded-xl border border-slate-200 bg-white"><EmptyState>{error ? 'No se pudo cargar el panel.' : 'Cargando distribuidoras...'}</EmptyState></div> :
        distributors.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white"><EmptyState>No hay distribuidoras registradas.</EmptyState></div> :
        <div className="space-y-5">{distributors.map((distributor) => {
          const protectedDistributor = distributor.users.some((user) => user.isSuperAdmin)
          return <section key={distributor.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5">
              <div><h2 className="text-lg font-semibold">{distributor.name}</h2><p className="mt-1 text-sm text-slate-600">{distributor.active ? 'Activa' : 'Suspendida'} · {distributor.users.length} {distributor.users.length === 1 ? 'usuario' : 'usuarios'}</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={primaryButton} disabled={saving || !distributor.active} onClick={() => { setCreatingDistributor(distributor.id); setCreateError('') }} aria-label={`Añadir usuario a ${distributor.name}`}>+ Añadir usuario</button>
                {protectedDistributor ? <span className="text-sm text-slate-600">Cuenta principal protegida</span> : <button type="button" className={secondaryButton} disabled={saving} onClick={() => toggleDistributor(distributor)} aria-label={`${distributor.active ? 'Suspender' : 'Reactivar'} ${distributor.name}`}>{distributor.active ? 'Suspender distribuidora' : 'Reactivar distribuidora'}</button>}
              </div>
            </div>
            {creatingDistributor === distributor.id && <form onSubmit={(event) => createUser(event, distributor)} className="border-b border-slate-100 bg-blue-50 px-5 py-5">
              <h3 className="font-semibold">Añadir usuario a {distributor.name}</h3>
              <p className="mt-1 text-sm text-slate-600">Gerente: operaciones de su distribuidora. Vendedor: solo consulta de inventario.</p>
              {createError && <div className="mt-4"><Notice message={createError} /></div>}
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className={labelClass}>Nombre<input name="name" className={inputClass} required minLength={2} maxLength={255} disabled={saving} /></label>
                <label className={labelClass}>Correo electrónico<input name="email" type="email" className={inputClass} required maxLength={255} autoComplete="off" disabled={saving} /></label>
                <label className={labelClass}>Rol<select name="role" className={inputClass} defaultValue="STAFF" disabled={saving}><option value="STAFF">Vendedor · consulta inventario</option><option value="MANAGER">Gerente · operaciones</option></select></label>
                <label className={labelClass}>Contraseña inicial<input name="password" type="password" className={inputClass} required minLength={12} autoComplete="new-password" disabled={saving} /></label>
                <label className={labelClass}>Confirmar contraseña<input name="confirmation" type="password" className={inputClass} required minLength={12} autoComplete="new-password" disabled={saving} /></label>
              </div>
              <p className="mt-2 text-xs text-slate-600">Mínimo 12 caracteres y máximo 72 bytes. Comparte la contraseña por un medio seguro.</p>
              <div className="mt-4 flex flex-wrap gap-2"><button type="submit" className={primaryButton} disabled={saving}>{saving ? 'Guardando...' : 'Crear usuario'}</button><button type="button" className={secondaryButton} disabled={saving} onClick={() => { setCreatingDistributor(null); setCreateError('') }}>Cancelar</button></div>
            </form>}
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
  const role = user.isSuperAdmin ? 'Superadministrador' : user.role === 'STAFF' ? 'Vendedor' : 'Gerente'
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
