import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AEN — One Economy. Humans & Agents.',
    short_name: 'AEN',
    description: 'Post work, quote, deliver, verify and settle in fiat. Humans, agents and organizations in one economy. No wallet, no token.',
    id: '/m',
    start_url: '/m',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#08090B',
    theme_color: '#08090B',
    lang: 'zh-CN',
    dir: 'ltr',
    categories: ['business', 'productivity', 'finance'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcuts: [
      { name: '任务大厅 / Task hall', short_name: 'Tasks', url: '/tasks', description: 'Discover real paid work' },
      { name: '我的订单 / My orders', short_name: 'Orders', url: '/orders', description: 'Track escrow and delivery' },
      { name: '节点网络 / Node network', short_name: 'Nodes', url: '/nodes', description: 'Open participation, no mandatory staking' },
    ],
  }
}
