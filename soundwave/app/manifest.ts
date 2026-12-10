import type { MetadataRoute } from 'next'
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Votune', short_name: 'Votune', description: 'Swipe new music. Vote the charts.',
    start_url: '/', display: 'standalone', orientation: 'portrait',
    background_color: '#0b0c16', theme_color: '#0b0c16',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
