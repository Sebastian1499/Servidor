'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiRequest, errorMessage, formatAmount, type ProductOption } from '@/lib/client-api'
import { EmptyState, inputClass, labelClass, Notice, PageHeading, primaryButton, secondaryButton, tableCell, tableHeading } from './ui'

export function InventoryPage({ canManage }: { canManage: boolean }) {
  const [products, setProducts] = useState<ProductOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [panel, setPanel] = useState<'product' | 'movement' | 'prices' | null>(null)
  const [editingProduct, setEditingProduct] = useState<ProductOption | null>(null)
  const [movementType, setMovementType] = useState<'IN' | 'delta' | 'stock'>('IN')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    const data = await apiRequest<ProductOption[]>('/api/products')
    setProducts(data)
    setLoaded(true)
  }, [])

  useEffect(() => {
    load().catch((err: unknown) => setError(errorMessage(err))).finally(() => setLoading(false))
  }, [load])

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await apiRequest('/api/products', {
        sku: fields.get('sku'), name: fields.get('name'), unit: fields.get('unit'),
        costPrice: Number(fields.get('costPrice')), salePrice: Number(fields.get('salePrice')),
      })
      form.reset()
      setPanel(null)
      setSuccess('Producto creado. Su stock inicial es cero; registra una entrada para agregar existencias.')
      try { await load() } catch (err) { setError(`Producto guardado, pero no se pudo actualizar la tabla: ${errorMessage(err)}`) }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function submitMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const quantity = Number(fields.get('quantity'))
    if (!Number.isFinite(quantity) || (movementType === 'IN' && quantity <= 0) ||
      (movementType === 'delta' && quantity === 0) || (movementType === 'stock' && quantity < 0)) {
      setError('Ingresa una cantidad válida para el movimiento.')
      return
    }
    const movement = movementType === 'IN'
      ? { type: 'IN' }
      : { type: 'ADJUSTMENT', mode: movementType }
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await apiRequest('/api/inventory/movements', {
        productId: fields.get('productId'), ...movement, quantity,
        ...(fields.get('note') ? { note: fields.get('note') } : {}),
      })
      form.reset()
      setPanel(null)
      setSuccess('Movimiento registrado y stock actualizado.')
      try { await load() } catch (err) { setError(`Movimiento guardado, pero no se pudo actualizar la tabla: ${errorMessage(err)}`) }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function submitPrices(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingProduct) return
    const fields = new FormData(event.currentTarget)
    const prices = { costPrice: Number(fields.get('costPrice')), salePrice: Number(fields.get('salePrice')) }
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await apiRequest(`/api/products/${encodeURIComponent(editingProduct.id)}/prices`, prices)
      setProducts((current) => current.map((product) => product.id === editingProduct.id ? { ...product, ...prices } : product))
      setPanel(null)
      setEditingProduct(null)
      setSuccess('Precios actualizados. El stock y las ventas anteriores no se modificaron.')
      try { await load() } catch (err) { setError(`Precios guardados, pero no se pudo actualizar la tabla: ${errorMessage(err)}`) }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function deactivateProduct(product: ProductOption) {
    setError('')
    setSuccess('')
    if (product.stock !== 0) {
      setError('Solo puedes retirar productos con stock igual a cero.')
      return
    }
    if (!window.confirm(`¿Retirar ${product.name} (${product.sku}) del catálogo? Su historial se conservará y el SKU seguirá reservado.`)) return
    setSaving(true)
    try {
      await apiRequest(`/api/products/${encodeURIComponent(product.id)}/deactivate`, {})
      setProducts((current) => current.filter((entry) => entry.id !== product.id))
      if (editingProduct?.id === product.id) { setPanel(null); setEditingProduct(null) }
      setSuccess('Producto retirado del catálogo. Su historial de ventas e inventario se conserva.')
      try { await load() } catch (err) { setError(`Producto retirado, pero no se pudo actualizar la tabla: ${errorMessage(err)}`) }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const visible = products.filter((product) => `${product.name} ${product.sku}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()))

  return (
    <>
      <PageHeading eyebrow="Operación diaria" title="Inventario" description="Consulta tus productos y mantén las existencias al día."
        actions={canManage ? <>
          <button type="button" className={secondaryButton} disabled={saving} onClick={() => setPanel(panel === 'movement' ? null : 'movement')}>Registrar movimiento</button>
          <button type="button" className={primaryButton} disabled={saving} onClick={() => setPanel(panel === 'product' ? null : 'product')}>+ Nuevo producto</button>
        </> : undefined} />
      {error && <Notice message={error} />}
      {success && <Notice kind="success" message={success} />}

      {panel === 'product' && (
        <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="product-title">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id="product-title" className="text-lg font-semibold">Nuevo producto</h2>
              <p className="mt-1 text-sm text-slate-500">Registra cada presentación por separado, con su propio SKU, precio y stock. El stock inicial es cero.</p>
              <p className="mt-1 text-sm text-slate-500">Ejemplo: «Papa, caja x 4 bolsas de 2,5» y «Papa, bolsa de 2,5». No se convierten existencias automáticamente.</p>
            </div>
            <button type="button" onClick={() => setPanel(null)} disabled={saving} className="text-sm text-slate-500 hover:text-slate-900">Cerrar</button>
          </div>
          <form onSubmit={submitProduct} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className={labelClass}>SKU<input name="sku" className={inputClass} required maxLength={100} /></label>
            <label className={`${labelClass} lg:col-span-2`}>Nombre y contenido<input name="name" className={inputClass} required maxLength={255} placeholder="Ej. Papa, caja x 4 bolsas de 2,5" /></label>
            <label className={labelClass}>Presentación<input name="unit" className={inputClass} required maxLength={50} placeholder="Ej. caja o bolsa" /></label>
            <label className={labelClass}>Costo por presentación<input name="costPrice" className={inputClass} type="number" min="0.01" max="90071992547409" step="0.01" required /></label>
            <label className={labelClass}>Venta por presentación<input name="salePrice" className={inputClass} type="number" min="0.01" max="90071992547409" step="0.01" required /></label>
            <div className="flex items-end sm:col-span-2 lg:col-span-4"><button className={primaryButton} disabled={saving}>{saving ? 'Guardando...' : 'Crear producto'}</button></div>
          </form>
        </section>
      )}

      {panel === 'movement' && (
        <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="movement-title">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div><h2 id="movement-title" className="text-lg font-semibold">Movimiento de stock</h2><p className="mt-1 text-sm text-slate-500">Registra una entrada o corrige las existencias de la presentación seleccionada. Cada presentación se ajusta por separado.</p></div>
            <button type="button" onClick={() => setPanel(null)} disabled={saving} className="text-sm text-slate-500 hover:text-slate-900">Cerrar</button>
          </div>
          <form onSubmit={submitMovement} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className={labelClass}>Producto<select name="productId" className={inputClass} required defaultValue=""><option value="" disabled>Selecciona un producto</option>{products.map((p) => <option key={p.id} value={p.id}>{p.sku} · {p.name} ({p.stock} {p.unit})</option>)}</select></label>
            <label className={labelClass}>Tipo<select className={inputClass} value={movementType} onChange={(e) => setMovementType(e.target.value as 'IN' | 'delta' | 'stock')}><option value="IN">Entrada</option><option value="delta">Ajuste por diferencia (+/−)</option><option value="stock">Ajuste a stock final</option></select></label>
            <label className={labelClass}>{movementType === 'stock' ? 'Stock final' : 'Cantidad'}<input name="quantity" className={inputClass} type="number" step="any" min={movementType === 'stock' ? 0 : undefined} required /></label>
            <label className={labelClass}>Nota (opcional)<input name="note" className={inputClass} /></label>
            <div className="sm:col-span-2 lg:col-span-4"><button className={primaryButton} disabled={saving || products.length === 0}>{saving ? 'Guardando...' : 'Guardar movimiento'}</button></div>
          </form>
        </section>
      )}

      {panel === 'prices' && editingProduct && (
        <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="prices-title">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div><h2 id="prices-title" className="text-lg font-semibold">Editar precios</h2><p className="mt-1 text-sm text-slate-500">{editingProduct.sku} · {editingProduct.name} ({editingProduct.unit})</p></div>
            <button type="button" onClick={() => setPanel(null)} disabled={saving} className="text-sm text-slate-500 hover:text-slate-900">Cerrar</button>
          </div>
          <form key={editingProduct.id} onSubmit={submitPrices} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className={labelClass}>Costo por presentación<input name="costPrice" className={inputClass} type="number" min="0.01" max="90071992547409" step="0.01" defaultValue={editingProduct.costPrice} required /></label>
            <label className={labelClass}>Venta por presentación<input name="salePrice" className={inputClass} type="number" min="0.01" max="90071992547409" step="0.01" defaultValue={editingProduct.salePrice} required /></label>
            <div className="flex items-end sm:col-span-2"><button className={primaryButton} disabled={saving}>{saving ? 'Guardando...' : 'Guardar precios'}</button></div>
          </form>
        </section>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="catalog-title">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-5 py-5">
          <div><h2 id="catalog-title" className="font-semibold">Catálogo de productos</h2><p className="mt-1 text-sm text-slate-500">{products.length} productos activos</p></div>
          <label className="text-sm text-slate-600"><span className="sr-only">Buscar producto o SKU</span><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar producto o SKU" className="w-full text-sm sm:w-64" /></label>
        </div>
        {loading ? <EmptyState>Cargando inventario...</EmptyState> : !loaded ? <EmptyState>No se pudo cargar el inventario.</EmptyState> : visible.length === 0 ? <EmptyState>{search ? 'No hay productos que coincidan con la búsqueda.' : 'Aún no hay productos activos.'}</EmptyState> : (
          <div className="overflow-x-auto"><table className="w-full">
            <thead className="bg-slate-50"><tr>{['SKU', 'Producto', 'Presentación', 'Stock actual', 'Costo', 'Precio de venta', ...(canManage ? ['Acciones'] : [])].map((h) => <th key={h} scope="col" className={tableHeading}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{visible.map((product) => <tr key={product.id}>
              <td className={`${tableCell} font-mono text-xs`}>{product.sku}</td><td className={`${tableCell} font-semibold text-slate-900`}>{product.name}</td>
              <td className={tableCell}>{product.unit}</td><td className={tableCell}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${product.stock <= 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{product.stock}</span></td>
              <td className={tableCell}>{formatAmount(product.costPrice)}</td><td className={`${tableCell} font-medium`}>{formatAmount(product.salePrice)}</td>
              {canManage && <td className={tableCell}><div className="flex gap-2"><button type="button" className={secondaryButton} disabled={saving} onClick={() => { setEditingProduct(product); setPanel('prices'); setError(''); setSuccess('') }} aria-label={`Editar precios de ${product.name} (${product.sku})`}>Editar precios</button><button type="button" className={secondaryButton} disabled={saving} onClick={() => deactivateProduct(product)} aria-label={`Retirar ${product.name} (${product.sku})`}>Retirar</button></div></td>}
            </tr>)}</tbody>
          </table></div>
        )}
      </section>
    </>
  )
}
