import { Prisma } from '@prisma/client'
import { getBusiness } from '@/lib/api'
import { outstandingSales } from '@/lib/accounts'
import { BusinessError } from '@/lib/business'
import { db } from '@/lib/db'
import { saleProfit } from '@/lib/profit'

export async function GET(request: Request) {
  return getBusiness(async (distributorId) => {
    const params = new URL(request.url).searchParams
    const startText = params.get('start')
    const endText = params.get('end')
    if (!startText || !endText) throw new BusinessError('El período es obligatorio')
    const start = new Date(startText)
    const end = new Date(endText)
    const span = end.getTime() - start.getTime()
    if (!Number.isFinite(span) || span <= 0 || span > 366 * 24 * 60 * 60 * 1000) {
      throw new BusinessError('El período debe ser válido y no superar 366 días')
    }

    const [sales, payments, outstanding, outOfStock, profitSales, inventory] = await Promise.all([
      db.sale.aggregate({
        where: { distributorId, OR: [{ customerId: null }, { customer: { distributorId } }], status: { not: 'CANCELLED' }, createdAt: { gte: start, lt: end } },
        _sum: { totalAmount: true },
      }),
      db.payment.aggregate({
        where: {
          distributorId, OR: [{ customerId: null }, { customer: { distributorId } }],
          sale: { distributorId, status: { not: 'CANCELLED' }, OR: [{ customerId: null }, { customer: { distributorId } }] },
          paidAt: { gte: start, lt: end },
        },
        _sum: { amount: true },
      }),
      outstandingSales(distributorId),
      db.product.count({ where: { distributorId, active: true, stock: { lte: 0 } } }),
      db.sale.findMany({
        where: { distributorId, OR: [{ customerId: null }, { customer: { distributorId } }], status: { not: 'CANCELLED' } },
        select: { items: { select: { quantity: true, subtotal: true, unitCost: true, product: { select: { costPrice: true } } } } },
      }),
      db.product.findMany({
        where: { distributorId, active: true },
        select: { stock: true, costPrice: true },
      }),
    ])
    const pending = outstanding.reduce(
      (sum, sale) => sum.plus(sale.totalAmount).minus(sale.paidAmount),
      new Prisma.Decimal(0),
    )
    const profits = profitSales.map((sale) => saleProfit(sale.items))
    const profitTotal = profits.reduce((sum, profit) => sum.plus(profit.total.toString()), new Prisma.Decimal(0))
    const inventoryValue = inventory.reduce(
      (sum, product) => sum.plus(new Prisma.Decimal(product.stock).times(product.costPrice)),
      new Prisma.Decimal(0),
    ).toDecimalPlaces(2)
    return {
      salesTotal: new Prisma.Decimal(sales._sum.totalAmount ?? 0).toDecimalPlaces(2),
      collectedTotal: new Prisma.Decimal(payments._sum.amount ?? 0).toDecimalPlaces(2),
      pendingTotal: pending.toDecimalPlaces(2),
      outOfStock,
      profitTotal,
      profitEstimated: profits.some((profit) => profit.estimated),
      inventoryValue,
    }
  })
}
