import { OperationsShell } from '@/components/operations/shell'
import { SummaryPage } from '@/components/operations/summary-page'
import { getActiveUser } from '@/lib/auth'
import { redirect } from 'next/navigation'

export default async function Home() {
  const user = await getActiveUser()
  if (!user) redirect('/auth/login')
  return <OperationsShell isSuperAdmin={user.isSuperAdmin}><SummaryPage /></OperationsShell>
}
