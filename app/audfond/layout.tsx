import type { ReactNode } from 'react'
import SectionAccessLayout from '@/components/SectionAccessLayout'

export default function AudfondLayout({ children }: { children: ReactNode }) {
  return <SectionAccessLayout permissions={['section.audfond.view']}>{children}</SectionAccessLayout>
}
