'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  fetchActivePlans,
  fetchEducPlanDictionaries,
  fetchSchedulableSubplans,
  type EducPlanDictionaryOption,
  type SemesterOption,
  type StudyPlanRow,
  type SubPlanRow
} from '@/app/educplans/actions'
import AppShell from '@/components/AppShell'
import { ErrorCloud } from '@/components/InfoCloud'
import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'
import { getTimetablesByFaculty, type TimetableListItem } from '@/app/schedule/series/actions'
import type { AudienceRegistryItem, AudienceType } from '@/lib/audienceTypes'
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import { listAudienceRegistryAction } from './actions'
import TableGroups from './TableGroups'
import AudienceEditorModal from './components/AudienceEditorModal'
import AudienceRegistryFilters from './components/AudienceRegistryFilters'

const CONTEXT_STORAGE_KEY = 'sched5.groups.editorContext.v1'

type StoredContext = {
  timetableId?: number | 'all' | 'unbound'
  academicYearStart?: number
  course?: number
  semester?: SemesterOption
  educLevelId?: string
  formEducId?: string
  planId?: number | null
  subPlanId?: number | null
}

function currentAcademicYearStart(): number {
  const now = new Date()
  return now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1
}

function positiveNumber(value: string | number | null | undefined): number | null {
  const result = Number(value)
  return Number.isFinite(result) && result > 0 ? result : null
}

function loadStoredContext(): StoredContext {
  if (typeof window === 'undefined') return {}

  try {
    const ownContext = window.sessionStorage.getItem(CONTEXT_STORAGE_KEY)
    if (ownContext) return JSON.parse(ownContext) as StoredContext

    const scheduleContext = window.sessionStorage.getItem('sched5.seriesContext.v1')
    if (!scheduleContext) return {}
    const parsed = JSON.parse(scheduleContext) as Record<string, unknown>
    return {
      timetableId: positiveNumber(parsed.scheduleId as number) ?? positiveNumber(parsed.timetableId as number) ?? 'all',
      academicYearStart: positiveNumber(parsed.academicYearStart as number) ?? undefined,
      course: positiveNumber(parsed.kurs as number) ?? undefined,
      semester: Number(parsed.semestr) === 2 ? 2 : 1,
      educLevelId: parsed.typeBusinessId == null ? '' : String(parsed.typeBusinessId),
      formEducId: parsed.formEducId == null ? '' : String(parsed.formEducId),
      planId: positiveNumber(parsed.educPlanId as number),
      subPlanId: positiveNumber(parsed.subPlanId as number)
    }
  } catch {
    return {}
  }
}

const selectClassName = 'h-10 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20 disabled:bg-[#f1f5f9] disabled:text-[#94a3b8]'

export default function GroupsPage() {
  const initialAcademicYear = currentAcademicYearStart()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [contextReady, setContextReady] = useState(false)
  const [academicYearStart, setAcademicYearStart] = useState(initialAcademicYear)
  const [timetableId, setTimetableId] = useState<number | 'all' | 'unbound'>('all')
  const [timetables, setTimetables] = useState<TimetableListItem[]>([])
  const [timetablesLoading, setTimetablesLoading] = useState(false)
  const [course, setCourse] = useState(1)
  const [semester, setSemester] = useState<SemesterOption>(1)
  const [educLevelId, setEducLevelId] = useState('')
  const [formEducId, setFormEducId] = useState('')
  const [planId, setPlanId] = useState<number | null>(null)
  const [subPlanId, setSubPlanId] = useState<number | null>(null)
  const [allPlans, setAllPlans] = useState<StudyPlanRow[]>([])
  const [subPlans, setSubPlans] = useState<SubPlanRow[]>([])
  const [educLevels, setEducLevels] = useState<EducPlanDictionaryOption[]>([])
  const [educForms, setEducForms] = useState<EducPlanDictionaryOption[]>([])
  const [plansLoading, setPlansLoading] = useState(false)
  const [subPlansLoading, setSubPlansLoading] = useState(false)
  const [registry, setRegistry] = useState<AudienceRegistryItem[]>([])
  const [registryLoading, setRegistryLoading] = useState(false)
  const [registryError, setRegistryError] = useState('')
  const [registryTotal, setRegistryTotal] = useState(0)
  const [registryOffset, setRegistryOffset] = useState(0)
  const [statusFilter, setStatusFilter] = useState<'all' | 'used' | 'unused' | 'empty'>('all')
  const [typeFilter, setTypeFilter] = useState<AudienceType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [editingAudienceId, setEditingAudienceId] = useState<number | null>(null)
  const [registryRevision, setRegistryRevision] = useState(0)
  const [helpOpen, setHelpOpen] = useState(false)

  const retryRegistryLoad = () => {
    setRegistryError('')
    setRegistryRevision((revision) => revision + 1)
  }

  useEffect(() => {
    const openHelp = () => setHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  const numTerm = (course - 1) * 2 + semester
  const yearEnter = academicYearStart - course + 1
  const selectedEducLevelId = positiveNumber(educLevelId)
  const selectedFormEducId = positiveNumber(formEducId)
  const plans = useMemo(() => allPlans.filter((plan) => {
    if (selectedEducLevelId && plan.educLevelId !== selectedEducLevelId) return false
    if (selectedFormEducId && plan.formId !== selectedFormEducId) return false
    return true
  }), [allPlans, selectedEducLevelId, selectedFormEducId])
  const availableEducLevelIds = useMemo(() => new Set(
    allPlans
      .filter((plan) => !selectedFormEducId || plan.formId === selectedFormEducId)
      .map((plan) => plan.educLevelId)
      .filter((value): value is number => value != null)
  ), [allPlans, selectedFormEducId])
  const availableFormEducIds = useMemo(() => new Set(
    allPlans
      .filter((plan) => !selectedEducLevelId || plan.educLevelId === selectedEducLevelId)
      .map((plan) => plan.formId)
      .filter((value): value is number => value != null)
  ), [allPlans, selectedEducLevelId])
  const selectedPlan = useMemo(() => plans.find((plan) => plan.planId === planId) ?? null, [planId, plans])
  const contextPlan = useMemo(() => allPlans.find((plan) => plan.planId === planId) ?? null, [allPlans, planId])
  const selectedTimetable = useMemo(
    () => typeof timetableId === 'number' ? timetables.find((item) => item.id === timetableId) ?? null : null,
    [timetableId, timetables]
  )
  const selectedSubPlan = useMemo(() => subPlans.find((subPlan) => subPlan.subPlanId === subPlanId) ?? null, [subPlanId, subPlans])
  const plannedStudentCount = plansLoading
    ? null
    : selectedSubPlan?.activeStudents
      ?? selectedPlan?.activeStudentsCnt
      ?? plans.reduce((total, plan) => total + Math.max(0, plan.activeStudentsCnt), 0)

  useEffect(() => {
    const stored = loadStoredContext()
    setTimetableId(stored.timetableId ?? 'all')
    setAcademicYearStart(stored.academicYearStart ?? initialAcademicYear)
    setCourse(stored.course && stored.course >= 1 && stored.course <= 6 ? stored.course : 1)
    setSemester(stored.semester === 2 ? 2 : 1)
    setEducLevelId(stored.educLevelId ?? '')
    setFormEducId(stored.formEducId ?? '')
    setPlanId(stored.planId ?? null)
    setSubPlanId(stored.subPlanId ?? null)
    setSelectedFaculty(loadFacultyFromSession())
    setContextReady(true)

    const handleFacultyChanged = () => {
      setSelectedFaculty(loadFacultyFromSession())
      setTimetableId('all')
      setTimetables([])
      setPlanId(null)
      setSubPlanId(null)
    }
    window.addEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged)
    window.addEventListener('storage', handleFacultyChanged)
    return () => {
      window.removeEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged)
      window.removeEventListener('storage', handleFacultyChanged)
    }
  }, [initialAcademicYear])

  useEffect(() => {
    if (!contextReady || !selectedFaculty?.id) {
      setTimetables([])
      return
    }

    let cancelled = false
    setTimetablesLoading(true)
    getTimetablesByFaculty(selectedFaculty.id)
      .then((result) => {
        if (cancelled) return
        setTimetables(result)
        setTimetableId((current) => {
          if (current === 'unbound') return current
          if (typeof current === 'number' && result.some((item) => item.id === current)) return current
          return result[0]?.id ?? 'all'
        })
      })
      .catch(() => {
        if (cancelled) return
        setTimetables([])
        setTimetableId('all')
      })
      .finally(() => { if (!cancelled) setTimetablesLoading(false) })
    return () => { cancelled = true }
  }, [contextReady, selectedFaculty?.id])

  useEffect(() => {
    if (!selectedTimetable) return
    const year = Number.parseInt(String(selectedTimetable.academicYear).slice(0, 4), 10)
    if (Number.isFinite(year)) setAcademicYearStart(year)
    const period = String(selectedTimetable.periodName ?? '').toLocaleLowerCase('ru-RU')
    setSemester(period === '1' || period.includes('осен') || period.includes('перв') ? 1 : 2)
    if (selectedTimetable.educPlanId) {
      setPlanId(selectedTimetable.educPlanId)
      setSubPlanId(null)
    }
  }, [selectedTimetable])

  useEffect(() => {
    let cancelled = false
    fetchEducPlanDictionaries()
      .then((result) => {
        if (cancelled) return
        setEducLevels(result.educLevels)
        setEducForms(result.educForms)
      })
      .catch(() => {
        if (cancelled) return
        setEducLevels([])
        setEducForms([])
      })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!contextReady || !selectedFaculty?.id) {
      setAllPlans([])
      return
    }

    let cancelled = false
    setPlansLoading(true)
    fetchActivePlans({
      nFirm: selectedFaculty.id,
      yearStart: academicYearStart,
      numTerm,
      educLevelId: null,
      fkFormEduc: null
    })
      .then((result) => {
        if (cancelled) return
        setAllPlans(result)
      })
      .catch(() => {
        if (cancelled) return
        setAllPlans([])
        setPlanId(null)
      })
      .finally(() => { if (!cancelled) setPlansLoading(false) })
    return () => { cancelled = true }
  }, [academicYearStart, contextReady, numTerm, selectedFaculty?.id])

  useEffect(() => {
    if (plansLoading || allPlans.length === 0) return

    if (selectedEducLevelId && !allPlans.some((plan) => (
      plan.educLevelId === selectedEducLevelId
      && (!selectedFormEducId || plan.formId === selectedFormEducId)
    ))) {
      setEducLevelId('')
      return
    }

    if (selectedFormEducId && !allPlans.some((plan) => (
      plan.formId === selectedFormEducId
      && (!selectedEducLevelId || plan.educLevelId === selectedEducLevelId)
    ))) {
      setFormEducId('')
    }
  }, [allPlans, plansLoading, selectedEducLevelId, selectedFormEducId])

  useEffect(() => {
    setPlanId((current) => plans.some((plan) => plan.planId === current) ? current : null)
  }, [plans])

  useEffect(() => {
    if (!planId || !selectedPlan) {
      setSubPlans([])
      setSubPlanId(null)
      return
    }

    let cancelled = false
    setSubPlansLoading(true)
    fetchSchedulableSubplans({
      planId,
      academicYearStart,
      course,
      semesterInCourse: semester,
      planActiveStudents: selectedPlan.activeStudentsCnt
    })
      .then((result) => {
        if (cancelled) return
        setSubPlans(result)
        setSubPlanId((current) => result.some((subPlan) => subPlan.subPlanId === current) ? current : null)
      })
      .catch(() => {
        if (cancelled) return
        setSubPlans([])
        setSubPlanId(null)
      })
      .finally(() => { if (!cancelled) setSubPlansLoading(false) })
    return () => { cancelled = true }
  }, [academicYearStart, course, planId, selectedPlan, semester])

  useEffect(() => {
    if (!contextReady) return
    try {
      window.sessionStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify({
        academicYearStart,
        timetableId,
        course,
        semester,
        educLevelId,
        formEducId,
        planId,
        subPlanId
      } satisfies StoredContext))
    } catch {
      // The editor remains usable when session storage is unavailable.
    }
  }, [academicYearStart, contextReady, course, educLevelId, formEducId, planId, semester, subPlanId, timetableId])

  useEffect(() => {
    if (!contextReady || !selectedFaculty?.id) {
      setRegistry([])
      return
    }

    let cancelled = false
    const timeoutId = window.setTimeout(() => {
      setRegistryLoading(true)
      setRegistryError('')
      listAudienceRegistryAction({
        facultyId: selectedFaculty.id,
        timetableId,
        yearEnter,
        query: query.trim() || null,
        educationLevelId: positiveNumber(educLevelId),
        educationFormId: positiveNumber(formEducId),
        educPlanId: planId,
        subPlanId,
        course,
        numTerm,
        status: statusFilter,
        type: typeFilter,
        limit: 50,
        offset: registryOffset
      })
        .then((result) => {
          if (cancelled) return
          setRegistry(result.items)
          setRegistryTotal(result.totalCount)
        })
        .catch((error) => {
          if (cancelled) return
          setRegistry([])
          setRegistryTotal(0)
          setRegistryError(error instanceof Error ? error.message : 'Не удалось загрузить сохранённые составы')
        })
        .finally(() => { if (!cancelled) setRegistryLoading(false) })
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [contextReady, course, educLevelId, formEducId, numTerm, planId, query, registryOffset, registryRevision, selectedFaculty?.id, statusFilter, subPlanId, timetableId, typeFilter, yearEnter])

  useEffect(() => {
    setRegistryOffset(0)
  }, [course, educLevelId, formEducId, numTerm, planId, query, statusFilter, subPlanId, timetableId, typeFilter, yearEnter])

  return (
    <AppShell mainClassName="px-6 py-6">
      <div className="mb-3 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0b2b50]">Составы слушателей</h1>
          <p className="mt-0.5 text-sm text-[#667a96]">Реестр учебных групп, подгрупп, потоков и индивидуальных составов</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={!selectedFaculty?.id || typeof timetableId !== 'number'}
          title={typeof timetableId !== 'number' ? 'Сначала выберите расписание' : undefined}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:opacity-50"
        >
          + Новый состав
        </button>
      </div>

      <section className="mb-3 rounded-lg border border-[var(--app-border)] bg-white/92 p-3 shadow-sm">
        <label className="mb-3 block text-xs font-bold uppercase tracking-wide text-[#667a96]">
          Расписание
          <select
            className={`${selectClassName} mt-1`}
            value={timetableId}
            disabled={timetablesLoading || !selectedFaculty?.id}
            onChange={(event) => {
              const value = event.target.value
              setTimetableId(value === 'all' || value === 'unbound' ? value : Number(value))
            }}
          >
            <option value="all">Все расписания</option>
            <option value="unbound">Без расписания — требуется привязка</option>
            {timetables.map((item) => (
              <option key={item.id} value={item.id}>{item.name} (ID: {item.id})</option>
            ))}
          </select>
        </label>
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-[7rem_calc(3rem+5px)_7rem_9rem_9rem_minmax(20rem,1fr)]">
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Учебный год
            <select className={`${selectClassName} mt-1`} value={academicYearStart} disabled={Boolean(selectedTimetable)} onChange={(event) => setAcademicYearStart(Number(event.target.value))}>
              {Array.from({ length: 7 }, (_, index) => initialAcademicYear + 1 - index).map((year) => <option key={year} value={year}>{year}-{year + 1}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Курс
            <select className={`${selectClassName} mt-1`} value={course} onChange={(event) => setCourse(Number(event.target.value))}>
              {[1, 2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Семестр
            <select className={`${selectClassName} mt-1`} value={semester} disabled={Boolean(selectedTimetable)} onChange={(event) => setSemester(Number(event.target.value) === 2 ? 2 : 1)}>
              <option value={1}>Осенний</option>
              <option value={2}>Весенний</option>
            </select>
          </label>
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Уровень обр.
            <select className={`${selectClassName} mt-1`} value={educLevelId} onChange={(event) => setEducLevelId(event.target.value)}>
              <option value="">Все</option>
              {educLevels.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  disabled={!plansLoading && allPlans.length > 0 && !availableEducLevelIds.has(Number(option.value))}
                >
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Форма обучения
            <select className={`${selectClassName} mt-1`} value={formEducId} onChange={(event) => setFormEducId(event.target.value)}>
              <option value="">Все</option>
              {educForms.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  disabled={!plansLoading && allPlans.length > 0 && !availableFormEducIds.has(Number(option.value))}
                >
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div className="rounded-md bg-[#f8fafc] px-3 py-2 text-xs text-[#64748b]">
            <div className="flex items-center justify-between gap-4 whitespace-nowrap">
              <span>
                Год поступления: <strong className="text-[#0b2b50]">{yearEnter}</strong>
                {' · '}Семестр: <strong className="text-[#0b2b50]">{numTerm}</strong>
              </span>
              <span>Студентов на курсе: <strong className="text-[#0b2b50]">{plannedStudentCount ?? '—'}</strong></span>
            </div>
          </div>
        </div>

        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Учебный план
            <select className={`${selectClassName} mt-1`} value={planId ?? ''} disabled={plansLoading} onChange={(event) => { setPlanId(positiveNumber(event.target.value)); setSubPlanId(null) }}>
              <option value="">{plansLoading ? 'Загрузка планов...' : 'Все учебные планы'}</option>
              {plans.map((plan) => <option key={plan.planId} value={plan.planId}>{plan.planName} (ID: {plan.planId})</option>)}
            </select>
          </label>
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Подплан
            <select className={`${selectClassName} mt-1`} value={subPlanId ?? ''} disabled={!planId || subPlansLoading} onChange={(event) => setSubPlanId(positiveNumber(event.target.value))}>
              <option value="">{subPlansLoading ? 'Загрузка подпланов...' : 'Все подпланы'}</option>
              {subPlans.map((subPlan) => (
                <option key={subPlan.subPlanId} value={subPlan.subPlanId}>
                  №{subPlan.subPlanNumber ?? '—'} {subPlan.subPlanName}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <AudienceRegistryFilters
        query={query}
        type={typeFilter}
        status={statusFilter}
        onQueryChange={setQuery}
        onTypeChange={setTypeFilter}
        onStatusChange={setStatusFilter}
      />

      <ErrorCloud
        isVisible={Boolean(registryError)}
        message={registryError}
        onClose={() => setRegistryError('')}
        actions={(
          <button type="button" onClick={retryRegistryLoad} className="cursor-pointer rounded border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100">
            Повторить
          </button>
        )}
      />
      <TableGroups
        groups={registry}
        totalCount={registryTotal}
        loading={registryLoading}
        selectedFac={selectedFaculty?.id ?? null}
        onOpen={setEditingAudienceId}
      />
      {registryTotal > 50 ? (
        <div className="mt-3 flex items-center justify-end gap-3 text-sm text-[#64748b]">
          <span>{registryOffset + 1}–{Math.min(registryOffset + 50, registryTotal)} из {registryTotal}</span>
          <button type="button" disabled={registryOffset === 0} onClick={() => setRegistryOffset((offset) => Math.max(0, offset - 50))} className="h-9 cursor-pointer rounded-md border bg-white px-3 disabled:cursor-not-allowed disabled:opacity-50">Назад</button>
          <button type="button" disabled={registryOffset + 50 >= registryTotal} onClick={() => setRegistryOffset((offset) => offset + 50)} className="h-9 cursor-pointer rounded-md border bg-white px-3 disabled:cursor-not-allowed disabled:opacity-50">Далее</button>
        </div>
      ) : null}

      <AudienceEditorModal
        open={createOpen || editingAudienceId != null}
        mode={createOpen ? 'create' : 'edit'}
        audienceId={editingAudienceId}
        defaultContext={{
          facultyId: selectedFaculty?.id ?? null,
          timetableId: typeof timetableId === 'number' ? timetableId : null,
          scopeType: typeof timetableId === 'number' ? 'timetable' : null,
          courseNo: course,
          educationFormId: contextPlan?.formId ?? positiveNumber(formEducId),
          educationLevelId: contextPlan?.educLevelId ?? positiveNumber(educLevelId),
          educPlanId: planId,
          subPlanId,
          numTerm,
          yearEnter
        }}
        onClose={() => { setCreateOpen(false); setEditingAudienceId(null) }}
        onSaved={() => setRegistryRevision((revision) => revision + 1)}
        onDeleted={() => setRegistryRevision((revision) => revision + 1)}
      />
      <HelpDocumentDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Справка: составы слушателей"
        summary="Контекст, классификация, участники, ограничения и SQL экрана"
        slug="groups"
        frameTitle="Справка по составам слушателей"
      />
    </AppShell>
  )
}
