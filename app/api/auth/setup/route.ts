import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { validateAuthRequest } from '@/lib/auth-request'
import { BusinessError } from '@/lib/business'
import { reserveLoginAttempt } from '@/lib/login-rate-limit'
import { isLocalSetup, registerInitialAdmin, setupAvailable } from '@/lib/register'
import { RegisterSchema } from '@/lib/validators/auth'
import { InitialSetupError } from '@/scripts/bootstrap-admin.mjs'

export async function GET(request: Request) {
  try {
    return NextResponse.json({ success: true, data: { available: isLocalSetup(request) && await setupAvailable() } })
  } catch (error) {
    console.error('Error al comprobar configuración inicial:', error)
    return NextResponse.json({ success: false, error: 'No se pudo comprobar la configuración inicial' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    if (!isLocalSetup(request)) throw new BusinessError('La configuración web inicial solo está disponible en desarrollo local', 403)
    validateAuthRequest(request)
    let body: unknown
    try { body = await request.json() } catch (error) {
      if (error instanceof SyntaxError) throw new BusinessError('El cuerpo debe ser JSON válido')
      throw error
    }
    const input = RegisterSchema.parse(body)
    if (!reserveLoginAttempt('initial-setup')) throw new BusinessError('Demasiados intentos. Espera 15 minutos.', 429)
    await registerInitialAdmin(input)
    return NextResponse.json({ success: true, data: { registered: true } }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ success: false, error: 'Revisa los datos y la contraseña (mínimo 12 caracteres y máximo 72 bytes)' }, { status: 400 })
    if (error instanceof InitialSetupError) return NextResponse.json({ success: false, error: error.message }, { status: 409 })
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return NextResponse.json({ success: false, error: 'Otra configuración se ejecutó al mismo tiempo. Revisa antes de reintentar.' }, { status: 409 })
    }
    if (error instanceof BusinessError) return NextResponse.json({ success: false, error: error.message }, { status: error.status })
    console.error('Error en configuración inicial:', error)
    return NextResponse.json({ success: false, error: 'No se pudo completar la configuración inicial' }, { status: 500 })
  }
}
