import { BusinessError } from '@/lib/business'

export async function readAuthJson(request: Request): Promise<unknown> {
  const maxBytes = 16 * 1024
  const length = request.headers.get('content-length')
  if (length && /^\d+$/.test(length) && Number(length) > maxBytes) {
    throw new BusinessError('La solicitud es demasiado grande', 413)
  }
  const reader = request.body?.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  if (reader) {
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > maxBytes) {
          await reader.cancel()
          throw new BusinessError('La solicitud es demasiado grande', 413)
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch (error) {
    if (error instanceof SyntaxError) throw new BusinessError('El cuerpo debe ser JSON válido')
    throw error
  }
}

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
