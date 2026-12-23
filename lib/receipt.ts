import { formatAmount, type ProductOption } from '@/lib/client-api'
import { calculateTotal, lineSubtotal, type SaleLine } from '@/lib/sale-form'

const width = 32

function printable(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, ' ')
}

function wrap(value: string): string[] {
  const text = printable(value).replace(/\s+/g, ' ').trim()
  const result: string[] = []
  for (let remaining = text; remaining;) {
    if (remaining.length <= width) {
      result.push(remaining)
      break
    }
    const space = remaining.lastIndexOf(' ', width)
    const end = space > 0 ? space : width
    result.push(remaining.slice(0, end))
    remaining = remaining.slice(end).trimStart()
  }
  return result.length ? result : ['']
}

export function createReceipt(lines: SaleLine[], products: ProductOption[]) {
  const total = lines.length ? calculateTotal(lines) : null
  if (!total) throw new Error('Completa las cantidades y precios de todos los productos antes de imprimir.')
  const rows: string[] = []
  for (const line of lines) {
    const product = products.find((entry) => entry.id === line.productId)
    const subtotal = lineSubtotal(line)
    if (!product || !subtotal) throw new Error('Selecciona un producto válido en cada línea antes de imprimir.')
    rows.push(...wrap(product.name))
    rows.push(...wrap(`${line.quantity} x ${formatAmount(Number(line.unitPrice))}`))
    rows.push(formatAmount(subtotal.toNumber()).padStart(width))
  }
  return { rows: rows.join('\n'), total: `TOTAL ${formatAmount(total.toNumber())}` }
}
