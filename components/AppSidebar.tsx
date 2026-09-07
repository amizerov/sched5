'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronLeft,
  Home,
  LayoutGrid,
  Settings,
  Users,
  type LucideIcon
} from 'lucide-react'
import { useScheduleWorkspaceHref } from '@/components/useScheduleWorkspaceHref'

type NavigationItem = {
  href: string
  label: string
  icon: LucideIcon
  disabled?: boolean
}

const navigation: NavigationItem[] = [
  { href: '/', label: 'Главная', icon: Home },
  { href: '/schedule/timetable', label: 'Расписание', icon: CalendarDays },
  { href: '/schedule/board', label: 'Шахматка', icon: LayoutGrid },
  { href: '/educplans', label: 'Учебные планы', icon: BookOpen },
  { href: '/groups', label: 'Группы', icon: Users },
  { href: '/audfond', label: 'Аудиторный фонд', icon: Building2 },
  { href: '/reports', label: 'Отчёты', icon: BarChart3 },
  { href: '/settings/bell-schemes', label: 'Настройки', icon: Settings }
]

function isActivePath(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  if (href === '/schedule/timetable') return pathname.startsWith('/schedule') && !pathname.startsWith('/schedule/board')
  if (pathname === '/reports/room-occupancy') return href === '/audfond'
  return pathname === href || pathname.startsWith(`${href}/`)
}

export default function AppSidebar() {
  const pathname = usePathname()
  const scheduleWorkspaceHref = useScheduleWorkspaceHref()

  return (
    <aside className="app-sidebar" aria-label="Основная навигация">
      <div className="app-sidebar-logo">
        <img src="/images/brandbook/msu-270-logo.svg" alt="270 лет МГУ" />
      </div>

      <nav className="app-sidebar-nav">
        {navigation.map(({ href, label, icon: Icon, disabled }) => {
          const active = !disabled && isActivePath(pathname, href)
          const navigationHref = href === '/schedule/timetable' ? scheduleWorkspaceHref : href
          const content = (
            <>
              <Icon aria-hidden="true" size={20} strokeWidth={1.8} />
              <span>{label}</span>
            </>
          )

          if (disabled) {
            return (
              <button key={href} type="button" className="app-sidebar-link app-sidebar-link-disabled" disabled>
                {content}
              </button>
            )
          }

          return (
            <Link key={href} href={navigationHref} className={active ? 'app-sidebar-link app-sidebar-link-active' : 'app-sidebar-link'} aria-current={active ? 'page' : undefined}>
              {content}
            </Link>
          )
        })}
      </nav>

      <button type="button" className="app-sidebar-collapse" aria-label="Свернуть меню">
        <ChevronLeft aria-hidden="true" size={18} />
      </button>
    </aside>
  )
}
