'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import type { SeriesPlanNavigation } from '@/lib/series-plan-navigation'
import HelpIconButton from '@/components/HelpIconButton'
import FacultyPicker from '@/components/modals/FacultyPicker'
import type { Faculty } from '@/app/groups/actions'
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, saveFacultyToSession, type SelectedFaculty } from '@/lib/facultySession'
import {
  HEADER_PROFILE_CACHE_UPDATED_EVENT,
  loadHeaderProfileCache,
  saveHeaderProfileCache,
  type CachedHeaderProfile
} from '@/lib/headerProfileCache'
import { openPageHelp } from '@/lib/pageHelp'

type AppHeaderProps = {
  customContent?: ReactNode
  seriesPlanNavigation?: SeriesPlanNavigation | null
}

function initialsFromName(value: string): string {
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : 'П'
}

function getTimetableIdFromPathname(pathname: string): number | null {
  const match = pathname.match(/^\/schedule\/timetable\/(\d+)(?:\/|$)/)
  if (!match) return null

  const timetableId = Number(match[1])
  return Number.isFinite(timetableId) && timetableId > 0 ? timetableId : null
}

function getScheduleStep(pathname: string): number | null {
  if (pathname === '/schedule/timetable') return 0
  if (/^\/schedule\/timetable\/\d+\/flows(?:\/|$)/.test(pathname)) return 2
  if (pathname.startsWith('/schedule/timetable/')) return 1
  if (pathname === '/schedule/series') return 2
  if (pathname.startsWith('/schedule/series/')) return 3
  return null
}

type SeriesNavigationContext = {
  timetableId: number | null
  planFlowOriginHref: string | null
}

function readSeriesNavigationContext(): SeriesNavigationContext {
  try {
    const rawValue = window.sessionStorage.getItem('sched5.seriesContext.v1')
    if (!rawValue) return { timetableId: null, planFlowOriginHref: null }

    const parsed = JSON.parse(rawValue) as { timetableId?: unknown; planFlow?: { originHref?: unknown } }
    const timetableId = Number(parsed.timetableId)
    const originHref = typeof parsed.planFlow?.originHref === 'string'
      && /^\/schedule\/timetable\/\d+\/flows(?:\?|$)/.test(parsed.planFlow.originHref)
      ? parsed.planFlow.originHref
      : null
    return {
      timetableId: Number.isFinite(timetableId) && timetableId > 0 ? timetableId : null,
      planFlowOriginHref: originHref
    }
  } catch {
    return { timetableId: null, planFlowOriginHref: null }
  }
}

function getHeaderTitle(pathname: string): string {
  if (pathname === '/schedule/board') return 'Сетка расписания'
  if (pathname === '/reports/room-occupancy') return 'Загруженность аудиторий'
  if (pathname === '/reports') return 'Печатная форма расписания'
  if (pathname === '/educplans' || pathname.startsWith('/educplans/')) return 'Учебные планы'
  if (pathname === '/groups' || pathname.startsWith('/groups/')) return 'Составы слушателей'
  if (pathname === '/audfond' || pathname.startsWith('/audfond/')) return 'Аудиторный фонд'
  return 'Система управления расписанием'
}

function shouldShowFacultyInHeader(pathname: string): boolean {
  return pathname === '/schedule/board'
    || pathname === '/groups'
    || pathname.startsWith('/groups/')
    || pathname === '/educplans'
    || pathname.startsWith('/educplans/')
}

function shouldShowPageHelp(pathname: string): boolean {
  return pathname === '/'
    || pathname === '/groups'
    || pathname.startsWith('/groups/')
    || pathname === '/schedule/timetable'
    || pathname === '/schedule/board'
    || pathname === '/reports'
    || pathname === '/reports/room-occupancy'
    || /^\/schedule\/timetable\/\d+$/.test(pathname)
    || /^\/schedule\/timetable\/\d+\/flows$/.test(pathname)
    || pathname === '/schedule/series/new'
    || /^\/schedule\/series\/\d+$/.test(pathname)
}

function ScheduleHeaderSteps({
  pathname,
  seriesNavigationContext,
  seriesPlanNavigation,
  selectedFaculty,
  onOpenFacultyPicker,
  profileLogin,
  canSelectAnyFaculty
}: {
  pathname: string
  seriesNavigationContext: SeriesNavigationContext
  seriesPlanNavigation?: SeriesPlanNavigation | null
  selectedFaculty: SelectedFaculty | null
  onOpenFacultyPicker: () => void
  profileLogin: string | null
  canSelectAnyFaculty: boolean
}) {
  const router = useRouter()
  if (pathname === '/settings/bell-schemes' || pathname === '/settings/users') {
    const settingsSections = [
      { href: '/settings/bell-schemes', label: 'Схемы звонков', adminOnly: false },
      { href: '/settings/users', label: 'Пользователи', adminOnly: true }
    ].filter((section) => !section.adminOnly || profileLogin === 'admin')

    return (
      <nav
        aria-label="Разделы настроек"
        className="app-auditorium-tabs flex h-full min-w-0 items-center gap-1.5 overflow-x-auto py-1 sm:gap-2"
      >
        {settingsSections.map((section) => {
          const active = pathname === section.href
          return (
            <Link
              key={section.href}
              href={section.href}
              className={`app-auditorium-tab relative inline-flex min-h-10 shrink-0 items-center rounded-md border px-3.5 py-2 text-lg font-semibold tracking-[-0.01em] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9b8a46]/30 focus-visible:ring-offset-2 sm:text-xl ${active
                ? 'app-auditorium-tab-active border-transparent bg-gradient-to-b from-[#fdfdfb] via-[#fffdf7] to-[var(--app-bg)] text-[#33495e]'
                : 'border-transparent text-[#4b6074] hover:border-[#e5e7e9] hover:bg-[#f6f7f7] hover:text-[#334b62]'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              {section.label}
              {active ? (
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-md">
                  <span className="absolute bottom-0 left-0 top-0 w-px bg-gradient-to-b from-transparent via-[#ece9df]/20 to-[#d8d2ba]/30" />
                  <span className="absolute bottom-0 right-0 top-0 w-px bg-gradient-to-b from-transparent via-[#ece9df]/20 to-[#d8d2ba]/30" />
                  <span className="absolute inset-x-0 bottom-0 h-px bg-[#d8d2ba]/25" />
                </span>
              ) : null}
            </Link>
          )
        })}
      </nav>
    )
  }

  if (pathname === '/audfond' || pathname.startsWith('/audfond/') || pathname === '/reports/room-occupancy') {
    const auditoriumFundSections = [
      { href: '/audfond', label: 'Аудиторный фонд' },
      { href: '/reports/room-occupancy', label: 'Загруженность аудиторий' }
    ]

    return (
      <nav
        aria-label="Разделы аудиторного фонда"
        className="app-auditorium-tabs flex h-full min-w-0 items-center gap-1.5 overflow-x-auto py-1 sm:gap-2"
      >
        {auditoriumFundSections.map((section) => {
          const active = section.href === '/audfond'
            ? pathname === '/audfond' || pathname.startsWith('/audfond/')
            : pathname === section.href
          return (
            <Link
              key={section.href}
              href={section.href}
              className={`app-auditorium-tab relative inline-flex min-h-10 shrink-0 items-center rounded-md border px-3.5 py-2 text-lg font-semibold tracking-[-0.01em] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9b8a46]/30 focus-visible:ring-offset-2 sm:text-xl ${active
                ? 'app-auditorium-tab-active border-transparent bg-gradient-to-b from-[#fdfdfb] via-[#fffdf7] to-[var(--app-bg)] text-[#33495e]'
                : 'border-transparent text-[#4b6074] hover:border-[#e5e7e9] hover:bg-[#f6f7f7] hover:text-[#334b62]'
              }`}
              aria-current={active ? 'page' : undefined}
            >
              {section.label}
              {active ? (
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-md">
                  <span className="absolute bottom-0 left-0 top-0 w-px bg-gradient-to-b from-transparent via-[#ece9df]/20 to-[#d8d2ba]/30" />
                  <span className="absolute bottom-0 right-0 top-0 w-px bg-gradient-to-b from-transparent via-[#ece9df]/20 to-[#d8d2ba]/30" />
                  <span className="absolute inset-x-0 bottom-0 h-px bg-[#d8d2ba]/25" />
                </span>
              ) : null}
            </Link>
          )
        })}
      </nav>
    )
  }

  const activeStep = getScheduleStep(pathname)

  if (activeStep !== null) {
    const timetableId = getTimetableIdFromPathname(pathname) ?? seriesNavigationContext.timetableId
    const storedPlanLoadsHref = pathname.startsWith('/schedule/series/')
      ? seriesNavigationContext.planFlowOriginHref ?? '/schedule/series'
      : '/schedule/series'
    const planChoices = seriesPlanNavigation?.options ?? []
    const plansHref = seriesPlanNavigation === undefined
      ? timetableId ? `/schedule/timetable/${timetableId}` : undefined
      : seriesPlanNavigation?.plansHref ?? undefined
    const planLoadsHref = seriesPlanNavigation === undefined
      ? storedPlanLoadsHref
      : planChoices.length === 1 ? planChoices[0]?.href : plansHref
    const steps = [
      { href: '/schedule/timetable', title: 'Расписания', subtitle: 'список' },
      { href: plansHref, title: 'Учебные', subtitle: 'планы' },
      { href: planLoadsHref, title: 'Плановые', subtitle: 'нагрузки' },
      { href: undefined, title: 'Занятие', subtitle: 'редактор' }
    ]

    return (
      <nav aria-label="Навигация по расписанию" className="app-schedule-steps">
        {steps.map((step, index) => {
          const active = index === activeStep
          const canNavigateBack = index < activeStep && Boolean(step.href)
          const content = (
              <span className="app-schedule-step-text">
                <span className="app-schedule-step-title">{step.title}</span>
                {step.subtitle ? <span className="app-schedule-step-subtitle">{step.subtitle}</span> : null}
              </span>
          )

          return (
            <span key={`${step.title}-${step.subtitle}`} className="app-schedule-step-wrap">
              {index === 2 && index < activeStep && planChoices.length > 1 ? (
                <select
                  aria-label="Плановые нагрузки"
                  className="app-schedule-step app-schedule-step-link"
                  value=""
                  onChange={(event) => {
                    if (event.target.value) router.push(event.target.value)
                  }}
                >
                  <option value="" disabled>Плановые нагрузки</option>
                  {planChoices.map((choice) => <option key={choice.href} value={choice.href}>{choice.label}</option>)}
                </select>
              ) : canNavigateBack && step.href ? (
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

  const title = getHeaderTitle(pathname)

  return (
    <div className="flex min-w-0 items-center gap-3">
      <h1 className="min-w-0 text-lg font-bold leading-6 text-[#0b2b50] sm:text-xl">
        {title}
      </h1>
      {shouldShowFacultyInHeader(pathname) && canSelectAnyFaculty ? (
        <button
          type="button"
          onClick={onOpenFacultyPicker}
          className="app-focus-ring hidden h-9 max-w-[360px] items-center rounded-md border border-[var(--app-border)] bg-white px-3 text-sm font-bold uppercase text-[#0b2b50] shadow-sm transition-colors hover:bg-[var(--app-gold-soft)] md:inline-flex"
          title="Сменить факультет"
        >
          <span className="truncate">{selectedFaculty?.name || 'Выберите факультет'}</span>
        </button>
      ) : null}
    </div>
  )
}

export default function AppHeader({
  customContent,
  seriesPlanNavigation
}: AppHeaderProps) {
  const pathname = usePathname()
  const [profile, setProfile] = useState<CachedHeaderProfile | null>(null)
  const [seriesNavigationContext, setSeriesNavigationContext] = useState<SeriesNavigationContext>({
    timetableId: null,
    planFlowOriginHref: null
  })
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [canSelectAnyFaculty, setCanSelectAnyFaculty] = useState(false)
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)
  const displayName = profile?.displayName || 'Профиль'
  const roleLabel = profile?.roleLabel || 'Личный кабинет'

  useEffect(() => {
    if (seriesPlanNavigation === undefined) setSeriesNavigationContext(readSeriesNavigationContext())
  }, [pathname, seriesPlanNavigation])

  useEffect(() => {
    setSelectedFaculty(loadFacultyFromSession())

    const handleFacultyChanged = () => {
      setSelectedFaculty(loadFacultyFromSession())
      setSeriesNavigationContext(readSeriesNavigationContext())
    }

    window.addEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged)
    window.addEventListener('storage', handleFacultyChanged)

    return () => {
      window.removeEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged)
      window.removeEventListener('storage', handleFacultyChanged)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const handleProfileCacheUpdated = (event: Event) => {
      const updatedProfile = event instanceof CustomEvent
        ? event.detail as CachedHeaderProfile | undefined
        : undefined
      setProfile(updatedProfile ?? loadHeaderProfileCache())
      setCanSelectAnyFaculty((updatedProfile ?? loadHeaderProfileCache())?.canSelectAnyFaculty === true)
    }

    window.addEventListener(HEADER_PROFILE_CACHE_UPDATED_EVENT, handleProfileCacheUpdated)

    const cachedProfile = loadHeaderProfileCache()
    if (cachedProfile) {
      setProfile(cachedProfile)
      setCanSelectAnyFaculty(cachedProfile.canSelectAnyFaculty)
      return () => {
        cancelled = true
        window.removeEventListener(HEADER_PROFILE_CACHE_UPDATED_EVENT, handleProfileCacheUpdated)
      }
    }

    fetch('/api/profile', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((data: CachedHeaderProfile | null) => {
        if (cancelled) return
        setProfile(data)
        if (data) {
          setCanSelectAnyFaculty(data.canSelectAnyFaculty === true)
          saveHeaderProfileCache(data)
        }
      })
      .catch(() => {
        if (!cancelled) setProfile(null)
      })

    return () => {
      cancelled = true
      window.removeEventListener(HEADER_PROFILE_CACHE_UPDATED_EVENT, handleProfileCacheUpdated)
    }
  }, [])

  const handleFacultySelect = (faculty: Faculty) => {
    saveFacultyToSession(faculty)
    setSelectedFaculty({ id: faculty.Nfirm, name: faculty.Firm_Name })
    setIsFacultyModalOpen(false)
  }

  return (
    <>
      <header className="app-shell-header">
        <div className="mx-auto flex h-[72px] w-full max-w-none items-center justify-between gap-4 px-4">
          {customContent ?? (
            <ScheduleHeaderSteps
              pathname={pathname}
              seriesNavigationContext={seriesNavigationContext}
              seriesPlanNavigation={seriesPlanNavigation}
              selectedFaculty={selectedFaculty}
              onOpenFacultyPicker={() => setIsFacultyModalOpen(true)}
              profileLogin={profile?.login ?? null}
              canSelectAnyFaculty={canSelectAnyFaculty}
            />
          )}

          <div className="flex shrink-0 items-center gap-3">
            {shouldShowPageHelp(pathname) ? (
              <HelpIconButton onClick={openPageHelp} title="Помощь по текущей странице" />
            ) : null}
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
      <FacultyPicker
        isOpen={isFacultyModalOpen}
        onClose={() => setIsFacultyModalOpen(false)}
        onSelect={handleFacultySelect}
        selectedFacName={selectedFaculty?.name || ''}
        allowSelection={canSelectAnyFaculty}
      />
    </>
  )
}
