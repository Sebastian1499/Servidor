import { NextResponse } from 'next/server'
import { getActiveUser } from '@/lib/auth'
import { listRegistrationRequests } from '@/lib/support'

export async function GET() {
  try {
    const user = await getActiveUser()
    if (!user) return NextResponse.json({ success: false, error: 'Autenticación requerida' }, { status: 401 })
    if (!user.isSuperAdmin) return NextResponse.json({ success: false, error: 'Acceso reservado al superadministrador' }, { status: 403 })
    return NextResponse.json({ success: true, data: await listRegistrationRequests() })
  } catch (error) {
    console.error('Error al consultar solicitudes:', error)
    return NextResponse.json({ success: false, error: 'No se pudieron consultar las solicitudes' }, { status: 500 })
  }
}
