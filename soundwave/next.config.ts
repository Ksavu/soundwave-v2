import type { NextConfig } from 'next'
const nextConfig: NextConfig = {
  images: { remotePatterns: [{ protocol: 'https', hostname: 'image.mux.com' }, { protocol: 'https', hostname: '*.supabase.co' }] },
  // votune.space/@lonek → artist page
  async rewrites() { return [{ source: '/@:handle', destination: '/a/:handle' }] },
}
export default nextConfig
