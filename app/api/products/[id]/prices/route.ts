import { postBusiness } from '@/lib/api'
import { BusinessError } from '@/lib/business'
import { db } from '@/lib/db'
import { UpdateProductPricesSchema } from '@/lib/validators/product'

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  return postBusiness(request, UpdateProductPricesSchema, async (distributorId, input) => {
    const result = await db.product.updateMany({
      where: { id, distributorId, active: true },
      data: input,
    })
    if (result.count !== 1) throw new BusinessError('Producto no encontrado o inactivo', 404)
    return { updated: true }
  })
}
