import { BusinessError } from '@/lib/business'

export function validateAuthRequest(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new BusinessError('Se requiere Content-Type: application/json', 415)
  }
  const origin = request.headers.get('origin')
  if (origin) {
    const host = request.headers.get('host')
    const protocol = request.headers.get('x-forwarded-proto') ?? new URL(request.url).protocol.slice(0, -1)
    if (!host || !['http', 'https'].includes(protocol)) throw new BusinessError('Origen no autorizado', 403)
    try {
      if (new URL(`${protocol}://${host}`).origin !== origin) {
        throw new BusinessError('Origen no autorizado', 403)
      }
    } catch (error) {
      if (error instanceof BusinessError) throw error
      if (error instanceof TypeError) throw new BusinessError('Origen no autorizado', 403)
      throw error
    }
  }
}
