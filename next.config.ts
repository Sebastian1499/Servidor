import type { Config } from 'next'

const config: Config = {
  reactStrictMode: true,
  pageExtensions: ['ts', 'tsx'],
  typescript: {
    tsconfigPath: './tsconfig.json',
  },
}

export default config
