import type { MetadataRoute } from 'next'
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Soundwave', short_name: 'Soundwave', description: 'Swipe new music. Vote the charts.',
    start_url: '/', display: 'standalone', orientation: 'portrait',
    background_color: '#0b0c16', theme_color: '#0b0c16',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  }
}
