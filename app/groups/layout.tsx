import type { ReactNode } from 'react'
import SectionAccessLayout from '@/components/SectionAccessLayout'

export default function GroupsLayout({ children }: { children: ReactNode }) {
  return <SectionAccessLayout permissions={['section.groups.view']}>{children}</SectionAccessLayout>
}
