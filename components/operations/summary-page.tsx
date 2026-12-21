'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { apiRequest, errorMessage, formatAmount, type ProfitSaleRecord, type Summary } from '@/lib/client-api'
import { formatMonthlyTotal, groupMonthlySales, monthlySalesRows, yearPeriod } from '@/lib/monthly-sales'
import { Notice, PageHeading, primaryButton, secondaryButton, tableCell, tableHeading } from './ui'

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
    { title: 'Ganancia bruta total', value: formatAmount(summary.profitTotal), description: summary.profitEstimated ? 'Todas las ventas; incluye costos estimados' : 'Todas las ventas registradas', href: '/sales', action: 'Ver ventas' },
    { title: 'Inventario al costo', value: formatAmount(summary.inventoryValue), description: 'Stock actual multiplicado por el costo de compra', href: '/inventory', action: 'Ver inventario' },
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
      <p className="mt-5 text-sm text-slate-600">Ventas y cobros: desde el inicio del mes hasta ahora, según la hora local de este dispositivo. La ganancia bruta no descuenta gastos. Las ventas canceladas quedan excluidas.</p>
      <MonthlySales />
    </>
  )
}

function MonthlySales() {
  const [currentYear, setCurrentYear] = useState<number | null>(null)
  const [year, setYear] = useState<number | null>(null)
  const [sales, setSales] = useState<ProfitSaleRecord[] | null>(null)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState<number | null>(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    const current = new Date().getFullYear()
    setCurrentYear(current)
    setYear(current)
  }, [])

  useEffect(() => {
    if (year === null) return
    let active = true
    setSales(null)
    setError('')
    const params = new URLSearchParams(yearPeriod(year))
    apiRequest<ProfitSaleRecord[]>(`/api/reports/sales?${params}`)
      .then((data) => { if (active) setSales(data) })
      .catch((err: unknown) => { if (active) setError(errorMessage(err)) })
    return () => { active = false }
  }, [year, refresh])

  async function download(month: number, records: ProfitSaleRecord[]) {
    if (year === null) return
    setError('')
    setDownloading(month)
    try {
      const { default: writeExcelFile } = await import('write-excel-file/universal-single-thread')
      const blob = await writeExcelFile(monthlySalesRows(records), { sheet: 'Ventas' }).toBlob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `ventas-${year}-${String(month + 1).padStart(2, '0')}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setError(`No se pudo generar el archivo Excel: ${errorMessage(err)}`)
    } finally {
      setDownloading(null)
    }
  }

  const months = sales && year !== null ? groupMonthlySales(sales, year) : null
  const lastMonth = year === currentYear ? new Date().getMonth() : 11

  return (
    <section className="mt-8 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="monthly-sales-title">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-5 py-5">
        <div>
          <h2 id="monthly-sales-title" className="font-semibold">Ventas por mes</h2>
          <p className="mt-1 text-sm text-slate-500">Consulta los meses anteriores y descarga el detalle de cada venta en Excel.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={secondaryButton} disabled={year === null || year <= 1900 || downloading !== null} onClick={() => setYear((value) => value === null ? null : value - 1)} aria-label="Año anterior">←</button>
          <span className="min-w-12 text-center font-semibold">{year ?? '...'}</span>
          <button type="button" className={secondaryButton} disabled={year === null || currentYear === null || year >= currentYear || downloading !== null} onClick={() => setYear((value) => value === null ? null : value + 1)} aria-label="Año siguiente">→</button>
          <button type="button" className={secondaryButton} disabled={year === null || downloading !== null} onClick={() => setRefresh((value) => value + 1)}>Actualizar</button>
        </div>
      </div>
      <p className="px-5 pt-4 text-sm text-slate-600">Meses según la fecha y zona horaria de este dispositivo. Las ventas canceladas se excluyen. Las ganancias antiguas estimadas usan el costo actual y pueden cambiar. El Excel muestra abono y saldo actuales, no un cierre histórico.</p>
      {error && <div className="px-5 pt-4"><Notice message={error} /></div>}
      {!months || year === null ? <p className="px-5 py-8 text-sm text-slate-600">{error ? 'No se pudieron cargar las ventas mensuales.' : 'Cargando ventas mensuales...'}</p> : (
        <div className="overflow-x-auto"><table className="w-full">
          <thead className="bg-slate-50"><tr>{['Mes', 'Ventas registradas', 'Total vendido', 'Ganancia bruta', 'Descarga'].map((heading) => <th key={heading} scope="col" className={tableHeading}>{heading}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {months.slice(0, lastMonth + 1).map((month, index) => ({ ...month, index })).reverse().map((month) => {
              const label = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(new Date(year, month.index, 1))
              return <tr key={month.index}>
                <td className={`${tableCell} font-semibold capitalize`}>Ventas de {label}</td>
                <td className={tableCell}>{month.sales.length}</td>
                <td className={`${tableCell} font-medium`}>{formatMonthlyTotal(month.total)}</td>
                <td className={tableCell}>{formatMonthlyTotal(month.profit)}{month.estimated && <span className="ml-1 text-xs text-amber-700">(incluye estimadas)</span>}</td>
                <td className={tableCell}><button type="button" className={secondaryButton} disabled={downloading !== null} onClick={() => download(month.index, month.sales)} aria-label={`Descargar Excel de ventas de ${label}`}>{downloading === month.index ? 'Preparando...' : 'Descargar Excel'}</button></td>
              </tr>
            })}
          </tbody>
        </table></div>
      )}
    </section>
  )
}
