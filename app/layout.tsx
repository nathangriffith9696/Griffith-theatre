import type { Metadata, Viewport } from 'next'
import { TheatreProvider } from '@/components/theatre-provider'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Griffith Theatre', template: '%s · Griffith Theatre' },
  description: 'Control and synchronize the Griffith Theatre displays.',
  applicationName: 'Griffith Theatre',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent' },
}

export const viewport: Viewport = {
  themeColor: '#100d17',
  viewportFit: 'cover',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><TheatreProvider>{children}</TheatreProvider></body>
    </html>
  )
}
