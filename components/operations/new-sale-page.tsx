'use client'

import Link from 'next/link'
import { createPortal, flushSync } from 'react-dom'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { apiRequest, customerTypes, errorMessage, formatAmount, type CustomerOption, type ProductOption } from '@/lib/client-api'
import { calculateTotal, lineSubtotal, prepareSale, type SaleLine } from '@/lib/sale-form'
import { createReceipt } from '@/lib/receipt'
import { inputClass, labelClass, Notice, PageHeading, primaryButton, secondaryButton } from './ui'

const emptyLine = (key: number): SaleLine => ({ key, productId: '', quantity: '1', unitPrice: '' })

export function NewSalePage() {
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [products, setProducts] = useState<ProductOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [customerId, setCustomerId] = useState('')
  const [lines, setLines] = useState<SaleLine[]>([emptyLine(0)])
  const [paid, setPaid] = useState('0')
  const [method, setMethod] = useState('CASH')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [receipt, setReceipt] = useState<{ rows: string; total: string; date: string } | null>(null)
  const nextKey = useRef(1)

  const load = useCallback(async () => {
    const [customerData, productData] = await Promise.all([
      apiRequest<CustomerOption[]>('/api/customers'),
      apiRequest<ProductOption[]>('/api/products'),
    ])
    setCustomers(customerData)
    setProducts(productData)
    setLoaded(true)
  }, [])

  useEffect(() => {
    load().catch((err: unknown) => setError(errorMessage(err))).finally(() => setLoading(false))
  }, [load])

  function updateLine(key: number, patch: Partial<SaleLine>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line))
  }

  function printReceipt() {
    setError('')
    try {
      const ticket = createReceipt(lines, products)
      const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' }).format(new Date())
      flushSync(() => setReceipt({ ...ticket, date }))
      window.print()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')
    try {
      const input = prepareSale(customerId, lines, paid, method, products)
      setSaving(true)
      await apiRequest('/api/sales', input)
      setCustomerId('')
      setLines([emptyLine(nextKey.current++)])
      setPaid('0')
      setMethod('CASH')
      setSuccess('Venta registrada correctamente. El inventario y el saldo de la venta fueron actualizados.')
      try { await load() } catch (err) { setError(`Venta guardada, pero no se pudieron actualizar los datos: ${errorMessage(err)}`) }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const total = calculateTotal(lines)
  return (
    <>
      <PageHeading eyebrow="Ventas" title="Nueva venta" description="Registra los productos, el pago de hoy y el saldo pendiente."
        actions={<Link href="/sales" className={secondaryButton}>Ver historial</Link>} />
      {error && <Notice message={error} />}
      {success && <Notice kind="success" message={success} />}
      {loading ? <p className="py-10 text-center text-sm text-slate-500">Cargando clientes y productos...</p> : !loaded ? <p className="py-10 text-center text-sm text-slate-500">No se pudieron cargar los datos de la venta.</p> : (
        <form onSubmit={submit} className="grid items-start gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold">Cliente</h2>
              <p className="mt-1 text-sm text-slate-500">Por defecto la venta se registra como consumidor final.</p>
              <label className={`${labelClass} mt-5`}>Cliente
                <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={inputClass}>
                  <option value="">Consumidor final</option>
                  {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.businessName} · {customerTypes[customer.businessType]}</option>)}
                </select>
              </label>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="text-lg font-semibold">Productos</h2><p className="mt-1 text-sm text-slate-500">El precio se puede ajustar para esta venta.</p></div>
                <button type="button" className={secondaryButton} onClick={() => setLines((current) => [...current, emptyLine(nextKey.current++)])}>+ Agregar producto</button>
              </div>
              {products.length === 0 && <p className="mt-4 text-sm text-amber-700">No hay productos activos disponibles. Crea uno en inventario.</p>}
              <div className="mt-4 divide-y divide-slate-100">
                {lines.map((line, index) => {
                  const selected = products.find((product) => product.id === line.productId)
                  const subtotal = lineSubtotal(line)
                  return (
                    <div key={line.key} className="grid gap-3 py-5 sm:grid-cols-6">
                      <label className={`${labelClass} sm:col-span-3`}>Producto {index + 1}
                        <select required value={line.productId} className={inputClass} onChange={(e) => {
                          const product = products.find((entry) => entry.id === e.target.value)
                          updateLine(line.key, { productId: e.target.value, unitPrice: product ? String(product.salePrice) : '' })
                        }}>
                          <option value="">Selecciona un producto</option>
                          {products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
                        </select>
                        {selected && <span className="mt-1 block text-xs font-normal text-slate-500">Disponible: {selected.stock} {selected.unit}</span>}
                      </label>
                      <label className={`${labelClass} sm:col-span-1`}>Cantidad<input type="number" step="any" min="0.000000000001" required value={line.quantity} onChange={(e) => updateLine(line.key, { quantity: e.target.value })} className={inputClass} /></label>
                      <label className={`${labelClass} sm:col-span-2`}>Precio unitario<input type="number" step="0.01" min="0.01" max="90071992547409" required value={line.unitPrice} onChange={(e) => updateLine(line.key, { unitPrice: e.target.value })} className={inputClass} /></label>
                      <div className="flex items-center justify-between sm:col-span-6">
                        <span className="text-sm text-slate-500">Subtotal: <strong className="text-slate-800">{subtotal ? formatAmount(subtotal.toNumber()) : '—'}</strong></span>
                        {lines.length > 1 && <button type="button" onClick={() => setLines((current) => current.filter((entry) => entry.key !== line.key))} className="text-sm font-medium text-red-700 hover:text-red-900">Quitar producto {index + 1}</button>}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-semibold">Resumen de venta</h2>
            <p className="mt-1 text-sm text-slate-500">Revisa el importe y registra un pago opcional.</p>
            <div className="my-5 flex items-center justify-between border-y border-slate-100 py-5"><span className="font-medium text-slate-600">Total</span><strong aria-live="polite" className="text-2xl tracking-tight">{total ? formatAmount(total.toNumber()) : '—'}</strong></div>
            <label className={labelClass}>Monto pagado hoy<input type="number" step="0.01" min="0" max="90071992547409" required value={paid} onChange={(e) => setPaid(e.target.value)} className={inputClass} /></label>
            <label className={`${labelClass} mt-4`}>Método de pago
              <select value={method} onChange={(e) => setMethod(e.target.value)} disabled={Number(paid) <= 0} className={`${inputClass} disabled:bg-slate-50`}>
                <option value="CASH">Efectivo</option><option value="TRANSFER">Transferencia</option><option value="CHECK">Cheque</option><option value="CARD">Tarjeta</option>
              </select>
            </label>
            <p className="mt-4 text-xs leading-5 text-slate-500">{customerId ? 'Si no se paga el total, el saldo quedará registrado como deuda del cliente.' : 'Si queda saldo, aparecerá en cuentas como consumidor final, sin identificar quién debe.'}</p>
            <button type="submit" className={`${primaryButton} mt-6 w-full`} disabled={saving || !products.length}>{saving ? 'Guardando venta...' : 'Guardar venta'}</button>
            <button type="button" className={`${secondaryButton} mt-3 w-full`} disabled={saving || !lines.some((line) => line.productId)} onClick={printReceipt}>Imprimir Factura</button>
            <p className="mt-2 text-xs text-slate-500">Imprimir no registra la venta; usa «Guardar venta» para guardarla.</p>
          </section>
        </form>
      )}
      {receipt && createPortal(<section className="receipt-print" aria-label="Ticket de venta">
        <div className="receipt-center"><strong>SML CONGELADOS</strong>{'\n'}{receipt.date}{'\n'}Cliente: CONSUMIDOR FINAL</div>
        <pre>{'================================\n'}PRODUCTO{'\n'}CANT x PRECIO / SUBTOTAL{'\n'}{'--------------------------------\n'}{receipt.rows}{'\n'}{'================================\n'}</pre>
        <strong className="receipt-total">{receipt.total}</strong>
        <div className="receipt-center">{'--------------------------------\n'}Gracias por su compra!</div>
        <div className="receipt-feed" aria-hidden="true" />
      </section>, document.body)}
    </>
  )
}
