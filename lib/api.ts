import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { getActiveUser } from '@/lib/auth'
import { BusinessError } from '@/lib/business'
import { canManageOperations, canViewInventory } from '@/lib/permissions'

function serialize(value: unknown): unknown {
  if (value instanceof Prisma.Decimal) {
    const number = value.toNumber()
    if (!Number.isFinite(number) || !new Prisma.Decimal(number).equals(value)) {
      throw new Error('Un importe no se puede representar con precisión en la respuesta')
    }
    return number
  }
  if (Array.isArray(value)) return value.map(serialize)
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, serialize(item)]))
  }
  return value
}

async function activeTenant(access: 'manage' | 'inventory' = 'manage') {
  const user = await getActiveUser()
  if (!user) throw new BusinessError('Autenticación requerida o usuario no autorizado', 401)
  if (!(access === 'inventory' ? canViewInventory(user) : canManageOperations(user))) {
    throw new BusinessError('No tienes permiso para realizar esta operación', 403)
  }
  return user.distributorId
}

function errorResponse(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json({ success: false, error: 'Datos inválidos', details: error.flatten() }, { status: 400 })
  }
  if (error instanceof BusinessError) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status })
  }
  console.error('Error al procesar la solicitud:', error)
  return NextResponse.json({ success: false, error: 'Error interno al procesar la solicitud' }, { status: 500 })
}

export async function getBusiness(action: (distributorId: string) => Promise<unknown>, access: 'manage' | 'inventory' = 'manage') {
  try {
    const distributorId = await activeTenant(access)
    const data = await action(distributorId)
    return NextResponse.json({ success: true, data: serialize(data) }, { status: 200 })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function postBusiness<T>(
  request: Request,
  schema: z.ZodType<T>,
  action: (distributorId: string, input: T) => Promise<unknown>,
) {
  try {
    const distributorId = await activeTenant()
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      throw new BusinessError('Se requiere Content-Type: application/json', 415)
    }
    let body: unknown
    try {
      body = await request.json()
    } catch (error) {
      if (error instanceof SyntaxError) throw new BusinessError('El cuerpo debe ser JSON válido')
      throw error
    }
    const input = schema.parse(body)
    const data = await action(distributorId, input)
    return NextResponse.json({ success: true, data: serialize(data) }, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
