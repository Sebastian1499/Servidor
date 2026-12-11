import { z } from 'zod'

export const CreateInventoryMovementSchema = z.union([
  z.object({
    productId: z.string().min(1),
    type: z.literal('IN'),
    quantity: z.number().finite().positive(),
    note: z.string().optional(),
  }).strict(),
  z.object({
    productId: z.string().min(1),
    type: z.literal('ADJUSTMENT'),
    mode: z.literal('delta'),
    quantity: z.number().finite().refine((value) => value !== 0, 'El ajuste no puede ser cero'),
    note: z.string().optional(),
  }).strict(),
  z.object({
    productId: z.string().min(1),
    type: z.literal('ADJUSTMENT'),
    mode: z.literal('stock'),
    quantity: z.number().finite().nonnegative(),
    note: z.string().optional(),
  }).strict(),
])

export type CreateInventoryMovementInput = z.infer<typeof CreateInventoryMovementSchema>
