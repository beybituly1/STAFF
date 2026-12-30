import type { Metadata, Viewport } from 'next'
import './globals.css'
import { InstallProvider } from './install'
export const metadata: Metadata = {
  title: 'Staff Boom · Смены команды',
  description: 'Закрытая команда. График, замены и обмен сменами.',
  applicationName: 'Staff Boom',
  manifest: '/staff.webmanifest',
  appleWebApp: { capable: true, title: 'Staff Boom', statusBarStyle: 'default' },
  icons: { icon: '/art/icon192.png', apple: '/art/icon192.png' },
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#40251d',
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <InstallProvider>{children}</InstallProvider>
      </body>
    </html>
  )
}
