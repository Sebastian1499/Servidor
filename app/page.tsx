import { OperationsShell } from '@/components/operations/shell'
import { SummaryPage } from '@/components/operations/summary-page'
import { getActiveUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { canManageOperations } from '@/lib/permissions'

export default async function Home() {
  const user = await getActiveUser()
  if (!user) redirect('/auth/login')
  if (!canManageOperations(user)) redirect('/inventory')
  return <OperationsShell isSuperAdmin={user.isSuperAdmin} canManage><SummaryPage /></OperationsShell>
}
