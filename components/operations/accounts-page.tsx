'use client'

import Decimal from 'decimal.js'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiRequest, errorMessage, formatAmount, type OutstandingSale, type PaymentResult } from '@/lib/client-api'
import { EmptyState, inputClass, labelClass, Notice, PageHeading, primaryButton, secondaryButton, tableCell, tableHeading } from './ui'

export function AccountsPage() {
  const [sales, setSales] = useState<OutstandingSale[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('CASH')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')

  const load = useCallback(async () => {
    const data = await apiRequest<OutstandingSale[]>('/api/accounts')
    setSales(data)
  }, [])

  useEffect(() => {
    load().catch((err: unknown) => setError(errorMessage(err)))
  }, [load])

  const groups = useMemo(() => {
    const byCustomer = new Map<string, { id: string; name: string; total: Decimal; sales: OutstandingSale[] }>()
    for (const sale of sales ?? []) {
      const key = sale.customer ? `customer:${sale.customer.id}` : `sale:${sale.id}`
      let group = byCustomer.get(key)
      if (!group) {
        group = { id: key, name: sale.customer?.businessName ?? 'Consumidor final', total: new Decimal(0), sales: [] }
        byCustomer.set(key, group)
      }
      group.total = group.total.plus(new Decimal(sale.totalAmount).minus(sale.paidAmount))
      group.sales.push(sale)
    }
    return [...byCustomer.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [sales])

  function chooseSale(saleId: string) {
    setSelected(saleId)
    setAmount('')
    setMethod('CASH')
    setFormError('')
    setSuccess('')
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>, sale: OutstandingSale) {
    event.preventDefault()
    setFormError('')
    setSuccess('')
    let value: Decimal
    try {
      value = new Decimal(amount)
    } catch {
      setFormError('Ingresa un monto válido.')
      return
    }
    const pending = new Decimal(sale.totalAmount).minus(sale.paidAmount)
    if (!value.isFinite() || value.lte(0) || value.decimalPlaces() > 2 || value.gt(pending)) {
      setFormError('El monto debe ser mayor a cero, tener hasta dos decimales y no superar el saldo pendiente.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const result = await apiRequest<PaymentResult>('/api/payments', { saleId: sale.id, amount: value.toNumber(), method })
      setSales((current) => current?.flatMap((entry) => {
        if (entry.id !== sale.id) return [entry]
        return result.pendingAmount > 0 ? [{ ...entry, paidAmount: result.paidAmount, status: result.status }] : []
      }) ?? null)
      setSelected(null)
      setSuccess(`Abono registrado para ${sale.customer?.businessName ?? 'consumidor final'}. Saldo de la venta: ${formatAmount(result.pendingAmount)}. Estado: ${result.status === 'PAID' ? 'pagada' : 'pago parcial'}.`)
      try { await load() } catch (err) { setError(`Abono guardado, pero no se pudo actualizar la lista: ${errorMessage(err)}`) }
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeading eyebrow="Cobranza" title="Control de cuentas" description="Consulta saldos pendientes por cliente y registra abonos por venta." />
      {error && <Notice message={error} />}
      {success && <Notice kind="success" message={success} />}
      {!sales ? <div className="rounded-xl border border-slate-200 bg-white"><EmptyState>{error ? 'No se pudieron cargar las cuentas.' : 'Cargando cuentas...'}</EmptyState></div> :
        groups.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white"><EmptyState>No hay ventas con saldo pendiente.</EmptyState></div> :
        <div className="space-y-5">
          {groups.map((group) => <section key={group.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5">
              <div><h2 className="text-lg font-semibold text-slate-900">{group.name}</h2><p className="mt-1 text-sm text-slate-600">{group.sales.length} {group.sales.length === 1 ? 'venta pendiente' : 'ventas pendientes'}{group.id.startsWith('sale:') ? ' · Cliente sin identificar' : ''}</p></div>
              <div className="text-right"><p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{group.id.startsWith('sale:') ? 'Saldo de la venta' : 'Saldo del cliente'}</p><p className="mt-1 text-xl font-bold text-slate-900">{formatAmount(group.total.toNumber())}</p></div>
            </div>
            <div className="overflow-x-auto"><table className="w-full">
              <thead className="bg-slate-50"><tr>{['Fecha', 'Venta', 'Total', 'Abonado', 'Saldo pendiente', 'Estado', 'Acción'].map((h) => <th key={h} scope="col" className={tableHeading}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{group.sales.map((sale) => {
                const pending = new Decimal(sale.totalAmount).minus(sale.paidAmount)
                return (
                  <FragmentForSale key={sale.id} sale={sale} pending={pending} selected={selected === sale.id}
                    amount={amount} method={method} saving={saving} formError={formError}
                    onChoose={() => chooseSale(sale.id)} onClose={() => setSelected(null)}
                    onAmount={setAmount} onMethod={setMethod} onSubmit={(event) => submitPayment(event, sale)} />
                )
              })}</tbody>
            </table></div>
          </section>)}
        </div>}
    </>
  )
}

function FragmentForSale({ sale, pending, selected, amount, method, saving, formError, onChoose, onClose, onAmount, onMethod, onSubmit }: {
  sale: OutstandingSale; pending: Decimal; selected: boolean; amount: string; method: string; saving: boolean; formError: string
  onChoose: () => void; onClose: () => void; onAmount: (value: string) => void; onMethod: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const status = sale.status === 'PARTIAL' ? 'Pago parcial' : sale.status === 'CREDIT' ? 'A crédito' : sale.status === 'PAID' ? 'Pagada' : 'Pendiente'
  return (
    <>
      <tr>
        <td className={tableCell}>{new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(new Date(sale.createdAt))}</td>
        <td className={`${tableCell} font-mono text-xs`} title={sale.id}>{sale.id.slice(-8)}</td>
        <td className={tableCell}>{formatAmount(sale.totalAmount)}</td><td className={tableCell}>{formatAmount(sale.paidAmount)}</td>
        <td className={`${tableCell} font-semibold text-slate-900`}>{formatAmount(pending.toNumber())}</td>
        <td className={tableCell}><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">{status}</span></td>
        <td className={tableCell}><button type="button" className={secondaryButton} disabled={saving} onClick={onChoose} aria-label={`Abonar venta ${sale.id.slice(-8)} de ${sale.customer?.businessName ?? 'consumidor final'}`}>Abonar</button></td>
      </tr>
      {selected && <tr><td colSpan={7} className="bg-blue-50 px-5 py-5">
        <form onSubmit={onSubmit}>
          <h3 className="font-semibold text-slate-900">Registrar abono</h3>
          <p className="mt-1 text-sm text-slate-600">Saldo disponible para abonar: {formatAmount(pending.toNumber())}</p>
          {formError && <div className="mt-4"><Notice message={formError} /></div>}
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className={`${labelClass} w-40`}>Monto<input className={inputClass} type="number" min="0.01" step="0.01" max={pending.toNumber()} value={amount} onChange={(e) => onAmount(e.target.value)} required disabled={saving} /></label>
            <label className={`${labelClass} w-44`}>Método<select className={inputClass} value={method} onChange={(e) => onMethod(e.target.value)} disabled={saving}><option value="CASH">Efectivo</option><option value="TRANSFER">Transferencia</option><option value="CHECK">Cheque</option><option value="CARD">Tarjeta</option></select></label>
            <button type="submit" className={primaryButton} disabled={saving}>{saving ? 'Guardando...' : 'Guardar abono'}</button>
            <button type="button" className={secondaryButton} onClick={onClose} disabled={saving}>Cancelar</button>
          </div>
        </form>
      </td></tr>}
    </>
  )
}
