'use client'

import Link from 'next/link'
import Decimal from 'decimal.js'
import { useEffect, useState } from 'react'
import { apiRequest, errorMessage, formatAmount, type ProfitSaleRecord, type SaleRecord } from '@/lib/client-api'
import { formatMonthlyTotal } from '@/lib/monthly-sales'
import { saleProfit } from '@/lib/profit'
import { EmptyState, Notice, PageHeading, primaryButton, tableCell, tableHeading } from './ui'

const statuses: Record<SaleRecord['status'], { label: string; className: string }> = {
  PAID: { label: 'Pagada', className: 'bg-emerald-50 text-emerald-700' },
  PARTIAL: { label: 'Pago parcial', className: 'bg-blue-50 text-blue-700' },
  CREDIT: { label: 'A crédito', className: 'bg-amber-50 text-amber-700' },
  PENDING: { label: 'Pendiente', className: 'bg-slate-100 text-slate-700' },
  CANCELLED: { label: 'Cancelada', className: 'bg-red-50 text-red-700' },
}

export function SalesPage() {
  const [sales, setSales] = useState<ProfitSaleRecord[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    apiRequest<ProfitSaleRecord[]>('/api/sales').then(setSales).catch((err: unknown) => setError(errorMessage(err)))
  }, [])

  return (
    <>
      <PageHeading eyebrow="Ventas" title="Historial de ventas" description="Consulta los pagos y saldos de las ventas registradas."
        actions={<Link href="/sales/new" className={primaryButton}>+ Nueva venta</Link>} />
      {error && <Notice message={error} />}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="sales-title">
        <div className="border-b border-slate-100 px-5 py-5"><h2 id="sales-title" className="font-semibold">Ventas registradas</h2><p className="mt-1 text-sm text-slate-500">Las más recientes aparecen primero. La ganancia bruta no descuenta gastos; las estimadas usan el costo actual y pueden cambiar.</p></div>
        {!sales ? <EmptyState>{error ? 'No se pudo cargar el historial.' : 'Cargando ventas...'}</EmptyState> : sales.length === 0 ? <EmptyState>Aún no hay ventas registradas.</EmptyState> : (
          <div className="overflow-x-auto"><table className="w-full">
            <thead className="bg-slate-50"><tr>{['Fecha', 'Venta', 'Cliente', 'Total', 'Abonado', 'Saldo pendiente', 'Ganancia bruta', 'Estado'].map((h) => <th key={h} scope="col" className={tableHeading}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{sales.map((sale) => <tr key={sale.id}>
              <td className={tableCell}>{new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(sale.createdAt))}</td>
              <td className={`${tableCell} font-mono text-xs`} title={sale.id}>{sale.id.slice(-8)}</td>
              <td className={`${tableCell} font-semibold text-slate-900`}>{sale.customer?.businessName ?? 'Consumidor final'}</td>
              <td className={tableCell}>{formatAmount(sale.totalAmount)}</td><td className={tableCell}>{formatAmount(sale.paidAmount)}</td>
              <td className={`${tableCell} font-medium`}>{formatAmount(new Decimal(sale.totalAmount).minus(sale.paidAmount).toNumber())}</td>
              <td className={tableCell}>{sale.status === 'CANCELLED' ? '—' : <>{formatMonthlyTotal(saleProfit(sale.items).total)}{saleProfit(sale.items).estimated && <span className="ml-1 text-xs text-amber-700">(estimada)</span>}</>}</td>
              <td className={tableCell}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statuses[sale.status].className}`}>{statuses[sale.status].label}</span></td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>
    </>
  )
}
