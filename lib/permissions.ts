import type { UserRole } from '@prisma/client'

export type AccessUser = { role: UserRole; isSuperAdmin: boolean }

export function canManageOperations(user: AccessUser) {
  return user.isSuperAdmin || user.role === 'ADMIN' || user.role === 'MANAGER'
}

export function canViewInventory(user: AccessUser) {
  return canManageOperations(user) || user.role === 'STAFF'
}
