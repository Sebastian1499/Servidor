import { InventoryPage } from '@/components/operations/inventory-page'
import { getActiveUser } from '@/lib/auth'
import { canManageOperations } from '@/lib/permissions'
import { redirect } from 'next/navigation'

export default async function Page() {
  const user = await getActiveUser()
  if (!user) redirect('/auth/login')
  return <InventoryPage canManage={canManageOperations(user)} />
}
