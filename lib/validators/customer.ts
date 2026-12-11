import { z } from 'zod'
import { BusinessType } from '@prisma/client'

export const CreateCustomerSchema = z.object({
  businessName: z.string().min(1, 'Nombre del negocio requerido').max(255),
  businessType: z.enum([
    BusinessType.RESTAURANT,
    BusinessType.SALSAMENTARIA,
    BusinessType.COMIDA_RAPIDA,
    BusinessType.OTRO,
  ]),
  phone: z.string().optional(),
  email: z.string().email('Email inválido').optional().or(z.literal('')),
  address: z.string().optional(),
  creditLimit: z.coerce.number().nonnegative().default(0),
})

export type CreateCustomerInput = z.infer<typeof CreateCustomerSchema>

export const UpdateCustomerSchema = CreateCustomerSchema.partial()

export type UpdateCustomerInput = z.infer<typeof UpdateCustomerSchema>
