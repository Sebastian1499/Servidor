import bcrypt from 'bcryptjs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { clearSession, getActiveUser } from '@/lib/auth'
import { validateAuthRequest } from '@/lib/auth-request'
import { BusinessError } from '@/lib/business'
import { db } from '@/lib/db'
import { clearLoginAttempts, reserveLoginAttempt } from '@/lib/login-rate-limit'

const schema = z.object({
  currentPassword: z.string().min(1).refine((value) => new TextEncoder().encode(value).length <= 72),
  newPassword: z.string().min(12).refine((value) => new TextEncoder().encode(value).length <= 72),
  confirmPassword: z.string(),
}).strict().refine((value) => value.newPassword === value.confirmPassword)

export async function POST(request: Request) {
  try {
    const user = await getActiveUser()
    if (!user) throw new BusinessError('Autenticación requerida', 401)
    validateAuthRequest(request)
    let body: unknown
    try { body = await request.json() } catch (error) {
      if (error instanceof SyntaxError) throw new BusinessError('El cuerpo debe ser JSON válido')
      throw error
    }
    const input = schema.parse(body)
    const limitKey = `password:${user.id}`
    if (!reserveLoginAttempt(limitKey)) throw new BusinessError('Demasiados intentos. Espera 15 minutos.', 429)
    const stored = await db.user.findFirst({
      where: { id: user.id, distributorId: user.distributorId, active: true, sessionVersion: user.sessionVersion, distributor: { active: true } },
      select: { passwordHash: true },
    })
    if (!stored) throw new BusinessError('La sesión ya no está activa', 401)
    if (!await bcrypt.compare(input.currentPassword, stored.passwordHash)) throw new BusinessError('La contraseña actual no es correcta', 401)
    if (await bcrypt.compare(input.newPassword, stored.passwordHash)) throw new BusinessError('La nueva contraseña debe ser diferente')
    const passwordHash = await bcrypt.hash(input.newPassword, 12)
    const updated = await db.user.updateMany({
      where: { id: user.id, distributorId: user.distributorId, active: true, sessionVersion: user.sessionVersion, distributor: { active: true } },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    })
    if (updated.count !== 1) throw new BusinessError('La cuenta cambió. Inicia sesión e inténtalo de nuevo.', 409)
    clearLoginAttempts(limitKey)
    try {
      await clearSession()
    } catch (error) {
      console.error('Contraseña cambiada; no se pudo borrar la cookie:', error)
      return NextResponse.json({ success: false, error: 'La contraseña cambió, pero no se pudo borrar la cookie. Inicia sesión con la nueva contraseña.' }, { status: 500 })
    }
    return NextResponse.json({ success: true, data: { updated: true } })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ success: false, error: 'Revisa las contraseñas: mínimo 12 caracteres y máximo 72 bytes para la nueva.' }, { status: 400 })
    if (error instanceof BusinessError) return NextResponse.json({ success: false, error: error.message }, { status: error.status })
    console.error('Error al cambiar contraseña:', error)
    return NextResponse.json({ success: false, error: 'No se pudo cambiar la contraseña' }, { status: 500 })
  }
}
