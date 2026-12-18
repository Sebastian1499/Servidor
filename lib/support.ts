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

export async function listRegistrationRequests() {
  return db.registrationRequest.findMany({
    orderBy: { createdAt: 'asc' },
    select: { id: true, distributorName: true, name: true, email: true, createdAt: true },
  })
}

export async function applySupportAction(actorId: string, input: SupportAction) {
  const passwordHash = input.action === 'password' || input.action === 'createUser' ? await bcrypt.hash(input.password, 12) : null
  try {
    return await db.$transaction(async (tx) => {
      const audit = (overrides: { distributorId?: string; userId?: string } = {}) => tx.supportAudit.create({
        data: {
          actorId,
          action: input.action,
          distributorId: overrides.distributorId ?? ('distributorId' in input ? input.distributorId : null),
          userId: overrides.userId ?? ('userId' in input ? input.userId : null),
          requestId: 'requestId' in input ? input.requestId : null,
          active: 'active' in input ? input.active : null,
        },
      })
      if (input.action === 'approveRegistration' || input.action === 'rejectRegistration') {
        const request = await tx.registrationRequest.findUnique({ where: { id: input.requestId } })
        if (!request) throw new BusinessError('Solicitud no encontrada o ya procesada', 404)
        const removed = await tx.registrationRequest.deleteMany({ where: { id: request.id } })
        if (removed.count !== 1) throw new BusinessError('La solicitud ya fue procesada', 409)
        if (input.action === 'approveRegistration') {
          const distributor = await tx.distributor.create({ data: { name: request.distributorName } })
          const user = await tx.user.create({
            data: { distributorId: distributor.id, name: request.name, email: request.email, passwordHash: request.passwordHash, role: 'MANAGER' },
          })
          await audit({ distributorId: distributor.id, userId: user.id })
        } else {
          await audit()
        }
        return { processed: true }
      }
      const distributor = await tx.distributor.findFirst({ where: { id: input.distributorId } })
      if (!distributor) throw new BusinessError('Distribuidora no encontrada', 404)
      if (input.action === 'createUser') {
        if (!distributor.active) throw new BusinessError('No se pueden crear usuarios para una distribuidora suspendida', 409)
        if (!passwordHash) throw new Error('No se pudo generar la contraseña')
        const user = await tx.user.create({
          data: { distributorId: distributor.id, name: input.name, email: input.email, role: input.role, passwordHash },
        })
        await audit({ userId: user.id })
        return { created: true }
      }
      if (input.action === 'distributor') {
        if (distributor.active === input.active) throw new BusinessError('La distribuidora ya tiene ese estado', 409)
        if (!input.active && await tx.user.count({ where: { distributorId: distributor.id, isSuperAdmin: true } }) > 0) {
          throw new BusinessError('No se puede suspender una distribuidora que tiene un superadministrador', 409)
        }
        await tx.distributor.update({ where: { id: distributor.id }, data: { active: input.active } })
        if (!input.active) {
          await tx.user.updateMany({ where: { distributorId: distributor.id }, data: { sessionVersion: { increment: 1 } } })
        }
        await audit()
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
      await audit()
      return { updated: true }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new BusinessError('El correo ya está registrado', 409)
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw new BusinessError('Hubo un conflicto con otra operación. Inténtalo nuevamente.', 409)
    }
    throw error
  }
}
