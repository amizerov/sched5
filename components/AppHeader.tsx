'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

type AppHeaderProps = {
  contentWidthClassName?: string
}

type HeaderProfile = {
  authenticated: boolean
  displayName: string
  roleLabel: string
  avatarSrc: string | null
}

function initialsFromName(value: string): string {
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : 'П'
}

function getScheduleStep(pathname: string): number | null {
  if (pathname === '/schedule/timetable') return 0
  if (pathname.startsWith('/schedule/timetable/')) return 1
  if (pathname === '/schedule/series') return 2
  if (pathname.startsWith('/schedule/series/')) return 3
  return null
}

function readSeriesTimetableId(): number | null {
  try {
    const rawValue = window.sessionStorage.getItem('sched5.seriesContext.v1')
    if (!rawValue) return null

    const parsed = JSON.parse(rawValue) as { timetableId?: unknown }
    const timetableId = Number(parsed.timetableId)
    return Number.isFinite(timetableId) && timetableId > 0 ? timetableId : null
  } catch {
    return null
  }
}

function getHeaderTitle(pathname: string): string {
  if (pathname === '/educplans' || pathname.startsWith('/educplans/')) return 'Учебные планы'
  if (pathname === '/groups' || pathname.startsWith('/groups/')) return 'Группы студентов'
  if (pathname === '/audfond' || pathname.startsWith('/audfond/')) return 'Аудиторный фонд'
  return 'Система управления расписанием'
}

function ScheduleHeaderSteps({ pathname, seriesTimetableId }: { pathname: string; seriesTimetableId: number | null }) {
  const activeStep = getScheduleStep(pathname)

  if (activeStep === null) {
    return (
      <h1 className="min-w-0 text-lg font-bold leading-6 text-[#0b2b50] sm:text-xl">
        {getHeaderTitle(pathname)}
      </h1>
    )
  }

  const steps = [
    { href: '/schedule/timetable', title: 'Расписания', subtitle: 'список' },
    { href: seriesTimetableId ? `/schedule/timetable/${seriesTimetableId}` : undefined, title: 'Расписание', subtitle: 'редактор' },
    { href: '/schedule/series', title: 'Серии', subtitle: 'список' },
    { href: undefined, title: 'Серия', subtitle: 'редактор' }
  ]

  return (
    <nav aria-label="Навигация по расписанию" className="app-schedule-steps">
      {steps.map((step, index) => {
        const active = index === activeStep
        const canNavigateBack = index < activeStep && Boolean(step.href)
        const content = (
          <span className="app-schedule-step-text">
            <span className="app-schedule-step-title">{step.title}</span>
            <span className="app-schedule-step-subtitle">{step.subtitle}</span>
          </span>
        )

        return (
          <span key={`${step.title}-${step.subtitle}`} className="app-schedule-step-wrap">
            {canNavigateBack && step.href ? (
              <Link href={step.href} className="app-schedule-step app-schedule-step-link">
                {content}
              </Link>
            ) : (
              <span className={active ? 'app-schedule-step app-schedule-step-active' : 'app-schedule-step app-schedule-step-disabled'} aria-current={active ? 'page' : undefined}>
                {content}
              </span>
            )}

            {index < steps.length - 1 && <span className="app-schedule-step-chevron" aria-hidden="true">›</span>}
          </span>
        )
      })}
    </nav>
  )
}

export default function AppHeader({ contentWidthClassName = 'max-w-[1120px]' }: AppHeaderProps) {
  const pathname = usePathname()
  const [profile, setProfile] = useState<HeaderProfile | null>(null)
  const [seriesTimetableId, setSeriesTimetableId] = useState<number | null>(null)
  const displayName = profile?.displayName || 'Профиль'
  const roleLabel = profile?.roleLabel || 'Личный кабинет'

  useEffect(() => {
    setSeriesTimetableId(readSeriesTimetableId())
  }, [pathname])

  useEffect(() => {
    let cancelled = false

    fetch('/api/profile', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((data: HeaderProfile | null) => {
        if (!cancelled) setProfile(data)
      })
      .catch(() => {
        if (!cancelled) setProfile(null)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <header className="app-shell-header">
      <div className={`mx-auto flex h-[72px] w-full ${contentWidthClassName} items-center justify-between gap-4 px-6`}>
        <ScheduleHeaderSteps pathname={pathname} seriesTimetableId={seriesTimetableId} />

        <div className="flex shrink-0 items-center gap-3">
          <Link href="/profile" className="app-user-button app-focus-ring" title="Открыть профиль">
              {profile?.avatarSrc ? (
                <img src={profile.avatarSrc} alt="Аватар пользователя" className="app-user-avatar object-cover" />
              ) : (
                <span className="app-user-avatar" aria-hidden="true">{initialsFromName(displayName)}</span>
              )}
              <span className="hidden text-left leading-4 md:block">
                <span className="block max-w-[160px] truncate text-sm font-bold text-[#0b2b50]">{displayName}</span>
                <span className="block text-xs font-medium text-[#64748b]">{roleLabel}</span>
              </span>
          </Link>
        </div>
      </div>
    </header>
  )
}
