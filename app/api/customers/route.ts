import { getBusiness } from '@/lib/api'
import { db } from '@/lib/db'

export async function GET() {
  return getBusiness((distributorId) => db.customer.findMany({
    where: { distributorId, active: true },
    select: { id: true, businessName: true, businessType: true },
    orderBy: { businessName: 'asc' },
  }))
}
