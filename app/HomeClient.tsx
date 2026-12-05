'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Building2, CalendarDays, GraduationCap, Users } from 'lucide-react'

import type { Faculty } from '@/app/groups/actions'
import AppShell from '@/components/AppShell'
import FacultyPicker from '@/components/modals/FacultyPicker'
import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'
import { useScheduleWorkspaceHref } from '@/components/useScheduleWorkspaceHref'
import { clearFacultyFromSession, loadFacultyFromSession, saveFacultyToSession, type SelectedFaculty } from '@/lib/facultySession'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import type { SectionPermissionCode } from '@/lib/auth/authorization-core'

type HomeClientProps = {
  faculties: Faculty[]
  user: {
    login: string
    nfirm: number
    unionName: string | null
    canSelectAnyFaculty: boolean
  }
  sectionPermissions: SectionPermissionCode[]
}

const modules = [
  {
    href: '/schedule/timetable',
    title: 'Расписание',
    description: 'Формирование и ведение расписания',
    icon: CalendarDays,
    permission: 'section.schedule.view' as const
  },
  {
    href: '/educplans',
    title: 'Учебные планы',
    description: 'Просмотр и анализ учебных планов',
    icon: BookOpen,
    permission: 'section.educplans.view' as const
  },
  {
    href: '/groups',
    title: 'Группы',
    description: 'Составы студентов выбранного факультета',
    icon: Users,
    permission: 'section.groups.view' as const
  },
  {
    href: '/audfond',
    title: 'Аудиторный фонд',
    description: 'Аудитории и корпуса для планирования занятий',
    icon: Building2,
    permission: 'section.audfond.view' as const
  }
]

function toSelectedFaculty(faculty: Faculty): SelectedFaculty {
  return {
    id: faculty.Nfirm,
    name: faculty.Firm_Name
  }
}

export default function HomeClient({ faculties, user, sectionPermissions }: HomeClientProps) {
  const scheduleWorkspaceHref = useScheduleWorkspaceHref()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const canSelectAnyFaculty = user.canSelectAnyFaculty

  const assignedFaculty = useMemo(() => {
    if (canSelectAnyFaculty || !user.nfirm) return null
    return faculties.find((faculty) => Number(faculty.Nfirm) === Number(user.nfirm)) ?? null
  }, [faculties, canSelectAnyFaculty, user.nfirm])

  useEffect(() => {
    if (assignedFaculty) {
      saveFacultyToSession(assignedFaculty)
      setSelectedFaculty(toSelectedFaculty(assignedFaculty))
      return
    }

    if (!canSelectAnyFaculty) {
      clearFacultyFromSession()
      setSelectedFaculty(null)
      return
    }

    setSelectedFaculty(loadFacultyFromSession())
  }, [assignedFaculty, canSelectAnyFaculty])

  useEffect(() => {
    const openHelp = () => setIsHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  const handleFacultySelect = (faculty: Faculty) => {
    saveFacultyToSession(faculty)
    setSelectedFaculty(toSelectedFaculty(faculty))
    setIsFacultyModalOpen(false)
  }

  const facultyLabel = selectedFaculty?.name ?? (user.nfirm ? `Факультет #${user.nfirm}` : '')
  const hasUniversityOnlyContext = !canSelectAnyFaculty && !user.nfirm

  return (
    <>
      <AppShell mainClassName="px-6 py-10">
        <section className="mb-8 grid gap-6 lg:grid-cols-[1fr_420px] lg:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#a06c00]">АИС Расписание</p>
            <h2 className="mt-3 text-4xl font-bold leading-tight text-[#0b2b50]">
              Система управления расписанием
            </h2>
            <p className="mt-3 max-w-3xl text-lg leading-7 text-[#667a96]">
              Единая точка работы с учебным расписанием. Выберите факультет, в контексте которого будем работать с расписаниями, планами, группами и аудиториями.
            </p>
          </div>

          <section className="rounded-lg border border-[var(--app-border)] bg-white/92 p-5 shadow-[var(--app-shadow-lg)]" aria-labelledby="faculty-context-title">
            <div className="mb-4 flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-[var(--app-gold-soft)] text-[#a06c00]">
                <GraduationCap aria-hidden="true" size={24} strokeWidth={1.8} />
              </span>
              <div>
                <h3 id="faculty-context-title" className="text-lg font-bold leading-6 text-[#0b2b50]">
                  {hasUniversityOnlyContext ? 'Область работы' : 'Факультет'}
                </h3>
                <p className="text-sm leading-5 text-[#667a96]">
                  {hasUniversityOnlyContext
                    ? 'Университетская область'
                    : canSelectAnyFaculty
                      ? 'Роль позволяет выбрать рабочий контекст'
                      : 'Закреплён за учётной записью'}
                </p>
              </div>
            </div>

            <label className="mb-2 block text-sm font-semibold text-[#020817]">
              {hasUniversityOnlyContext ? 'Текущий контекст' : 'Текущий факультет'}
            </label>
            {canSelectAnyFaculty ? (
              <button
                type="button"
                onClick={() => setIsFacultyModalOpen(true)}
                className="app-focus-ring h-11 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-left text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[var(--app-accent-hover)] focus:border-[var(--app-focus)]"
              >
                {facultyLabel || 'Выберите факультет'}
              </button>
            ) : (
              <div className="flex h-11 w-full items-center rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-sm font-semibold text-[#020817] shadow-sm">
                {hasUniversityOnlyContext ? 'Ректорат · без привязки к факультету' : facultyLabel || 'Факультет не найден'}
              </div>
            )}

            <p className="mt-3 text-xs leading-5 text-[#667a96]">
              {hasUniversityOnlyContext
                ? 'Доступ к данным определяется университетской областью назначенной роли.'
                : canSelectAnyFaculty
                  ? 'Выбор факультета доступен роли с университетской областью редактирования.'
                  : 'Оператор работает только с закреплённым факультетом без права выбора другого.'}
            </p>
          </section>
        </section>

        <section className="grid gap-7 md:grid-cols-2 xl:grid-cols-4" aria-label="Разделы системы">
          {modules.filter((module) => sectionPermissions.includes(module.permission)).map(({ href, title, description, icon: Icon }) => {
            const disabled = href !== '/audfond' && !selectedFaculty
            const moduleHref = href === '/schedule/timetable' ? scheduleWorkspaceHref : href
            return disabled ? (
              <span key={href} className="app-module-card opacity-60" aria-disabled="true">
                <span className="app-module-card-icon">
                  <Icon aria-hidden="true" size={32} strokeWidth={1.8} />
                </span>
                <span className="mt-8 block text-xl font-bold text-[#0b2b50]">{title}</span>
                <span className="mt-2 block text-sm leading-6 text-[#667a96]">{description}</span>
              </span>
            ) : (
              <Link key={href} href={moduleHref} className="app-module-card app-focus-ring group">
                <span className="app-module-card-icon">
                  <Icon aria-hidden="true" size={32} strokeWidth={1.8} />
                </span>
                <span className="mt-8 block text-xl font-bold text-[#0b2b50]">{title}</span>
                <span className="mt-2 block text-sm leading-6 text-[#667a96]">{description}</span>
                <span className="app-module-card-arrow" aria-hidden="true">→</span>
              </Link>
            )
          })}
        </section>
      </AppShell>

      <FacultyPicker
        isOpen={isFacultyModalOpen}
        onClose={() => setIsFacultyModalOpen(false)}
        faculties={faculties}
        onSelect={handleFacultySelect}
        selectedFacName={selectedFaculty?.name ?? ''}
        allowSelection={canSelectAnyFaculty}
      />
      <HelpDocumentDialog
        open={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        title="Техническая документация: АИС «Расписание»"
        summary="Введение, назначение, архитектура, предметная модель, процессы, безопасность и направления развития"
        slug="system-overview"
        frameTitle="АИС «Расписание»: введение и полный технический обзор"
        standaloneHref="/help/system-overview"
      />
    </>
  )
}
