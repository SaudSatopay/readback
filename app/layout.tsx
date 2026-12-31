import type { Metadata, Viewport } from 'next'
import { Barlow, Barlow_Condensed } from 'next/font/google'
import './globals.css'
import './motion.css'
import './print.css'

const body = Barlow({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--body' })
const heading = Barlow_Condensed({ subsets: ['latin'], weight: ['700', '800', '900'], variable: '--heading' })

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL

export const metadata: Metadata = {
  metadataBase: new URL(site ? `https://${site}` : 'http://localhost:3000'),
  title: 'Readback: see what your client never said',
  description: 'Paste a client’s message. See what they settled, what you’re about to guess, and the reply that fixes it.',
}
export const viewport: Viewport = { themeColor: '#0E0F11', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable}`}>
      <body>{children}</body>
    </html>
  )
}
