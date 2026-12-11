import { postBusiness } from '@/lib/api'
import { registerPayment } from '@/lib/business'
import { CreatePaymentSchema } from '@/lib/validators/sale'

export async function POST(request: Request) {
  return postBusiness(request, CreatePaymentSchema, registerPayment)
}
