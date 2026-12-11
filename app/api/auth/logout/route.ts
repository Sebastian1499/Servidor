import { NextResponse } from 'next/server'
import { clearSession } from '@/lib/auth'
import { validateAuthRequest } from '@/lib/auth-request'
import { BusinessError } from '@/lib/business'

export async function POST(request: Request) {
  try {
    validateAuthRequest(request)
    await clearSession()
    return NextResponse.json({ success: true, data: { authenticated: false } })
  } catch (error) {
    if (error instanceof BusinessError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status })
    }
    console.error('Error al cerrar sesión:', error)
    return NextResponse.json({ success: false, error: 'No se pudo cerrar sesión' }, { status: 500 })
  }
}
