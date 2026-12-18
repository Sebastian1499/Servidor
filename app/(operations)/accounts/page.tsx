import { AccountsPage } from '@/components/operations/accounts-page'
import { requireOperationsAccess } from '@/lib/page-access'

export default async function Page() {
  await requireOperationsAccess()
  return <AccountsPage />
}
