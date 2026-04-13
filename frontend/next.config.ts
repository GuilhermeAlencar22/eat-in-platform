import type { NextConfig } from 'next'
import path from 'path'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
  transpilePackages: ['@eatin/shared'],
  webpack(config) {
    config.resolve.alias['@eatin/shared'] = path.resolve(
      __dirname,
      '../packages/shared/src/index.ts'
    )
    return config
  },
}

export default nextConfig
