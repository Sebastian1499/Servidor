import Decimal from 'decimal.js'
import type { ProfitSaleRecord } from '@/lib/client-api'
import { saleProfit } from '@/lib/profit'

export function yearPeriod(year: number) {
  return {
    start: new Date(year, 0, 1).toISOString(),
    end: new Date(year + 1, 0, 1).toISOString(),
  }
}

export function groupMonthlySales(sales: ProfitSaleRecord[], year: number) {
  const months = Array.from({ length: 12 }, () => ({ sales: [] as ProfitSaleRecord[], total: new Decimal(0), profit: new Decimal(0), estimated: false }))
  for (const sale of sales) {
    const date = new Date(sale.createdAt)
    if (sale.status === 'CANCELLED' || date.getFullYear() !== year) continue
    const month = months[date.getMonth()]
    month.sales.push(sale)
    month.total = month.total.plus(sale.totalAmount)
    const profit = saleProfit(sale.items)
    month.profit = month.profit.plus(profit.total)
    month.estimated ||= profit.estimated
  }
  return months
}

export function formatMonthlyTotal(total: Decimal) {
  const [whole, cents] = total.abs().toFixed(2).split('.')
  return `${total.isNegative() && !total.isZero() ? '-' : ''}${new Intl.NumberFormat('es').format(BigInt(whole))},${cents}`
}

const statuses: Record<ProfitSaleRecord['status'], string> = {
  PAID: 'Pagada',
  PARTIAL: 'Pago parcial',
  CREDIT: 'A crédito',
  PENDING: 'Pendiente',
  CANCELLED: 'Cancelada',
}

export function monthlySalesRows(sales: ProfitSaleRecord[]) {
  const formatter = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })
  return [
    ['Fecha y hora', 'Identificador de venta', 'Cliente', 'Total', 'Abonado actual', 'Saldo pendiente actual', 'Estado actual', 'Ganancia bruta', 'Tipo de ganancia'],
    ...sales.map((sale) => {
      const profit = saleProfit(sale.items)
      const amount = profit.total.toNumber()
      if (!Number.isFinite(amount) || !new Decimal(amount).equals(profit.total)) {
        throw new Error('La ganancia no se puede representar con precisión en Excel')
      }
      return [
        formatter.format(new Date(sale.createdAt)), sale.id, sale.customer?.businessName ?? 'Consumidor final',
        sale.totalAmount, sale.paidAmount, new Decimal(sale.totalAmount).minus(sale.paidAmount).toNumber(), statuses[sale.status],
        amount, profit.estimated ? 'Estimada: costo actual' : 'Costo registrado en la venta',
      ]
    }),
  ]
}
