import type { ReactNode } from 'react'

import AppFooter from './AppFooter'
import AppHeader from './AppHeader'
import AppSidebar from './AppSidebar'

type AppShellWidth = 'default' | 'wide' | 'full'

type AppShellProps = {
  children: ReactNode
  headerContent?: ReactNode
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
        <AppHeader contentWidthClassName={contentWidthClassName} customContent={headerContent} />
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
