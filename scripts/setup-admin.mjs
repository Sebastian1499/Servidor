import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { PrismaClient } from '@prisma/client'
import nextEnv from '@next/env'
import { ZodError } from 'zod'
import { createInitialAdmin } from './bootstrap-admin.mjs'

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error('Ejecuta este comando en la terminal interactiva de VS Code.')
  process.exit(1)
}

nextEnv.loadEnvConfig(process.cwd())
const prisma = new PrismaClient()
let hidden = false
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!hidden) process.stdout.write(chunk)
    callback()
  },
})
const rl = createInterface({ input: process.stdin, output, terminal: true })
const controller = new AbortController()
rl.on('SIGINT', () => controller.abort())

async function ask(question, secret = false) {
  if (secret) process.stdout.write(question)
  hidden = secret
  try {
    return await rl.question(secret ? '' : question, { signal: controller.signal })
  } finally {
    hidden = false
    if (secret) process.stdout.write('\n')
  }
}

try {
  if (await prisma.user.count() > 0 || await prisma.distributor.count() > 0) {
    throw new Error('La base de datos ya tiene usuarios o distribuidoras; no se puede repetir la configuración inicial.')
  }
  console.log('Configuración inicial: crea tu distribuidora y el superadministrador.')
  const distributorName = await ask('Nombre de la distribuidora: ')
  const name = await ask('Nombre del superadministrador: ')
  const email = await ask('Correo del superadministrador: ')
  console.log('La contraseña no se mostrará. Usa al menos 12 caracteres y máximo 72 bytes.')
  const password = await ask('Contraseña: ', true)
  const confirmation = await ask('Repite la contraseña: ', true)
  if (password !== confirmation) throw new Error('Las contraseñas no coinciden.')
  await createInitialAdmin(prisma, { distributorName, name, email, password })
  console.log('Superadministrador creado. Ya puedes iniciar sesión en /auth/login.')
} catch (error) {
  if (error instanceof ZodError) {
    console.error('Datos inválidos: revisa los nombres, el correo y la longitud de la contraseña.')
  } else if (error?.name === 'AbortError') {
    console.error('Configuración cancelada.')
  } else if (error?.code === 'P2034') {
    console.error('Otra configuración se ejecutó al mismo tiempo. Revisa la base de datos antes de reintentar.')
  } else if (error?.name?.startsWith('PrismaClient')) {
    console.error('No se pudo acceder a la base de datos. Revisa DATABASE_URL y PostgreSQL.')
  } else {
    console.error(error instanceof Error ? error.message : 'No se pudo completar la configuración.')
  }
  process.exitCode = 1
} finally {
  rl.close()
  await prisma.$disconnect()
}
