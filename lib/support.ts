import bcrypt from 'bcryptjs'
import { Prisma } from '@prisma/client'
import { BusinessError } from '@/lib/business'
import { db } from '@/lib/db'
import type { SupportAction } from '@/lib/validators/support'

export async function listDistributors() {
  return db.distributor.findMany({
    orderBy: { name: 'asc' },
    select: {
      id: true, name: true, active: true,
      users: { orderBy: { name: 'asc' }, select: { id: true, name: true, email: true, role: true, active: true, isSuperAdmin: true } },
    },
  })
}

export async function applySupportAction(input: SupportAction) {
  const passwordHash = input.action === 'password' ? await bcrypt.hash(input.password, 12) : null
  try {
    return await db.$transaction(async (tx) => {
      const distributor = await tx.distributor.findFirst({ where: { id: input.distributorId } })
      if (!distributor) throw new BusinessError('Distribuidora no encontrada', 404)
      if (input.action === 'distributor') {
        if (distributor.active === input.active) throw new BusinessError('La distribuidora ya tiene ese estado', 409)
        if (!input.active && await tx.user.count({ where: { distributorId: distributor.id, isSuperAdmin: true } }) > 0) {
          throw new BusinessError('No se puede suspender una distribuidora que tiene un superadministrador', 409)
        }
        await tx.distributor.update({ where: { id: distributor.id }, data: { active: input.active } })
        if (!input.active) {
          await tx.user.updateMany({ where: { distributorId: distributor.id }, data: { sessionVersion: { increment: 1 } } })
        }
        return { updated: true }
      }

      const user = await tx.user.findFirst({
        where: { id: input.userId, distributorId: distributor.id, isSuperAdmin: false },
      })
      if (!user) throw new BusinessError('Usuario no encontrado o protegido', 404)
      if (input.action === 'user') {
        if (user.active === input.active) throw new BusinessError('El usuario ya tiene ese estado', 409)
        const updated = await tx.user.updateMany({
          where: { id: user.id, distributorId: distributor.id, isSuperAdmin: false },
          data: { active: input.active, sessionVersion: { increment: 1 } },
        })
        if (updated.count !== 1) throw new BusinessError('El usuario cambió. Inténtalo nuevamente.', 409)
      } else {
        if (!passwordHash) throw new Error('No se pudo generar la contraseña')
        const updated = await tx.user.updateMany({
          where: { id: user.id, distributorId: distributor.id, isSuperAdmin: false },
          data: { passwordHash, sessionVersion: { increment: 1 } },
        })
        if (updated.count !== 1) throw new BusinessError('El usuario cambió. Inténtalo nuevamente.', 409)
      }
      return { updated: true }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw new BusinessError('Hubo un conflicto con otra operación. Inténtalo nuevamente.', 409)
    }
    throw error
  }
}
