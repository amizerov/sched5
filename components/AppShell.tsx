import type { ReactNode } from 'react'
import type { SeriesPlanNavigation } from '@/lib/series-plan-navigation'

import AppFooter from './AppFooter'
import AppHeader from './AppHeader'
import AppSidebar from './AppSidebar'

type AppShellWidth = 'default' | 'wide' | 'full'

type AppShellProps = {
  children: ReactNode
  headerContent?: ReactNode
  seriesPlanNavigation?: SeriesPlanNavigation | null
  width?: AppShellWidth
  pageClassName?: string
  mainClassName?: string
  showFooter?: boolean
}

const SHELL_WIDTH_CLASSNAME: Record<AppShellWidth, string> = {
  default: 'max-w-[1120px]',
  wide: 'max-w-[1400px]',
  full: 'max-w-none'
}

export default function AppShell({
  children,
  headerContent,
  seriesPlanNavigation,
  width = 'default',
  pageClassName,
  mainClassName = 'px-4 pb-8 pt-6',
  showFooter = true
}: AppShellProps) {
  const contentWidthClassName = SHELL_WIDTH_CLASSNAME[width]

  return (
    <div className={`app-page app-layout${pageClassName ? ` ${pageClassName}` : ''}`}>
      <AppSidebar />
      <div className="app-layout-body">
        <AppHeader customContent={headerContent} seriesPlanNavigation={seriesPlanNavigation} />
        <main className="app-main-shell">
          <div className={`app-main mx-auto w-full flex-1 ${contentWidthClassName} ${mainClassName}`}>
            {children}
          </div>
        </main>
        {showFooter ? <AppFooter contentWidthClassName={contentWidthClassName} /> : null}
      </div>
    </div>
  )
}
