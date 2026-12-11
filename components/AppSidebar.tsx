'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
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
import {
  HEADER_PROFILE_CACHE_UPDATED_EVENT,
  loadHeaderProfileCache,
  saveHeaderProfileCache,
  type CachedHeaderProfile
} from '@/lib/headerProfileCache'
import type { SectionPermissionCode } from '@/lib/auth/authorization-core'

type NavigationItem = {
  href: string
  label: string
  icon: LucideIcon
  disabled?: boolean
  permission?: SectionPermissionCode
}

const navigation: NavigationItem[] = [
  { href: '/', label: 'Главная', icon: Home },
  { href: '/schedule/timetable', label: 'Расписание', icon: CalendarDays, permission: 'section.schedule.view' },
  { href: '/schedule/board', label: 'Сетка расписания', icon: LayoutGrid, permission: 'section.schedule.view' },
  { href: '/educplans', label: 'Учебные планы', icon: BookOpen, permission: 'section.educplans.view' },
  { href: '/groups', label: 'Группы', icon: Users, permission: 'section.groups.view' },
  { href: '/audfond', label: 'Аудиторный фонд', icon: Building2, permission: 'section.audfond.view' },
  { href: '/reports', label: 'Отчёты', icon: BarChart3, permission: 'section.reports.view' },
  { href: '/settings/bell-schemes', label: 'Настройки', icon: Settings, permission: 'section.settings.view' }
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
  const [profile, setProfile] = useState<CachedHeaderProfile | null>(null)

  useEffect(() => {
    let cancelled = false
    const update = (event: Event) => {
      const value = event instanceof CustomEvent ? event.detail as CachedHeaderProfile : undefined
      setProfile(value ?? loadHeaderProfileCache())
    }
    window.addEventListener(HEADER_PROFILE_CACHE_UPDATED_EVENT, update)

    const cached = loadHeaderProfileCache()
    if (cached) setProfile(cached)

    // Кеш ускоряет первый рендер, но не является источником полномочий:
    // назначения ролей могут измениться, пока пользователь остаётся в сессии.
    fetch('/api/profile', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((value: CachedHeaderProfile | null) => {
        if (cancelled || !value) return
        setProfile(value)
        saveHeaderProfileCache(value)
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
      window.removeEventListener(HEADER_PROFILE_CACHE_UPDATED_EVENT, update)
    }
  }, [])

  const visibleNavigation = navigation.filter((item) =>
    !item.permission || profile?.sectionPermissions.includes(item.permission)
  )

  return (
    <aside className="app-sidebar" aria-label="Основная навигация">
      <div className="app-sidebar-logo">
        <img src="/images/brandbook/msu-270-logo.svg" alt="270 лет МГУ" />
      </div>

      <nav className="app-sidebar-nav">
        {visibleNavigation.map(({ href, label, icon: Icon, disabled }) => {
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
