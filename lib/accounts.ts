import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'

export async function outstandingSales(distributorId: string) {
  const sales = await db.sale.findMany({
    where: {
      distributorId,
      status: { not: 'CANCELLED' },
      OR: [{ customerId: null }, { customer: { distributorId } }],
    },
    select: {
      id: true, createdAt: true, totalAmount: true, paidAmount: true, status: true,
      customer: { select: { id: true, businessName: true } },
    },
    orderBy: { createdAt: 'asc' },
  })
  return sales.filter((sale) => new Prisma.Decimal(sale.totalAmount).gt(sale.paidAmount))
}
