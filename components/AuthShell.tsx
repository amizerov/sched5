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
    <div className="app-auth-page relative flex min-h-screen flex-col overflow-hidden">
      <img
        src="/msu_bg.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[76px] right-0 z-0 w-[760px] max-w-[64vw] opacity-35"
      />
      <main className={`app-main relative z-10 mx-auto flex w-full max-w-[1120px] flex-1 ${mainClassName}`}>
        {children}
      </main>
      <div className="relative z-10">
        <AppFooter />
      </div>
    </div>
  )
}