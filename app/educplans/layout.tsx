import type { ReactNode } from 'react'
import SectionAccessLayout from '@/components/SectionAccessLayout'

export default function EducplansLayout({ children }: { children: ReactNode }) {
  return <SectionAccessLayout permissions={['section.educplans.view']}>{children}</SectionAccessLayout>
}
