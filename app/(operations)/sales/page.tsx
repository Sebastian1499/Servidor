import { SalesPage } from '@/components/operations/sales-page'
import { requireOperationsAccess } from '@/lib/page-access'

export default async function Page() {
  await requireOperationsAccess()
  return <SalesPage />
}
