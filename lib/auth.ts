import { cookies } from 'next/headers'
import { errors, jwtVerify, SignJWT } from 'jose'
import { db } from '@/lib/db'

const SESSION_SECONDS = 8 * 60 * 60

function secretKey() {
  const secret = process.env.NEXTAUTH_SECRET
  if (!secret || new TextEncoder().encode(secret).length < 32) {
    throw new Error('NEXTAUTH_SECRET debe tener al menos 32 bytes')
  }
  return new TextEncoder().encode(secret)
}

export interface TokenPayload {
  userId: string
  email: string
  distributorId: string
  sessionVersion: number
}

export async function verifyAuth() {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('auth-token')?.value

    if (!token) {
      return null
    }

    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ['HS256'],
      issuer: 'inventario-app',
      audience: 'inventario-app',
      requiredClaims: ['exp', 'iat'],
    })
    if (
      typeof payload.userId !== 'string' || !payload.userId ||
      typeof payload.email !== 'string' || !payload.email ||
      typeof payload.distributorId !== 'string' || !payload.distributorId ||
      typeof payload.sessionVersion !== 'number' || !Number.isSafeInteger(payload.sessionVersion) || payload.sessionVersion < 0
    ) {
      return null
    }
    return { userId: payload.userId, email: payload.email, distributorId: payload.distributorId, sessionVersion: payload.sessionVersion }
  } catch (error) {
    if (error instanceof errors.JOSEError) return null
    throw error
  }
}

export async function createSession(payload: TokenPayload) {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer('inventario-app')
    .setAudience('inventario-app')
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(secretKey())
  const cookieStore = await cookies()
  cookieStore.set('auth-token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  })
}

export async function clearSession() {
  const cookieStore = await cookies()
  cookieStore.set('auth-token', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}

export async function getActiveUser() {
  const auth = await verifyAuth()
  if (!auth) return null
  return db.user.findFirst({
    where: {
      id: auth.userId, distributorId: auth.distributorId, active: true,
      sessionVersion: auth.sessionVersion, distributor: { active: true },
    },
    select: { id: true, distributorId: true, role: true, isSuperAdmin: true, sessionVersion: true },
  })
}

export async function getTenantId() {
  const user = await getActiveUser()
  if (!user) {
    throw new Error('Unauthorized')
  }
  return user.distributorId
}
