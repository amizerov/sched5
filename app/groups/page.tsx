'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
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
import { listTimetablesByFaculty, type TimetableRow } from '@/app/schedule/timetable/actions'
import type { AudienceRegistryItem } from '@/lib/audienceTypes'
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import { resolveReportWorkingTimetable } from '@/lib/report-working-context'
import { listAudienceRegistryAction } from './actions'
import TableGroups from './TableGroups'
import AudienceEditorModal from './components/AudienceEditorModal'

const CONTEXT_STORAGE_KEY = 'sched5.groups.editorContext.v1'

type StoredContext = {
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
    const ownParsed = ownContext ? JSON.parse(ownContext) as StoredContext : {}
    const scheduleContext = window.sessionStorage.getItem('sched5.seriesContext.v1')
    if (!scheduleContext) return ownParsed
    const parsed = JSON.parse(scheduleContext) as Record<string, unknown>
    return {
      ...ownParsed,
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

function GroupsContent() {
  const initialAcademicYear = currentAcademicYearStart()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [contextReady, setContextReady] = useState(false)
  const [academicYearStart, setAcademicYearStart] = useState(initialAcademicYear)
  const [timetableId, setTimetableId] = useState<number | 'all' | 'unbound'>('all')
  const [timetables, setTimetables] = useState<TimetableRow[]>([])
  const [timetableContextState, setTimetableContextState] = useState<'idle' | 'loading' | 'ready' | 'no-faculty' | 'no-timetables' | 'no-working' | 'error'>('idle')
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
  const academicYearLabel = `${academicYearStart}-${academicYearStart + 1}`
  const semesterLabel = semester === 2 ? 'Весенний' : 'Осенний'
  const plannedStudentCount = plansLoading
    ? null
    : selectedSubPlan?.activeStudents
      ?? selectedPlan?.activeStudentsCnt
      ?? plans.reduce((total, plan) => total + Math.max(0, plan.activeStudentsCnt), 0)

  useEffect(() => {
    const stored = loadStoredContext()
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
      setTimetableContextState('loading')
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
      setTimetableId('all')
      setTimetableContextState('no-faculty')
      return
    }

    let cancelled = false
    setTimetableContextState('loading')
    setTimetableId('all')
    listTimetablesByFaculty(selectedFaculty.id)
      .then((result) => {
        if (cancelled) return
        if (!result.success) {
          setTimetables([])
          setTimetableId('all')
          setTimetableContextState('error')
          return
        }
        const resolution = resolveReportWorkingTimetable(result.rows)
        setTimetables(result.rows)
        setTimetableContextState(resolution.state)
        setTimetableId(resolution.timetable?.id ?? 'all')
      })
      .catch(() => {
        if (cancelled) return
        setTimetables([])
        setTimetableId('all')
        setTimetableContextState('error')
      })
    return () => { cancelled = true }
  }, [contextReady, selectedFaculty?.id])

  useEffect(() => {
    if (!selectedTimetable) return
    const year = Number.parseInt(String(selectedTimetable.academicYear).slice(0, 4), 10)
    if (Number.isFinite(year)) setAcademicYearStart(year)
    setSemester(selectedTimetable.semestr)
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
    if (!planId || !selectedPlan || !selectedFaculty?.id) {
      setSubPlans([])
      setSubPlanId(null)
      return
    }

    let cancelled = false
    setSubPlansLoading(true)
    fetchSchedulableSubplans({
      nFirm: selectedFaculty.id,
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
    if (!contextReady || !selectedFaculty?.id || timetableContextState !== 'ready' || typeof timetableId !== 'number') {
      setRegistry([])
      setRegistryTotal(0)
      setRegistryLoading(false)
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
        status: 'all',
        type: 'all',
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
  }, [contextReady, course, educLevelId, formEducId, numTerm, planId, query, registryOffset, registryRevision, selectedFaculty?.id, subPlanId, timetableContextState, timetableId, yearEnter])

  useEffect(() => {
    setRegistryOffset(0)
  }, [course, educLevelId, formEducId, numTerm, planId, query, subPlanId, timetableId, yearEnter])

  return (
    <AppShell
      pageClassName="h-dvh min-h-0 overflow-hidden"
      mainClassName="flex h-full min-h-0 flex-col px-6 py-5"
    >
      <div className="mb-3">
        <div>
          <p className="mt-0.5 text-sm text-[#667a96]">
            Учебный год: <span className="font-semibold text-[#0b2b50]">{academicYearLabel}</span>
            {' · '}
            Семестр: <span className="font-semibold text-[#0b2b50]">{semesterLabel}</span>
            {' · '}
            Год поступления: <span className="font-semibold text-[#0b2b50]">{yearEnter}</span>
            {' · '}
            Семестр обучения: <span className="font-semibold text-[#0b2b50]">{numTerm}</span>
            {' · '}
            Количество студентов: <span className="font-semibold text-[#0b2b50]">{plannedStudentCount ?? '—'}</span>
          </p>
        </div>
      </div>

      <section className="mb-3 rounded-lg border border-[var(--app-border)] bg-white/92 p-3 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[4rem_9rem_9rem_minmax(16rem,1fr)_minmax(16rem,1fr)]">
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Курс
            <select className={`${selectClassName} mt-1`} value={course} onChange={(event) => setCourse(Number(event.target.value))}>
              {[1, 2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value}</option>)}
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
      <div className="min-h-0 flex-1">
        <TableGroups
          groups={registry}
          totalCount={registryTotal}
          loading={registryLoading}
          selectedFac={selectedFaculty?.id ?? null}
          query={query}
          onOpen={setEditingAudienceId}
          onQueryChange={setQuery}
          onCreate={() => setCreateOpen(true)}
          createDisabled={!selectedFaculty?.id || timetableContextState !== 'ready' || typeof timetableId !== 'number'}
          createDisabledReason={timetableContextState === 'loading'
            ? 'Определяем рабочее расписание факультета'
            : timetableContextState === 'no-working'
              ? 'У факультета не назначено рабочее расписание'
              : timetableContextState === 'no-timetables'
                ? 'У факультета пока нет расписаний'
                : timetableContextState === 'error'
                  ? 'Не удалось определить рабочее расписание факультета'
                  : undefined}
        />
      </div>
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

export default function GroupsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#667a96]">Загрузка составов...</div>}>
      <GroupsContent />
    </Suspense>
  )
}
