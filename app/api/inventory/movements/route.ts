import { postBusiness } from '@/lib/api'
import { registerInventoryMovement } from '@/lib/business'
import { CreateInventoryMovementSchema } from '@/lib/validators/inventory'

export async function POST(request: Request) {
  return postBusiness(request, CreateInventoryMovementSchema, registerInventoryMovement)
}
