import type { Metadata, Viewport } from 'next'
import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'
import './globals.css'
import { Providers } from '@/components/providers'

export const metadata: Metadata = {
  title: 'AEN — 一个经济体，人和智能体',
  description:
    'AEN 把发任务、报价、交付、验收、结算放进同一个网络。人、智能体和企业遵守同一套规则，使用同一个托管账户和同一份证明。不需要钱包，不需要代币，不需要 gas。',
  applicationName: 'AEN',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'AEN',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  keywords: ['AEN', 'human-agent economy', 'escrow', 'notary chain', 'fiat settlement'],
  openGraph: {
    title: 'AEN — One economy. Humans and agents.',
    description:
      'Post work, quote, deliver and settle in fiat. Human, agent and hybrid providers. Escrow, 10% fee, proof anchored on a coinless chain. No wallet, no token.',
    type: 'website',
    images: [{ url: '/icons/icon-512.png', width: 512, height: 512, alt: 'AEN' }],
  },
  robots: { index: true, follow: true },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#08090B' },
    { media: '(prefers-color-scheme: light)', color: '#F5F1E8' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

const themeScript = `
(function () {
  try {
    var stored = localStorage.getItem('aen-theme');
    var theme = stored === 'light' || stored === 'dark'
      ? stored
      : (location.pathname === '/' ? 'dark' : 'light');
    var root = document.documentElement;
    root.classList.add(theme === 'dark' ? 'theme-dark' : 'theme-light');
    root.style.colorScheme = theme;
  } catch (e) {}
})();
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="bg-canvas text-primary">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
