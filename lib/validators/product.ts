import { z } from 'zod'

const price = z.number().finite().positive('El precio debe ser mayor a 0')
  .max(Number.MAX_SAFE_INTEGER / 100)
  .refine((value) => /^\d+(\.\d{1,2})?$/.test(String(value)), 'Máximo dos decimales')

export const CreateProductSchema = z.object({
  sku: z.string().trim().min(1, 'SKU requerido').max(100),
  name: z.string().trim().min(1, 'Nombre requerido').max(255),
  unit: z.string().trim().min(1, 'Unidad requerida').max(50),
  costPrice: price,
  salePrice: price,
}).strict()

export type CreateProductInput = z.infer<typeof CreateProductSchema>

export const UpdateProductPricesSchema = CreateProductSchema.pick({ costPrice: true, salePrice: true })

export const UpdateProductSchema = CreateProductSchema.partial()

export type UpdateProductInput = z.infer<typeof UpdateProductSchema>
