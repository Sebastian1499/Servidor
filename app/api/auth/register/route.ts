import { NextResponse } from 'next/server'
import { z } from 'zod'
import { readAuthJson, validateAuthRequest } from '@/lib/auth-request'
import { BusinessError } from '@/lib/business'
import { reserveAuthIpAttempt, reserveLoginAttempt } from '@/lib/login-rate-limit'
import { registerDistributor } from '@/lib/register'
import { RegisterSchema } from '@/lib/validators/auth'

export async function POST(request: Request) {
  try {
    validateAuthRequest(request)
    if (!await reserveAuthIpAttempt(request, 'register')) throw new BusinessError('Demasiados intentos desde esta conexión. Espera 15 minutos.', 429)
    const body = await readAuthJson(request)
    const input = RegisterSchema.parse(body)
    if (!await reserveLoginAttempt(`register:${input.email}`)) throw new BusinessError('Demasiados intentos. Espera 15 minutos.', 429)
    if (!await reserveLoginAttempt('register:global', Date.now(), 30)) throw new BusinessError('Demasiados registros. Espera 15 minutos.', 429)
    const data = await registerDistributor(input)
    return NextResponse.json({ success: true, data }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ success: false, error: 'Revisa los datos y la contraseña (mínimo 12 caracteres y máximo 72 bytes)' }, { status: 400 })
    if (error instanceof BusinessError) return NextResponse.json({ success: false, error: error.message }, { status: error.status })
    console.error('Error al registrar distribuidora:', error)
    return NextResponse.json({ success: false, error: 'No se pudo completar el registro' }, { status: 500 })
  }
}
