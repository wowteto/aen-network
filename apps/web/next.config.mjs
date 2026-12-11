/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@aen/shared'],
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.AEN_API_URL || 'http://127.0.0.1:8787'}/api/:path*`,
      },
    ]
  },
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
}

export default nextConfig
