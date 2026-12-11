import { cookies } from 'next/headers'
import { jwtVerify } from 'jose'

const SECRET = new TextEncoder().encode(process.env.NEXTAUTH_SECRET || 'dev-secret')

export interface TokenPayload {
  userId: string
  email: string
  distributorId: string
}

export async function verifyAuth() {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('auth-token')?.value

    if (!token) {
      return null
    }

    const verified = await jwtVerify(token, SECRET)
    return verified.payload as TokenPayload
  } catch (error) {
    return null
  }
}

export async function getTenantId() {
  const auth = await verifyAuth()
  if (!auth) {
    throw new Error('Unauthorized')
  }
  return auth.distributorId
}
