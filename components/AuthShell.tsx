import type { ReactNode } from 'react'

import AppFooter from './AppFooter'

type AuthShellProps = {
  children: ReactNode
  mainClassName?: string
}

export default function AuthShell({
  children,
  mainClassName = 'px-4 py-8'
}: AuthShellProps) {
  return (
    <div className="app-auth-page flex min-h-screen flex-col">
      <main className={`app-main mx-auto flex w-full max-w-[1120px] flex-1 ${mainClassName}`}>
        {children}
      </main>
      <AppFooter />
    </div>
  )
}