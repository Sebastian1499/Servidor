import bcrypt from 'bcryptjs'
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { BusinessError } from '@/lib/business'
import type { RegisterInput } from '@/lib/validators/auth'

export async function registerDistributor(input: RegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, 12)
  try {
    return await db.$transaction(async (tx) => {
      if (await tx.user.count({ where: { isSuperAdmin: true, active: true, distributor: { active: true } } }) === 0) {
        throw new BusinessError('Primero debe configurarse el superadministrador', 409)
      }
      if (await tx.user.findUnique({ where: { email: input.email } })) {
        throw new BusinessError('El correo ya está registrado', 409)
      }
      await tx.registrationRequest.create({
        data: { distributorName: input.distributorName, name: input.name, email: input.email, passwordHash },
      })
      return { pending: true }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new BusinessError('Ya existe una solicitud pendiente o una cuenta con ese correo', 409)
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw new BusinessError('Hubo un conflicto al registrar. Inténtalo nuevamente.', 409)
    }
    throw error
  }
}
