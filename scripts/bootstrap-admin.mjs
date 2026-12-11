import bcrypt from 'bcryptjs'
import { Prisma } from '@prisma/client'
import { z } from 'zod'

const inputSchema = z.object({
  distributorName: z.string().trim().min(2).max(255),
  name: z.string().trim().min(2).max(255),
  email: z.string().trim().email().max(255).transform((value) => value.toLowerCase()),
  password: z.string().min(12).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
}).strict()

export class InitialSetupError extends Error {
  constructor() {
    super('La base de datos ya tiene usuarios o distribuidoras; no se puede repetir la configuración inicial.')
  }
}

export async function createInitialAdmin(prisma, input) {
  const valid = inputSchema.parse(input)
  const passwordHash = await bcrypt.hash(valid.password, 12)
  return prisma.$transaction(async (tx) => {
    if (await tx.user.count() > 0 || await tx.distributor.count() > 0) {
      throw new InitialSetupError()
    }
    const distributor = await tx.distributor.create({ data: { name: valid.distributorName } })
    return tx.user.create({
      data: { name: valid.name, email: valid.email, passwordHash, role: 'ADMIN', isSuperAdmin: true, distributorId: distributor.id },
      select: { id: true, email: true },
    })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
}
