import { OperationsShell } from '@/components/operations/shell'
import { getActiveUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { canManageOperations } from '@/lib/permissions'

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await getActiveUser()
  if (!user) redirect('/auth/login')
  return <OperationsShell isSuperAdmin={user.isSuperAdmin} canManage={canManageOperations(user)}>{children}</OperationsShell>
}
