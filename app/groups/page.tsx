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
import { deleteAudienceAction, saveAudienceAction } from '@/app/schedule/audiences/actions'
import type { AudienceRegistryItem } from '@/lib/audienceTypes'
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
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
    if (ownContext) return JSON.parse(ownContext) as StoredContext

    const scheduleContext = window.sessionStorage.getItem('sched5.seriesContext.v1')
    if (!scheduleContext) return {}
    const parsed = JSON.parse(scheduleContext) as Record<string, unknown>
    return {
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
  const [course, setCourse] = useState(1)
  const [semester, setSemester] = useState<SemesterOption>(1)
  const [educLevelId, setEducLevelId] = useState('')
  const [formEducId, setFormEducId] = useState('')
  const [planId, setPlanId] = useState<number | null>(null)
  const [subPlanId, setSubPlanId] = useState<number | null>(null)
  const [plans, setPlans] = useState<StudyPlanRow[]>([])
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
  const [query, setQuery] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createSaving, setCreateSaving] = useState(false)
  const [editingAudienceId, setEditingAudienceId] = useState<number | null>(null)
  const [registryRevision, setRegistryRevision] = useState(0)

  const numTerm = (course - 1) * 2 + semester
  const yearEnter = academicYearStart - course + 1
  const selectedPlan = useMemo(() => plans.find((plan) => plan.planId === planId) ?? null, [planId, plans])
  const selectedSubPlan = useMemo(() => subPlans.find((subPlan) => subPlan.subPlanId === subPlanId) ?? null, [subPlanId, subPlans])
  const plannedStudentCount = selectedSubPlan?.activeStudents ?? selectedPlan?.activeStudentsCnt ?? null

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
      setPlans([])
      return
    }

    let cancelled = false
    setPlansLoading(true)
    fetchActivePlans({
      nFirm: selectedFaculty.id,
      yearStart: academicYearStart,
      numTerm,
      educLevelId: positiveNumber(educLevelId),
      fkFormEduc: positiveNumber(formEducId)
    })
      .then((result) => {
        if (cancelled) return
        setPlans(result)
        setPlanId((current) => result.some((plan) => plan.planId === current) ? current : null)
      })
      .catch(() => {
        if (cancelled) return
        setPlans([])
        setPlanId(null)
      })
      .finally(() => { if (!cancelled) setPlansLoading(false) })
    return () => { cancelled = true }
  }, [academicYearStart, contextReady, educLevelId, formEducId, numTerm, selectedFaculty?.id])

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
        setSubPlanId((current) => result.some((subPlan) => subPlan.subPlanId === current) ? current : (result[0]?.subPlanId ?? null))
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
  }, [academicYearStart, contextReady, course, educLevelId, formEducId, planId, semester, subPlanId])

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
        yearEnter,
        query: query.trim() || null,
        educationLevelId: positiveNumber(educLevelId),
        educationFormId: positiveNumber(formEducId),
        educPlanId: planId,
        subPlanId,
        course,
        numTerm,
        status: statusFilter,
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
  }, [contextReady, course, educLevelId, formEducId, numTerm, planId, query, registryOffset, registryRevision, selectedFaculty?.id, statusFilter, subPlanId, yearEnter])

  useEffect(() => {
    setRegistryOffset(0)
  }, [course, educLevelId, formEducId, numTerm, planId, query, statusFilter, subPlanId, yearEnter])

  const handleCreate = async () => {
    const name = createName.trim()
    if (!name || !selectedFaculty?.id) return
    setCreateSaving(true)
    try {
      const created = await saveAudienceAction({
        allowEmpty: true,
        name,
        shortName: name,
        type: 'virtual',
        facultyId: selectedFaculty.id,
        courseNo: course,
        educationFormId: positiveNumber(formEducId),
        educationLevelId: positiveNumber(educLevelId),
        educPlanId: planId,
        subPlanId,
        numTerm,
        yearEnter,
        expectedCount: 0,
        isActive: true,
        sourceSystem: 'manual',
        memberIds: [],
        partAudienceIds: []
      })
      setCreateOpen(false)
      setCreateName('')
      setRegistryRevision((revision) => revision + 1)
      setEditingAudienceId(created.id)
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Не удалось создать состав')
    } finally {
      setCreateSaving(false)
    }
  }

  const handleDelete = async (audience: AudienceRegistryItem) => {
    if (audience.usageCount > 0) {
      window.alert(`Состав используется в ${audience.usageCount} сериях. Сначала откройте редактор и проверьте связи.`)
      return
    }
    if (!window.confirm(`Удалить состав «${audience.name}»?`)) return

    try {
      await deleteAudienceAction(audience.id)
      setRegistryRevision((revision) => revision + 1)
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Не удалось удалить состав')
    }
  }

  return (
    <AppShell mainClassName="px-6 py-6">
      <section className="mb-4 rounded-lg border border-[var(--app-border)] bg-white/92 p-4 shadow-[var(--app-shadow-lg)]">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-[7rem_calc(3rem+5px)_7rem_9rem_9rem_minmax(20rem,1fr)]">
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Учебный год
            <select className={`${selectClassName} mt-1`} value={academicYearStart} onChange={(event) => setAcademicYearStart(Number(event.target.value))}>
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
            <select className={`${selectClassName} mt-1`} value={semester} onChange={(event) => setSemester(Number(event.target.value) === 2 ? 2 : 1)}>
              <option value={1}>Осенний</option>
              <option value={2}>Весенний</option>
            </select>
          </label>
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Уровень обр.
            <select className={`${selectClassName} mt-1`} value={educLevelId} onChange={(event) => setEducLevelId(event.target.value)}>
              <option value="">Все</option>
              {educLevels.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold uppercase tracking-wide text-[#667a96]">
            Форма обучения
            <select className={`${selectClassName} mt-1`} value={formEducId} onChange={(event) => setFormEducId(event.target.value)}>
              <option value="">Все</option>
              {educForms.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <div className="rounded-md bg-[#f8fafc] px-3 py-2 text-xs text-[#64748b]">
            <div className="flex items-center justify-between gap-4 whitespace-nowrap">
              <span>
                Год поступления: <strong className="text-[#0b2b50]">{yearEnter}</strong>
                {' · '}Семестр: <strong className="text-[#0b2b50]">{numTerm}</strong>
              </span>
              <span>Студентов: <strong className="text-[#0b2b50]">{plannedStudentCount ?? '—'}</strong></span>
            </div>
            <div className="mt-1 truncate" title={selectedSubPlan?.specialtyName ?? undefined}>
              Специальность: <strong className="text-[#0b2b50]">{selectedSubPlan?.specialtyName ?? '—'}</strong>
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

      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Фильтры составов">
        {([
          ['all', 'Все'],
          ['used', 'Используемые'],
          ['unused', 'Неиспользуемые'],
          ['empty', 'Пустые']
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setStatusFilter(value)}
            className={`h-9 cursor-pointer rounded-md border px-4 text-sm font-semibold transition ${statusFilter === value ? 'border-[#3b7fb3] bg-[#e7f1fb] text-[#2f6f9f]' : 'border-[#dbe4ee] bg-white text-[#64748b] hover:bg-[#f8fafc]'}`}
          >
            {label}
          </button>
        ))}
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по названию"
          aria-label="Поиск по названию состава"
          className="ml-auto h-9 min-w-[220px] flex-1 rounded-md border border-[#dbe4ee] bg-white px-3 text-sm text-[#0b2b50] outline-none focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20 sm:max-w-sm"
        />
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={!selectedFaculty?.id}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Создать состав
        </button>
      </div>

      {registryError ? (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{registryError}</span>
          <button type="button" onClick={() => setRegistryRevision((revision) => revision + 1)} className="cursor-pointer rounded border border-red-300 bg-white px-3 py-1 font-semibold">Повторить</button>
        </div>
      ) : null}
      <TableGroups
        groups={registry}
        totalCount={registryTotal}
        loading={registryLoading}
        selectedFac={selectedFaculty?.id ?? null}
        planName={selectedPlan?.planName ?? null}
        subPlanName={selectedSubPlan?.subPlanName ?? null}
        onOpen={setEditingAudienceId}
        onDelete={(audience) => void handleDelete(audience)}
      />
      {registryTotal > 50 ? (
        <div className="mt-3 flex items-center justify-end gap-3 text-sm text-[#64748b]">
          <span>{registryOffset + 1}–{Math.min(registryOffset + 50, registryTotal)} из {registryTotal}</span>
          <button type="button" disabled={registryOffset === 0} onClick={() => setRegistryOffset((offset) => Math.max(0, offset - 50))} className="h-9 cursor-pointer rounded-md border bg-white px-3 disabled:cursor-not-allowed disabled:opacity-50">Назад</button>
          <button type="button" disabled={registryOffset + 50 >= registryTotal} onClick={() => setRegistryOffset((offset) => offset + 50)} className="h-9 cursor-pointer rounded-md border bg-white px-3 disabled:cursor-not-allowed disabled:opacity-50">Далее</button>
        </div>
      ) : null}

      <AudienceEditorModal
        open={editingAudienceId != null}
        audienceId={editingAudienceId}
        onClose={() => setEditingAudienceId(null)}
        onSaved={() => setRegistryRevision((revision) => revision + 1)}
        onDeleted={() => setRegistryRevision((revision) => revision + 1)}
      />

      {createOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 px-4" onMouseDown={() => setCreateOpen(false)}>
          <div className="w-full max-w-md rounded-lg border border-[#dbe4ee] bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
            <div className="border-b border-[#e2e8f0] px-5 py-4">
              <h3 className="text-lg font-bold text-[#0b2b50]">Новый состав слушателей</h3>
              <p className="mt-1 text-sm text-[#64748b]">Создайте пустой состав, затем наполните его в редакторе.</p>
            </div>
            <div className="space-y-4 px-5 py-5">
              <label className="block text-sm font-semibold text-[#334155]">
                Название
                <input autoFocus value={createName} onChange={(event) => setCreateName(event.target.value)} className={`${selectClassName} mt-1 font-normal`} />
              </label>
            </div>
            <div className="flex justify-end gap-3 border-t border-[#e2e8f0] bg-[#fffdf2] px-5 py-4">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-10 cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold">Отмена</button>
              <button type="button" disabled={!createName.trim() || createSaving} onClick={() => void handleCreate()} className="h-10 cursor-pointer rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                {createSaving ? 'Создание...' : 'Создать и открыть'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  )
}
