import { z } from 'zod'
import { postBusiness } from '@/lib/api'
import { BusinessError } from '@/lib/business'
import { db } from '@/lib/db'

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  return postBusiness(request, z.object({}).strict(), async (distributorId) => {
    const result = await db.product.updateMany({
      where: { id, distributorId, active: true, stock: 0 },
      data: { active: false },
    })
    if (result.count !== 1) {
      const product = await db.product.findFirst({ where: { id, distributorId, active: true }, select: { id: true } })
      if (!product) throw new BusinessError('Producto no encontrado o inactivo', 404)
      throw new BusinessError('Solo puedes retirar productos con stock igual a cero', 409)
    }
    return { deactivated: true }
  })
}
