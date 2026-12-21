import Decimal from 'decimal.js'
import type { SaleRecord } from '@/lib/client-api'

export function yearPeriod(year: number) {
  return {
    start: new Date(year, 0, 1).toISOString(),
    end: new Date(year + 1, 0, 1).toISOString(),
  }
}

export function groupMonthlySales(sales: SaleRecord[], year: number) {
  const months = Array.from({ length: 12 }, () => ({ sales: [] as SaleRecord[], total: new Decimal(0) }))
  for (const sale of sales) {
    const date = new Date(sale.createdAt)
    if (sale.status === 'CANCELLED' || date.getFullYear() !== year) continue
    const month = months[date.getMonth()]
    month.sales.push(sale)
    month.total = month.total.plus(sale.totalAmount)
  }
  return months
}

export function formatMonthlyTotal(total: Decimal) {
  const [whole, cents] = total.toFixed(2).split('.')
  return `${new Intl.NumberFormat('es').format(BigInt(whole))},${cents}`
}

const statuses: Record<SaleRecord['status'], string> = {
  PAID: 'Pagada',
  PARTIAL: 'Pago parcial',
  CREDIT: 'A crédito',
  PENDING: 'Pendiente',
  CANCELLED: 'Cancelada',
}

export function monthlySalesRows(sales: SaleRecord[]) {
  const formatter = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })
  return [
    ['Fecha y hora', 'Identificador de venta', 'Cliente', 'Total', 'Abonado actual', 'Saldo pendiente actual', 'Estado actual'],
    ...sales.map((sale) => [
      formatter.format(new Date(sale.createdAt)), sale.id, sale.customer?.businessName ?? 'Consumidor final',
      sale.totalAmount, sale.paidAmount, new Decimal(sale.totalAmount).minus(sale.paidAmount).toNumber(), statuses[sale.status],
    ]),
  ]
}
