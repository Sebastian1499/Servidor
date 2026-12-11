import Decimal from 'decimal.js'
import type { ProductOption } from '@/lib/client-api'

export interface SaleLine {
  key: number
  productId: string
  quantity: string
  unitPrice: string
}

const maxMoney = new Decimal(Number.MAX_SAFE_INTEGER).div(100)

function parseNumber(value: string): Decimal | null {
  if (!value.trim()) return null
  try {
    const number = new Decimal(value)
    return number.isFinite() && Number.isFinite(number.toNumber()) ? number : null
  } catch {
    return null
  }
}

export function lineSubtotal(line: SaleLine): Decimal | null {
  const quantity = parseNumber(line.quantity)
  const price = parseNumber(line.unitPrice)
  if (!quantity || !price || quantity.lte(0) || price.lte(0) || price.decimalPlaces() > 2 || price.gt(maxMoney)) return null
  const subtotal = quantity.times(price).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
  return subtotal.gt(0) && subtotal.lte(maxMoney) ? subtotal : null
}

export function calculateTotal(lines: SaleLine[]): Decimal | null {
  let total = new Decimal(0)
  for (const line of lines) {
    const subtotal = lineSubtotal(line)
    if (!subtotal) return null
    total = total.plus(subtotal)
  }
  return total.lte(maxMoney) ? total : null
}

export function prepareSale(customerId: string, lines: SaleLine[], paidValue: string, method: string, products: ProductOption[]) {
  if (!customerId) throw new Error('Selecciona un cliente.')
  if (!lines.length) throw new Error('Agrega al menos un producto.')
  const total = calculateTotal(lines)
  if (!total) throw new Error('Revisa las cantidades y precios; los importes deben ser positivos y tener hasta dos decimales.')
  const quantities = new Map<string, Decimal>()
  const items = lines.map((line) => {
    const product = products.find((entry) => entry.id === line.productId)
    if (!product) throw new Error('Selecciona un producto válido en cada línea.')
    const quantity = parseNumber(line.quantity)
    const price = parseNumber(line.unitPrice)
    if (!quantity || !price) throw new Error('Revisa las cantidades y precios.')
    const combined = (quantities.get(product.id) ?? new Decimal(0)).plus(quantity)
    if (combined.gt(product.stock)) throw new Error(`Inventario insuficiente para ${product.name}: disponible ${product.stock} ${product.unit}.`)
    quantities.set(product.id, combined)
    return { productId: product.id, quantity: quantity.toNumber(), unitPrice: price.toNumber() }
  })
  const paid = parseNumber(paidValue)
  if (!paid || paid.lt(0) || paid.decimalPlaces() > 2 || paid.gt(maxMoney)) {
    throw new Error('Ingresa un monto pagado válido con hasta dos decimales.')
  }
  if (paid.gt(total)) throw new Error('El monto pagado no puede superar el total.')
  if (paid.gt(0) && !['CASH', 'TRANSFER', 'CHECK', 'CARD'].includes(method)) {
    throw new Error('Selecciona un método de pago.')
  }
  return {
    customerId, items,
    ...(paid.gt(0) ? { payment: { amount: paid.toNumber(), method } } : {}),
  }
}
