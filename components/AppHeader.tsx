'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { logoutAction } from '@/lib/auth/actions'

type AppHeaderProps = {
  contentWidthClassName?: string
}

const navigation = [
  { href: '/schedule/timetable', label: 'Главная' },
  { href: '/schedule/audiences', label: 'Составы' },
  { href: '/audfond', label: 'Аудитории' },
  { href: '/educplans', label: 'Учебные планы' }
]

const navLinkClassName = 'app-nav-link app-focus-ring rounded-md px-3 py-2'
const activeNavLinkClassName = 'app-nav-link app-nav-active app-focus-ring rounded-md px-3 py-2 shadow-sm'

function isActivePath(pathname: string, href: string): boolean {
  return href === '/schedule/timetable'
    ? pathname === href || pathname.startsWith(`${href}/`)
    : pathname === href || pathname.startsWith(`${href}/`)
}

export default function AppHeader({ contentWidthClassName = 'max-w-[1120px]' }: AppHeaderProps) {
  const pathname = usePathname()

  return (
    <header className="app-shell-header">
      <div className={`mx-auto flex h-16 w-full ${contentWidthClassName} items-center justify-between gap-4 px-4`}>
        <div className="flex min-w-0 items-center gap-7">
          <Link href="/schedule/timetable" className="app-focus-ring flex min-w-0 items-center gap-3 rounded-md">
            <img src="/images/logo/znak-NIVC-110x100.jpg" alt="Логотип НИВЦ МГУ" className="h-10 w-11 object-contain" />
            <span className="hidden min-w-0 text-sm font-semibold leading-5 text-black sm:block">
              АИС &quot;Расписание&quot;
            </span>
          </Link>

          <nav aria-label="Основная навигация" className="flex items-center gap-1 text-sm font-medium">
            {navigation.map(({ href, label }) => {
              const active = isActivePath(pathname, href)
              return (
                <Link key={href} href={href} className={active ? activeNavLinkClassName : navLinkClassName} aria-current={active ? 'page' : undefined}>
                  {label}
                </Link>
              )
            })}
          </nav>
        </div>

        <form action={logoutAction}>
          <button type="submit" className="app-shell-button app-focus-ring inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-md px-4 text-sm font-semibold shadow-sm">
            Выход
          </button>
        </form>
      </div>
    </header>
  )
}
