import type { NextConfig } from 'next'

const config: NextConfig = {
  reactStrictMode: true,
  pageExtensions: ['ts', 'tsx'],
  typescript: {
    tsconfigPath: './tsconfig.json',
  },
}

export default config
