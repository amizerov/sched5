'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Archive, Pencil } from 'lucide-react'
import AppShell from '@/components/AppShell'
import Alert from '@/components/Alert'
import { OperationMessageCloud } from '@/components/InfoCloud'
import FacultyPicker from '@/components/modals/FacultyPicker'
import { Faculty } from '@/app/groups/actions'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import { loadFacultyFromSession, saveFacultyToSession, type SelectedFaculty } from '@/lib/facultySession'
import { useFacultySelection } from '@/lib/useFacultySelection'
import {
  listTimetablesByFaculty,
  archiveTimetable,
  setWorkingTimetable,
  type Semestr,
  type TimetableDetails,
  type TimetableStatus,
  type TimetableRow
} from './actions'
import TimetableHelpDialog from './components/TimetableHelpDialog'
import TimetableEditorDialog from './components/TimetableEditorDialog'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import CoverageExplanationDialog from '@/app/schedule/components/CoverageExplanationDialog'
import { useWorkingTimetableCoverage } from './useWorkingTimetableCoverage'

const SEMESTER_OPTIONS = ['Осенний', 'Весенний'] as const

function semestrLabel(s: Semestr): string {
  return s === 1 ? 'Осенний' : 'Весенний'
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => b.localeCompare(a, 'ru'))
}

function statusLabel(status: TimetableStatus): string {
  if (status === 'active') return 'Действующее'
  if (status === 'archived') return 'Архив'
  return 'Черновик'
}

export default function TimetableListPage() {
  const router = useRouter()
  const { setState: setSeriesContext } = useSeriesContext()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)
  const canSelectAnyFaculty = useFacultySelection()
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isLoadingFaculty, setIsLoadingFaculty] = useState(true)
  const [rows, setRows] = useState<TimetableRow[]>([])
  const [isLoadingList, setIsLoadingList] = useState(false)
  const [listError, setListError] = useState('')
  const [editorTimetableId, setEditorTimetableId] = useState<number | null>(null)
  const [archiveCandidate, setArchiveCandidate] = useState<TimetableRow | null>(null)
  const [isArchiving, setIsArchiving] = useState(false)
  const [operationMessage, setOperationMessage] = useState('')
  const [isCoverageOpen, setIsCoverageOpen] = useState(false)

  const [yearFilter, setYearFilter] = useState<string>('')
  const [semesterFilter, setSemesterFilter] = useState<'' | Semestr>('')
  const [showArchived, setShowArchived] = useState(false)

  useEffect(() => {
    const faculty = loadFacultyFromSession()
    setSelectedFaculty(faculty)
    setIsLoadingFaculty(false)
  }, [])

  useEffect(() => {
    const openHelp = () => setIsHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  const refresh = () => {
    if (!selectedFaculty) return
    setIsLoadingList(true)
    setListError('')
    listTimetablesByFaculty(selectedFaculty.id)
      .then((result) => {
        if (!result.success) {
          setRows([])
          setListError(result.message)
          return
        }
        setRows(result.rows)
      })
      .catch((e) => {
        console.error('Failed to load timetables', e)
        setRows([])
        setListError(e instanceof Error ? e.message : 'Не удалось загрузить расписания')
      })
      .finally(() => setIsLoadingList(false))
  }

  useEffect(() => {
    if (!selectedFaculty) return
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFaculty])

  const availableYears = useMemo(() => uniqueSorted(rows.map((r) => r.academicYear)), [rows])

  useEffect(() => {
    if (!availableYears.length) return
    if (!yearFilter) setYearFilter(availableYears[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableYears])

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (!showArchived && r.status === 'archived') return false
      if (yearFilter && r.academicYear !== yearFilter) return false
      if (semesterFilter && r.semestr !== semesterFilter) return false
      return true
    })
  }, [rows, showArchived, yearFilter, semesterFilter])
  const workingTimetable = useMemo(() => rows.find((row) => row.isWorking) ?? null, [rows])
  const activeTimetables = useMemo(() => rows.filter((row) => row.status === 'active'), [rows])
  const workingCoverage = useWorkingTimetableCoverage(workingTimetable)
  const workingCoveragePercent = workingCoverage?.coveragePercent ?? null

  useEffect(() => {
    setIsCoverageOpen(false)
  }, [workingTimetable?.id])

  const openTimetable = (timetable: TimetableRow) => {
    if (!timetable.isWorking) return
    router.push(`/schedule/timetable/${timetable.id}`)
  }

  const handleFacultySelect = (faculty: Faculty) => {
    saveFacultyToSession(faculty)
    setSelectedFaculty({ id: faculty.Nfirm, name: faculty.Firm_Name })
    setYearFilter('')
    setSemesterFilter('')
    setRows([])
    setEditorTimetableId(null)
    setIsFacultyModalOpen(false)
  }

  const makeTimetableWorking = async (selected: TimetableDetails) => {
    if (!selectedFaculty) {
      return { success: false, message: 'Факультет не выбран' }
    }

    const result = await setWorkingTimetable({
      nFirm: selectedFaculty.id,
      timetableId: selected.id
    })
    setOperationMessage(result.message)
    if (!result.success) return result

    setRows((current) => current.map((row) => ({
      ...row,
      isWorking: row.id === selected.id,
      workingSelectedAt: row.id === selected.id ? new Date().toISOString() : null
    })))
    setSeriesContext({
      source: 'subplan',
      planFlow: null,
      faculty: selectedFaculty,
      academicYearStart: Number.parseInt(selected.academicYear.slice(0, 4), 10) || null,
      semestr: selected.semestr,
      kurs: null,
      formEducId: null,
      formEducName: null,
      typeBusinessId: null,
      typeBusinessName: null,
      educationLevelId: null,
      educationLevelName: null,
      educPlanId: null,
      educPlanName: null,
      subPlanId: null,
      subPlanName: null,
      subPlanNumber: null,
      studentCount: null,
      subjectId: null,
      subjectName: null,
      lessonTypeId: null,
      lessonTypeName: null,
      compTermId: null,
      hoursPerWeek: null,
      weeksCount: null,
      totalHours: null,
      defaultPrepodId: null,
      defaultPrepodName: null,
      defaultPrepodLoadKey: null,
      timetableId: selected.id,
      timetableName: selected.name
    })
    return result
  }

  const confirmArchiveTimetable = async () => {
    if (!archiveCandidate) return
    setIsArchiving(true)
    try {
      const result = await archiveTimetable(archiveCandidate.id)
      setOperationMessage(result.message)
      if (!result.success) return
      setArchiveCandidate(null)
      refresh()
    } finally {
      setIsArchiving(false)
    }
  }

  if (isLoadingFaculty) {
    return (
      <AppShell mainClassName="flex items-center justify-center px-4 py-12">
          <div className="text-center">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
            <p className="text-sm text-[#64748b]">Загрузка...</p>
          </div>
      </AppShell>
    )
  }

  if (!selectedFaculty) {
    return (
      <AppShell mainClassName="flex items-center justify-center px-4 py-12">
          <section className="app-card w-full max-w-[448px] px-6 py-6 text-center">
            <h2 className="text-2xl font-bold leading-8 text-black">Факультет не выбран</h2>
            <p className="mt-2 text-sm leading-5 text-[#64748b]">Для работы с расписаниями нужно выбрать факультет</p>
            <Link
              href="/schedule"
              className="app-focus-ring mt-6 inline-flex h-10 items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#326f9d]"
            >
              Выбрать факультет
            </Link>
          </section>
      </AppShell>
    )
  }

  return (
    <>
      <AppShell mainClassName="px-4 py-8">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <p className="text-sm font-medium leading-5 text-[#3b7fb3]">Расписания факультета</p>
          <button
            type="button"
            onClick={() => canSelectAnyFaculty && setIsFacultyModalOpen(true)}
            disabled={!canSelectAnyFaculty}
            className="cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-2.5 py-1 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            title="Сменить факультет"
          >
            {selectedFaculty.name}
          </button>
          <span className="text-sm leading-5 text-[#64748b]">NFirm: {selectedFaculty.id}</span>
        </div>

        <section className="mb-6 grid gap-4 lg:grid-cols-2">
          {workingTimetable ? (
            <div className="relative rounded-lg border border-[#b9d5e8] bg-[#f4f9fc] px-5 py-4 pr-16 shadow-sm transition-colors hover:border-[#7aa9c9] hover:bg-[#eef7fc]">
              <Link
                href={`/schedule/timetable/${workingTimetable.id}`}
                className="block cursor-pointer text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[#3b82b6]"
                title="Открыть учебные планы рабочего расписания"
              >
                <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#2f78a8]">Рабочее расписание</div>
                <div className="mt-1 text-base font-bold text-[#0b2b50]">{workingTimetable.name}</div>
                <div className="mt-1 text-sm text-[#475569]">
                  {workingTimetable.academicYear} · {semestrLabel(workingTimetable.semestr)} · ID {workingTimetable.id}
                </div>
              </Link>
              <div className="mt-3 flex items-center gap-3 text-sm text-[#315f85]">
                <span className="font-semibold">
                  Заполненность:{' '}
                  {workingCoverage ? (
                    <button
                      type="button"
                      className="relative z-10 cursor-pointer underline decoration-dotted underline-offset-2 hover:text-[#020817]"
                      aria-haspopup="dialog"
                      aria-label={workingCoveragePercent == null ? 'Почему заполненность не определена' : `Как рассчитана заполненность ${workingCoveragePercent}%`}
                      onClick={() => setIsCoverageOpen(true)}
                    >
                      {workingCoveragePercent == null ? '—' : `${workingCoveragePercent}%`}
                    </button>
                  ) : workingCoverage === undefined ? 'рассчитывается…' : '—'}
                </span>
                <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[#dbe5ef]" aria-hidden="true">
                  <div className="h-full rounded-full bg-[#3b82b6]" style={{ width: `${workingCoveragePercent ?? 0}%` }} />
                </div>
              </div>
              <p className="mt-2 text-xs leading-5 text-[#64748b]">Его открывают сетка расписания, редактор нагрузок и создание занятий.</p>
              <button
                type="button"
                onClick={() => setEditorTimetableId(workingTimetable.id)}
                className="absolute bottom-4 right-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#7aa9c9] bg-white text-[#245f8a] shadow-sm transition-colors hover:bg-[#eef7fc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
                title="Редактировать"
                aria-label="Редактировать рабочее расписание"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-[#b9d5e8] bg-[#f4f9fc] px-5 py-4 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#2f78a8]">Рабочее расписание</div>
              <div className="mt-1 font-semibold text-[#0b2b50]">Не назначено</div>
              <p className="mt-2 text-sm text-[#64748b]">Назначьте одно из расписаний ниже, чтобы продолжить планирование.</p>
            </div>
          )}

          <div className="rounded-lg border border-[#e2e8f0] bg-white px-5 py-4 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#64748b]">Действующее расписание</div>
            {activeTimetables.length ? (
              <>
                <div className="mt-1 text-base font-bold text-[#0b2b50]">{activeTimetables[0].name}</div>
                <div className="mt-1 text-sm text-[#475569]">
                  {activeTimetables[0].academicYear} · {semestrLabel(activeTimetables[0].semestr)} · ID {activeTimetables[0].id}
                </div>
                <p className="mt-2 text-xs leading-5 text-[#64748b]">
                  По нему уже идут занятия. Смена рабочего расписания не меняет действующее.
                  {activeTimetables.length > 1 ? ` Найдено действующих расписаний: ${activeTimetables.length}.` : ''}
                </p>
              </>
            ) : (
              <>
                <div className="mt-1 font-semibold text-[#0b2b50]">Не назначено</div>
                <p className="mt-2 text-sm text-[#64748b]">Публикация рабочего расписания будет отдельным действием.</p>
              </>
            )}
          </div>
        </section>

        <section className="mb-6 rounded-lg border border-[#e2e8f0] bg-white px-5 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="flex w-full items-center gap-3 md:max-w-[360px]">
              <label className="shrink-0 text-sm font-semibold text-black">Учебный год</label>
              <select
                className="h-10 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#020817] shadow-sm transition-colors focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25 disabled:cursor-not-allowed disabled:bg-gray-100"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                disabled={isLoadingList}
              >
                <option value="">Все</option>
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex w-full items-center gap-3 md:max-w-[300px]">
              <label className="shrink-0 text-sm font-semibold text-black">Семестр</label>
              <select
                className="h-10 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#020817] shadow-sm transition-colors focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25 disabled:cursor-not-allowed disabled:bg-gray-100"
                value={semesterFilter === '' ? '' : String(semesterFilter)}
                onChange={(e) => {
                  const v = Number.parseInt(e.target.value, 10)
                  setSemesterFilter(v === 1 ? 1 : v === 2 ? 2 : '')
                }}
                disabled={isLoadingList}
              >
                <option value="">Все</option>
                <option value="1">{SEMESTER_OPTIONS[0]}</option>
                <option value="2">{SEMESTER_OPTIONS[1]}</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#475569]">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
                className="h-4 w-4 cursor-pointer rounded border-[#94a3b8] accent-[#3b7fb3]"
              />
              Показать архивные
            </label>

            <button
              type="button"
              onClick={() => router.push('/schedule/timetable/new')}
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2 md:ml-auto"
            >
              Создать расписание
            </button>
          </div>
        </section>

        <section className="overflow-hidden rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
          {isLoadingList ? (
            <div className="py-12 text-center">
              <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
              <p className="text-sm text-[#64748b]">Загрузка расписаний...</p>
            </div>
          ) : listError ? (
            <div className="px-6 py-12 text-center">
              <h3 className="text-xl font-semibold text-[#b42318]">Расписания не загружены</h3>
              <p className="mx-auto mt-2 max-w-[760px] text-sm leading-6 text-[#7f1d1d]">{listError}</p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <h3 className="text-xl font-semibold text-black">Нет расписаний</h3>
              <p className="mt-2 text-sm leading-5 text-[#64748b]">Создайте расписание для выбранного факультета, года и семестра.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase text-[#64748b]">Название расписания</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase text-[#64748b]">Год / семестр</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase text-[#64748b]">Статус</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase text-[#64748b]">Создано</th>
                    <th className="px-6 py-3 text-right text-xs font-semibold uppercase text-[#64748b]">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0] bg-white">
                  {filteredRows.map((t) => (
                    <tr
                      key={t.id}
                      className={`${t.status === 'archived' ? 'opacity-75' : ''} ${t.isWorking ? 'cursor-pointer hover:bg-[#f8fafc] focus:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#3b82b6]' : ''} transition-colors`}
                      title={t.isWorking ? 'Открыть страницу рабочего расписания' : undefined}
                      onClick={t.isWorking ? () => openTimetable(t) : undefined}
                      tabIndex={t.isWorking ? 0 : undefined}
                      onKeyDown={(event) => {
                        if (!t.isWorking) return
                        if (event.target !== event.currentTarget) return
                        if (event.key !== 'Enter' && event.key !== ' ') return
                        event.preventDefault()
                        openTimetable(t)
                      }}
                    >
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-[#020817]">{t.name}</div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-[#64748b]">
                          <span>ID: {t.id}</span>
                          {t.isWorking ? (
                            <span className="inline-flex rounded-full bg-[#dceef8] px-2 py-0.5 font-bold text-[#245f8a]">
                              В работе
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-[#020817]">{t.academicYear}</div>
                        <div className="text-sm text-[#64748b]">{semestrLabel(t.semestr)}</div>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <span className="inline-flex rounded-full bg-[#f1f5f9] px-2 py-1 text-xs font-semibold text-[#334155]">
                          {statusLabel(t.status)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-[#64748b]">
                        {t.createdAt ? new Date(t.createdAt).toLocaleDateString('ru-RU') : '-'}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            setEditorTimetableId(t.id)
                          }}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#7aa9c9] bg-white text-[#245f8a] transition-colors hover:bg-[#eef7fc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
                          title="Редактировать"
                          aria-label="Редактировать расписание"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        {t.status !== 'archived' ? (
                          <button
                            type="button"
                            disabled={t.isWorking || isArchiving}
                            onClick={(event) => {
                              event.stopPropagation()
                              setArchiveCandidate(t)
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#64748b] transition-colors hover:border-[#d6a756] hover:bg-[#fff8e8] hover:text-[#9a6700] focus:outline-none focus:ring-2 focus:ring-[#d6a756] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
                            title={t.isWorking ? 'Рабочее расписание нельзя отправить в архив' : 'В архив'}
                            aria-label="В архив"
                          >
                            <Archive className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </AppShell>
      <FacultyPicker
        isOpen={isFacultyModalOpen}
        onClose={() => setIsFacultyModalOpen(false)}
        onSelect={handleFacultySelect}
        selectedFacName={selectedFaculty.name}
        allowSelection={canSelectAnyFaculty}
      />
      {isHelpOpen ? <TimetableHelpDialog open onClose={() => setIsHelpOpen(false)} /> : null}
      {isCoverageOpen && workingCoverage && workingTimetable?.id === workingCoverage.timetableId ? (
        <CoverageExplanationDialog
          open
          onClose={() => setIsCoverageOpen(false)}
          summary={{
            title: 'Заполненность расписания',
            name: workingTimetable.name,
            coveragePercent: workingCoverage.coveragePercent,
            plannedGroupHours: workingCoverage.plannedStudentHours,
            coveredGroupHours: workingCoverage.coveredStudentHours,
            coverageReason: workingCoverage.coverageReason
          }}
        />
      ) : null}
      <TimetableEditorDialog
        open={editorTimetableId != null}
        timetableId={editorTimetableId}
        onClose={() => setEditorTimetableId(null)}
        onSaved={refresh}
        onDeleted={refresh}
        onMakeWorking={makeTimetableWorking}
      />
      <Alert
        isOpen={Boolean(archiveCandidate)}
        title="Отправить расписание в архив?"
        message={archiveCandidate
          ? `Расписание «${archiveCandidate.name}» будет скрыто из обычного списка. Его можно будет увидеть, включив «Показать архивные».`
          : ''}
        confirmText="В архив"
        type="warning"
        isPending={isArchiving}
        onConfirm={() => void confirmArchiveTimetable()}
        onCancel={() => setArchiveCandidate(null)}
      />
      <OperationMessageCloud
        isVisible={Boolean(operationMessage)}
        message={operationMessage}
        onClose={() => setOperationMessage('')}
      />
    </>
  )
}
