import { z } from 'zod'

const id = z.string().min(1).max(128)
const password = z.string().min(12).refine((value) => new TextEncoder().encode(value).length <= 72)

export const SupportActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('distributor'), distributorId: id, active: z.boolean() }).strict(),
  z.object({ action: z.literal('user'), distributorId: id, userId: id, active: z.boolean() }).strict(),
  z.object({ action: z.literal('password'), distributorId: id, userId: id, password }).strict(),
  z.object({ action: z.literal('approveRegistration'), requestId: id }).strict(),
  z.object({ action: z.literal('rejectRegistration'), requestId: id }).strict(),
  z.object({
    action: z.literal('createUser'),
    distributorId: id,
    name: z.string().trim().min(2).max(255),
    email: z.string().trim().email().max(255).transform((value) => value.toLowerCase()),
    role: z.enum(['MANAGER', 'STAFF']),
    password,
  }).strict(),
])

export type SupportAction = z.infer<typeof SupportActionSchema>
