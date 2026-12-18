import { z } from 'zod'
import { Prisma } from '@prisma/client'

const money = z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER / 100)
  .refine((value) => new Prisma.Decimal(value).decimalPlaces() <= 2, 'Máximo dos decimales')

export const ProcessPaymentSchema = z.object({
  amount: money.refine((value) => value > 0, 'El monto debe ser mayor a 0'),
  method: z.enum(['CASH', 'TRANSFER', 'CHECK', 'CARD']),
  note: z.string().optional(),
}).strict()

export const CreateSaleSchema = z.object({
  customerId: z.string().min(1, 'Cliente inválido').optional(),
  items: z.array(z.object({
    productId: z.string().min(1, 'Producto requerido'),
    quantity: z.number().finite().positive('La cantidad debe ser mayor a 0'),
    unitPrice: money.refine((value) => value > 0, 'El precio debe ser mayor a 0'),
  }).strict()).min(1, 'Se requiere al menos un producto'),
  payment: ProcessPaymentSchema.optional(),
  note: z.string().optional(),
}).strict()

export const CreatePaymentSchema = ProcessPaymentSchema.extend({
  saleId: z.string().min(1, 'Venta requerida'),
}).strict()

export type CreateSaleInput = z.infer<typeof CreateSaleSchema>
export type ProcessPaymentInput = z.infer<typeof ProcessPaymentSchema>
export type CreatePaymentInput = z.infer<typeof CreatePaymentSchema>
