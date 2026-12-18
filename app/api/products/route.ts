import { Prisma } from '@prisma/client'
import { getBusiness, postBusiness } from '@/lib/api'
import { BusinessError } from '@/lib/business'
import { db } from '@/lib/db'
import { CreateProductSchema } from '@/lib/validators/product'

export async function GET() {
  return getBusiness((distributorId) => db.product.findMany({
    where: { distributorId, active: true },
    select: { id: true, sku: true, name: true, unit: true, stock: true, costPrice: true, salePrice: true },
    orderBy: { name: 'asc' },
  }), 'inventory')
}

export async function POST(request: Request) {
  return postBusiness(request, CreateProductSchema, async (distributorId, input) => {
    try {
      return await db.product.create({ data: { ...input, distributorId } })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BusinessError('Ya existe un producto con ese SKU', 409)
      }
      throw error
    }
  })
}
