import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'

const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 5

function rateLimitKey(value: string) {
  const secret = process.env.NEXTAUTH_SECRET
  if (!secret || new TextEncoder().encode(secret).length < 32) {
    throw new Error('NEXTAUTH_SECRET debe tener al menos 32 bytes')
  }
  return createHmac('sha256', secret).update(value).digest('hex')
}

export async function reserveLoginAttempt(value: string, now = Date.now(), limit = MAX_ATTEMPTS): Promise<boolean> {
  const key = rateLimitKey(value)
  const current = new Date(now)
  const expiresAt = new Date(now + WINDOW_MS)
  await db.authRateLimit.deleteMany({ where: { expiresAt: { lte: current } } })
  const rows = await db.$queryRaw<{ attempts: number }[]>(Prisma.sql`
    INSERT INTO "auth_rate_limits" ("key", "attempts", "expiresAt")
    VALUES (${key}, 1, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE WHEN "auth_rate_limits"."expiresAt" <= ${current} THEN 1 ELSE "auth_rate_limits"."attempts" + 1 END,
      "expiresAt" = CASE WHEN "auth_rate_limits"."expiresAt" <= ${current} THEN ${expiresAt} ELSE "auth_rate_limits"."expiresAt" END
    WHERE "auth_rate_limits"."expiresAt" <= ${current} OR "auth_rate_limits"."attempts" < ${limit}
    RETURNING "attempts"
  `)
  return rows.length === 1
}

export async function clearLoginAttempts(value: string) {
  await db.authRateLimit.deleteMany({ where: { key: rateLimitKey(value) } })
}

export async function reserveAuthIpAttempt(request: Request, action: 'login' | 'register' | 'password'): Promise<boolean> {
  if (process.env.NODE_ENV !== 'production') return true
  if (process.env.AUTH_TRUST_PROXY !== 'railway') {
    throw new Error('Configura AUTH_TRUST_PROXY=railway para proteger autenticación en producción')
  }
  const ip = request.headers.get('x-real-ip')
  const version = ip ? isIP(ip) : 0
  if (!ip || !version || ip.includes('%')) {
    throw new Error('El proxy confiable no proporcionó una IP válida')
  }
  const canonical = version === 6 ? new URL(`http://[${ip}]/`).hostname.slice(1, -1) : ip
  return reserveLoginAttempt(`ip:${action}:${canonical}`, Date.now(), 50)
}
