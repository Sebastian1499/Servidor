import { z } from 'zod'

export const CreateProductSchema = z.object({
  sku: z.string().min(1, 'SKU requerido').max(100),
  name: z.string().min(1, 'Nombre requerido').max(255),
  unit: z.string().min(1, 'Unidad requerida').max(50),
  costPrice: z.coerce.number().positive('Precio de costo debe ser positivo'),
  salePrice: z.coerce.number().positive('Precio de venta debe ser positivo'),
})

export type CreateProductInput = z.infer<typeof CreateProductSchema>

export const UpdateProductSchema = CreateProductSchema.partial()

export type UpdateProductInput = z.infer<typeof UpdateProductSchema>
