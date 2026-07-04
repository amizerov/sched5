import type { ReactNode } from 'react'

import AppFooter from './AppFooter'
import AppHeader from './AppHeader'
import AppSidebar from './AppSidebar'

type AppShellWidth = 'default' | 'wide'

type AppShellProps = {
  children: ReactNode
  width?: AppShellWidth
  pageClassName?: string
  mainClassName?: string
}

const SHELL_WIDTH_CLASSNAME: Record<AppShellWidth, string> = {
  default: 'max-w-[1120px]',
  wide: 'max-w-[1400px]'
}

export default function AppShell({
  children,
  width = 'default',
  pageClassName,
  mainClassName = 'px-4 pb-8 pt-6'
}: AppShellProps) {
  const contentWidthClassName = SHELL_WIDTH_CLASSNAME[width]

  return (
    <div className={`app-page app-layout${pageClassName ? ` ${pageClassName}` : ''}`}>
      <AppSidebar />
      <div className="app-layout-body">
        <AppHeader contentWidthClassName={contentWidthClassName} />
        <main className="app-main-shell">
          <div className={`app-main mx-auto w-full flex-1 ${contentWidthClassName} ${mainClassName}`}>
            {children}
          </div>
        </main>
        <AppFooter contentWidthClassName={contentWidthClassName} />
      </div>
    </div>
  )
}