'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { apiRequest, errorMessage } from '@/lib/client-api'

const links = [
  { href: '/', label: 'Resumen' },
  { href: '/inventory', label: 'Inventario' },
  { href: '/sales/new', label: 'Nueva venta' },
  { href: '/sales', label: 'Historial de ventas' },
  { href: '/accounts', label: 'Control de cuentas' },
]

export function OperationsShell({ children, isSuperAdmin, canManage }: { children: React.ReactNode; isSuperAdmin: boolean; canManage: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const [logoutError, setLogoutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)

  async function logout() {
    setSigningOut(true)
    setLogoutError('')
    try {
      await apiRequest('/api/auth/logout', {})
      router.replace('/auth/login')
      router.refresh()
    } catch (error) {
      setLogoutError(errorMessage(error))
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-sm font-bold text-white">D</span>
            <span>
              <span className="block text-base font-bold tracking-tight">Distribuidora</span>
              <span className="block text-xs text-slate-500">Panel de operaciones</span>
            </span>
          </Link>
          <nav aria-label="Navegación principal" className="flex flex-wrap gap-1">
            {links.filter((link) => canManage || link.href === '/inventory').map((link) => (
              <Link key={link.href} href={link.href} aria-current={pathname === link.href ? 'page' : undefined}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${pathname === link.href ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
                {link.label}
              </Link>
            ))}
            {isSuperAdmin && <Link href="/admin" aria-current={pathname === '/admin' ? 'page' : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${pathname === '/admin' ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>Soporte de plataforma</Link>}
            <Link href="/password" aria-current={pathname === '/password' ? 'page' : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${pathname === '/password' ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>Mi contraseña</Link>
            <button type="button" onClick={logout} disabled={signingOut}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50">
              {signingOut ? 'Cerrando...' : 'Cerrar sesión'}
            </button>
          </nav>
        </div>
        {logoutError && <p role="alert" className="mx-auto max-w-7xl px-4 pb-3 text-sm text-red-700 sm:px-6 lg:px-8">{logoutError}</p>}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">{children}</main>
    </div>
  )
}
