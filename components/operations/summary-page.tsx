'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { apiRequest, errorMessage, formatAmount, type Summary } from '@/lib/client-api'
import { Notice, PageHeading, primaryButton, secondaryButton } from './ui'

export function SummaryPage() {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    const params = new URLSearchParams({ start: start.toISOString(), end: now.toISOString() })
    apiRequest<Summary>(`/api/summary?${params}`).then(setSummary).catch((err: unknown) => setError(errorMessage(err)))
  }, [])

  const cards = summary && [
    { title: 'Ventas del mes', value: formatAmount(summary.salesTotal), description: 'Ventas registradas este mes', href: '/sales', action: 'Ver ventas' },
    { title: 'Total cobrado', value: formatAmount(summary.collectedTotal), description: 'Pagos recibidos este mes', href: '/accounts', action: 'Ver cuentas' },
    { title: 'Cartera pendiente', value: formatAmount(summary.pendingTotal), description: 'Saldo actual de todas las ventas', href: '/accounts', action: 'Gestionar cobros' },
    { title: 'Productos agotados', value: String(summary.outOfStock), description: 'Stock igual o inferior a cero', href: '/inventory', action: 'Revisar inventario' },
  ]

  return (
    <>
      <PageHeading eyebrow="Panel de operaciones" title="Resumen principal"
        description="Una vista rápida de las ventas, los cobros y el inventario."
        actions={<><Link href="/inventory" className={secondaryButton}>Ver inventario</Link><Link href="/sales/new" className={primaryButton}>+ Nueva venta</Link></>} />
      {error && <Notice message={error} />}
      {!cards ? <p className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-600">{error ? 'No se pudo cargar el resumen.' : 'Cargando resumen...'}</p> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => <section key={card.title} className="flex min-h-44 flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-600">{card.title}</h2>
            <p className="mt-4 text-3xl font-bold tracking-tight text-slate-900">{card.value}</p>
            <p className="mt-2 text-sm text-slate-600">{card.description}</p>
            <Link href={card.href} className="mt-auto pt-5 text-sm font-semibold text-blue-700 hover:text-blue-900">{card.action} →</Link>
          </section>)}
        </div>
      )}
      <p className="mt-5 text-sm text-slate-600">Ventas y cobros: desde el inicio del mes hasta ahora, según la hora local de este dispositivo. Las ventas canceladas quedan excluidas.</p>
    </>
  )
}
