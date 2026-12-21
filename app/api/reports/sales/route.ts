import { getBusiness } from '@/lib/api'
import { BusinessError } from '@/lib/business'
import { db } from '@/lib/db'

export async function GET(request: Request) {
  return getBusiness(async (distributorId) => {
    const params = new URL(request.url).searchParams
    const startText = params.get('start')
    const endText = params.get('end')
    if (!startText || !endText) throw new BusinessError('El período es obligatorio')
    const start = new Date(startText)
    const end = new Date(endText)
    const span = end.getTime() - start.getTime()
    if (!Number.isFinite(span) || span <= 0 || span > 367 * 24 * 60 * 60 * 1000) {
      throw new BusinessError('El período debe ser válido y no superar un año')
    }

    return db.sale.findMany({
      where: {
        distributorId,
        OR: [{ customerId: null }, { customer: { distributorId } }],
        status: { not: 'CANCELLED' },
        createdAt: { gte: start, lt: end },
      },
      select: {
        id: true, createdAt: true, totalAmount: true, paidAmount: true, status: true,
        customer: { select: { businessName: true } },
        items: { select: { quantity: true, subtotal: true, unitCost: true, product: { select: { costPrice: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    })
  })
}
