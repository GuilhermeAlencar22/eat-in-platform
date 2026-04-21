import type { NextConfig } from 'next'
import path from 'path'

const nextConfig: NextConfig = {
  allowedDevOrigins: ['192.168.0.11'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
      {
        protocol: 'https',
        hostname: '**.up.railway.app',
        pathname: '/uploads/**',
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
