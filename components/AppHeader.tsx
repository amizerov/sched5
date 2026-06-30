'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { logoutAction } from '@/lib/auth/actions'

const navigation = [
  { href: '/schedule/timetable', label: 'Главная' },
  { href: '/schedule/audiences', label: 'Составы' },
  { href: '/audfond', label: 'Аудитории' },
  { href: '/educplans', label: 'Учебные планы' }
]

const navLinkClassName = 'rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const activeNavLinkClassName = 'rounded-md bg-[#eaf3fb] px-3 py-2 text-[#2f6f9f] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'

function isActivePath(pathname: string, href: string): boolean {
  return href === '/schedule/timetable'
    ? pathname === href || pathname.startsWith(`${href}/`)
    : pathname === href || pathname.startsWith(`${href}/`)
}

export default function AppHeader() {
  const pathname = usePathname()

  return (
    <header className="border-b border-[#e2e8f0] bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between gap-4 px-4">
        <div className="flex min-w-0 items-center gap-7">
          <Link href="/schedule/timetable" className="flex min-w-0 items-center gap-3 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2">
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
          <button type="submit" className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2">
            Выход
          </button>
        </form>
      </div>
    </header>
  )
}
