import { notFound } from 'next/navigation'
import { SupportPage } from '@/components/operations/support-page'
import { getActiveUser } from '@/lib/auth'

export default async function Page() {
  const user = await getActiveUser()
  if (!user?.isSuperAdmin) notFound()
  return <SupportPage />
}
