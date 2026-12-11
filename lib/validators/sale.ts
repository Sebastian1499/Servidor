import { z } from 'zod'
import { SaleStatus } from '@prisma/client'

export const CreateSaleSchema = z.object({
  customerId: z.string().min(1, 'Cliente requerido'),
  items: z.array(
    z.object({
      productId: z.string().min(1, 'Producto requerido'),
      quantity: z.coerce.number().positive('La cantidad debe ser mayor a 0'),
      unitPrice: z.coerce.number().positive('El precio debe ser mayor a 0'),
    })
  ).min(1, 'Se requiere al menos un producto'),
  status: z.enum([
    SaleStatus.PAID,
    SaleStatus.PARTIAL,
    SaleStatus.CREDIT,
  ]).default(SaleStatus.CREDIT),
  paidAmount: z.coerce.number().nonnegative().default(0),
  note: z.string().optional(),
})

export type CreateSaleInput = z.infer<typeof CreateSaleSchema>

export const ProcessPaymentSchema = z.object({
  amount: z.coerce.number().positive('El monto debe ser mayor a 0'),
  method: z.enum(['CASH', 'TRANSFER', 'CHECK', 'CARD', 'CREDIT']),
  note: z.string().optional(),
})

export type ProcessPaymentInput = z.infer<typeof ProcessPaymentSchema>
