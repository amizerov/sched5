import type { Metadata, Viewport } from 'next'
import MaxAppShell from '@/components/max/MaxAppShell'
import { MaxBridgeProvider } from '@/components/max/MaxBridgeProvider'
import './max.css'

export const metadata: Metadata = {
  title: 'Расписание студента',
  description: 'Мобильное расписание студента АИС «Расписание» для платформы MAX'
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f4f6fb'
}

export default function MaxLayout({ children }: { children: React.ReactNode }) {
  return (
    <MaxBridgeProvider>
      <MaxAppShell>{children}</MaxAppShell>
    </MaxBridgeProvider>
  )
}
