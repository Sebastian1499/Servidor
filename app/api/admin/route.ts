import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getActiveUser } from '@/lib/auth'
import { readAuthJson, validateAuthRequest } from '@/lib/auth-request'
import { BusinessError } from '@/lib/business'
import { applySupportAction, listDistributors } from '@/lib/support'
import { SupportActionSchema } from '@/lib/validators/support'

async function authorize() {
  const user = await getActiveUser()
  if (!user) throw new BusinessError('Autenticación requerida', 401)
  if (!user.isSuperAdmin) throw new BusinessError('Acceso reservado al superadministrador', 403)
  return user
}

function failure(error: unknown) {
  if (error instanceof z.ZodError) return NextResponse.json({ success: false, error: 'Revisa los datos; la contraseña debe tener entre 12 caracteres y 72 bytes' }, { status: 400 })
  if (error instanceof BusinessError) return NextResponse.json({ success: false, error: error.message }, { status: error.status })
  console.error('Error en soporte de plataforma:', error)
  return NextResponse.json({ success: false, error: 'No se pudo completar la operación de soporte' }, { status: 500 })
}

export async function GET() {
  try {
    await authorize()
    return NextResponse.json({ success: true, data: await listDistributors() })
  } catch (error) { return failure(error) }
}

export async function POST(request: Request) {
  try {
    const user = await authorize()
    validateAuthRequest(request)
    const body = await readAuthJson(request)
    const data = await applySupportAction(user.id, SupportActionSchema.parse(body))
    return NextResponse.json({ success: true, data })
  } catch (error) { return failure(error) }
}
