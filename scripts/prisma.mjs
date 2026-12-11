import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import nextEnv from '@next/env'

nextEnv.loadEnvConfig(process.cwd())
const require = createRequire(import.meta.url)
const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
})
if (result.error) console.error('No se pudo iniciar Prisma:', result.error.message)
process.exitCode = result.status ?? 1
