import { getBusiness, postBusiness } from '@/lib/api'
import { registerSale } from '@/lib/business'
import { db } from '@/lib/db'
import { CreateSaleSchema } from '@/lib/validators/sale'

export async function GET() {
  return getBusiness((distributorId) => db.sale.findMany({
    where: { distributorId, OR: [{ customerId: null }, { customer: { distributorId } }] },
    select: {
      id: true, createdAt: true, totalAmount: true, paidAmount: true, status: true,
      customer: { select: { businessName: true } },
      items: { select: { quantity: true, subtotal: true, unitCost: true, product: { select: { costPrice: true } } } },
    },
    orderBy: { createdAt: 'desc' },
  }))
}

export async function POST(request: Request) {
  return postBusiness(request, CreateSaleSchema, registerSale)
}
