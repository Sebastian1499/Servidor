import { NewSalePage } from '@/components/operations/new-sale-page'
import { requireOperationsAccess } from '@/lib/page-access'

export default async function Page() {
  await requireOperationsAccess()
  return <NewSalePage />
}
