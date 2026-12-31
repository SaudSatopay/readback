import type { Metadata, Viewport } from 'next'
import { Big_Shoulders_Stencil, Overpass } from 'next/font/google'
import './globals.css'
import './type.css'
import './motion.css'
import './print.css'

// Paint on the road for the headlines. Everything you read is set in the lettering of highway signs.
const paint = Big_Shoulders_Stencil({ subsets: ['latin'], weight: '900', variable: '--paint' })
const sign = Overpass({ subsets: ['latin'], variable: '--sign' })

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL

export const metadata: Metadata = {
  metadataBase: new URL(site ? `https://${site}` : 'http://localhost:3000'),
  title: 'Readback: see what your client never said',
  description: 'Paste a client’s message. We find what they forgot to tell you, and write the reply that asks.',
}
export const viewport: Viewport = { themeColor: '#0E0F11', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${paint.variable} ${sign.variable}`}>
      <body>{children}</body>
    </html>
  )
}
