import { redirect } from 'next/navigation'
import { getActiveUser } from '@/lib/auth'
import { canManageOperations } from '@/lib/permissions'

export async function requireOperationsAccess() {
  const user = await getActiveUser()
  if (!user) redirect('/auth/login')
  if (!canManageOperations(user)) redirect('/inventory')
}
