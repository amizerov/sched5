import type { ReactNode } from 'react'
import SectionAccessLayout from '@/components/SectionAccessLayout'

export default function ReportsLayout({ children }: { children: ReactNode }) {
  return (
    <SectionAccessLayout permissions={['section.reports.view', 'section.audfond.view']}>
      {children}
    </SectionAccessLayout>
  )
}
