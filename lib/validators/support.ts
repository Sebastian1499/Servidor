import { z } from 'zod'

const id = z.string().min(1).max(128)
const password = z.string().min(12).refine((value) => new TextEncoder().encode(value).length <= 72)

export const SupportActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('distributor'), distributorId: id, active: z.boolean() }).strict(),
  z.object({ action: z.literal('user'), distributorId: id, userId: id, active: z.boolean() }).strict(),
  z.object({ action: z.literal('password'), distributorId: id, userId: id, password }).strict(),
])

export type SupportAction = z.infer<typeof SupportActionSchema>
