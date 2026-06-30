import type { ReactNode } from 'react'

import AppFooter from './AppFooter'

type AuthShellProps = {
  children: ReactNode
  mainClassName?: string
}

export default function AuthShell({
  children,
  mainClassName = 'px-4 pb-8 pt-10'
}: AuthShellProps) {
  return (
    <div className="app-page app-auth-page">
      <main className={`app-main mx-auto w-full max-w-[1120px] flex-1 ${mainClassName}`}>
        {children}
      </main>
      <AppFooter />
    </div>
  )
}