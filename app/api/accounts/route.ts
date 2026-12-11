import { getBusiness } from '@/lib/api'
import { outstandingSales } from '@/lib/accounts'

export async function GET() {
  return getBusiness((distributorId) => outstandingSales(distributorId))
}
