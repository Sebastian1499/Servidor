import bcrypt from 'bcryptjs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createSession } from '@/lib/auth'
import { readAuthJson, validateAuthRequest } from '@/lib/auth-request'
import { BusinessError } from '@/lib/business'
import { db } from '@/lib/db'
import { clearLoginAttempts, reserveAuthIpAttempt, reserveLoginAttempt } from '@/lib/login-rate-limit'
import { LoginSchema } from '@/lib/validators/auth'

const dummyHash = bcrypt.hashSync('verificacion-sin-cuenta', 12)

export async function POST(request: Request) {
  try {
    validateAuthRequest(request)
    if (!await reserveAuthIpAttempt(request, 'login')) {
      throw new BusinessError('Demasiados intentos desde esta conexión. Espera 15 minutos.', 429)
    }
    const body = await readAuthJson(request)
    const input = LoginSchema.parse(body)
    if (!await reserveLoginAttempt(input.email)) {
      throw new BusinessError('Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.', 429)
    }
    const user = await db.user.findUnique({ where: { email: input.email }, include: { distributor: true } })
    const matches = await bcrypt.compare(input.password, user?.passwordHash ?? dummyHash)
    if (!user || !user.active || !user.distributor.active || !matches) throw new BusinessError('Correo o contraseña incorrectos o cuenta inactiva', 401)
    await clearLoginAttempts(input.email)
    await createSession({ userId: user.id, email: user.email, distributorId: user.distributorId, sessionVersion: user.sessionVersion })
    return NextResponse.json({ success: true, data: { authenticated: true } })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ success: false, error: 'Ingresa un correo y una contraseña válidos' }, { status: 400 })
    }
    if (error instanceof BusinessError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status })
    }
    console.error('Error al iniciar sesión:', error)
    return NextResponse.json({ success: false, error: 'No se pudo iniciar sesión. Inténtalo más tarde.' }, { status: 500 })
  }
}
