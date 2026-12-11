import bcrypt from 'bcryptjs'
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { BusinessError } from '@/lib/business'
import type { RegisterInput } from '@/lib/validators/auth'
import { createInitialAdmin } from '@/scripts/bootstrap-admin.mjs'

export function isLocalSetup(request: Request) {
  if (process.env.NODE_ENV !== 'development') return false
  const host = request.headers.get('host')
  if (!host) return false
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(`http://${host}`).hostname)
  } catch (error) {
    if (error instanceof TypeError) return false
    throw error
  }
}

export async function setupAvailable() {
  const [users, distributors] = await Promise.all([db.user.count(), db.distributor.count()])
  return users === 0 && distributors === 0
}

export async function registerInitialAdmin(input: RegisterInput) {
  return createInitialAdmin(db, {
    distributorName: input.distributorName, name: input.name, email: input.email, password: input.password,
  })
}

export async function registerDistributor(input: RegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, 12)
  try {
    return await db.$transaction(async (tx) => {
      if (await tx.user.count({ where: { isSuperAdmin: true, active: true, distributor: { active: true } } }) === 0) {
        throw new BusinessError('Primero debe configurarse el superadministrador', 409)
      }
      const distributor = await tx.distributor.create({ data: { name: input.distributorName } })
      await tx.user.create({
        data: { name: input.name, email: input.email, passwordHash, role: 'ADMIN', distributorId: distributor.id },
      })
      return { registered: true }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new BusinessError('El correo ya está registrado', 409)
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw new BusinessError('Hubo un conflicto al registrar. Inténtalo nuevamente.', 409)
    }
    throw error
  }
}
