import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Shell } from '@/components/shell'

export const metadata: Metadata = { title: 'My Finance' }
export const viewport: Viewport = { width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className="dark">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  )
}
