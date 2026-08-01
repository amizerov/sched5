'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import type { TimetableDetails } from '../actions'
import { deleteTimetable, loadWorkingTimetableCoverage, updateTimetable } from '../actions'
import { EducPlansTable } from '../components/educplans'
import TimetableEditorHelpDialog from '../components/TimetableEditorHelpDialog'
import Alert from '@/components/Alert'
import ConcurrencyConflictDialog from '@/components/ConcurrencyConflictDialog'
import ScheduleAuditDialog from '@/components/ScheduleAuditDialog'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import {
  getCurrentAcademicYearStart,
  parseAcademicYearStart,
  TimetableDetailsForm,
  type TimetableFormState,
  toAcademicYearString
} from '../components/details'

function computeNumTerm(kurs: number, semestr: number): number {
  const k = Number(kurs)
  const s = Number(semestr)
  if (!Number.isFinite(k) || k < 1) return NaN
  if (!Number.isFinite(s) || (s !== 1 && s !== 2)) return NaN
  return (k - 1) * 2 + s
}

function normalizeKurs(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(numeric)) return 1
  return Math.min(6, Math.max(1, Math.trunc(numeric)))
}

function getKursStorageKey(timetableId: number): string {
  return `sched5.timetable.${timetableId}.kurs.v1`
}

export default function TimetableEditorClient(props: {
  timetable: TimetableDetails
}) {
  const router = useRouter()
  const { state: seriesContext, isHydrated: isSeriesContextHydrated } = useSeriesContext()
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<string>('')
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isAuditOpen, setIsAuditOpen] = useState(false)
  const [expectedRowVersion, setExpectedRowVersion] = useState(props.timetable.rowVersion)
  const [conflictEntity, setConflictEntity] = useState<string | null>(null)
  const [workingCoveragePercent, setWorkingCoveragePercent] = useState<number | null | undefined>(undefined)

  const initialState = useMemo<TimetableFormState>(() => ({
    name: props.timetable.name,
    description: props.timetable.description ?? '',
    educPlanId: props.timetable.educPlanId ?? null,
    yearStart: parseAcademicYearStart(props.timetable.academicYear) ?? getCurrentAcademicYearStart(),
    semestr: props.timetable.semestr,
    startDate: props.timetable.startDate,
    endDate: props.timetable.endDate,
    status: props.timetable.status
  }), [props.timetable])

  const [form, setForm] = useState<TimetableFormState>(initialState)

  const [kurs, setKurs] = useState<number>(1)
  const [isKursHydrated, setIsKursHydrated] = useState(false)

  const academicYearStart = useMemo(() => form.yearStart, [form.yearStart])
  const semestr = useMemo(() => form.semestr, [form.semestr])
  const nFirm = props.timetable.nFirm ?? null

  const isDirty = useMemo(() => {
    return form.name !== initialState.name || form.description !== initialState.description || form.status !== initialState.status
  }, [form, initialState])

  useEffect(() => {
    setExpectedRowVersion(props.timetable.rowVersion)
  }, [props.timetable.rowVersion])

  useEffect(() => {
    let cancelled = false
    if (!props.timetable.isWorking) {
      setWorkingCoveragePercent(undefined)
      return
    }

    setWorkingCoveragePercent(undefined)
    loadWorkingTimetableCoverage(props.timetable.id)
      .then((coverage) => {
        if (!cancelled) setWorkingCoveragePercent(coverage?.coveragePercent ?? null)
      })
      .catch((error) => {
        if (cancelled) return
        console.error('Failed to load working timetable coverage', error)
        setWorkingCoveragePercent(null)
      })

    return () => {
      cancelled = true
    }
  }, [props.timetable.id, props.timetable.isWorking])

  useEffect(() => {
    if (typeof window === 'undefined' || !isSeriesContextHydrated) return

    const storageKey = getKursStorageKey(props.timetable.id)

    if (seriesContext.timetableId === props.timetable.id && seriesContext.kurs != null) {
      setKurs(normalizeKurs(seriesContext.kurs))
      setIsKursHydrated(true)
      return
    }

    try {
      const stored = window.sessionStorage.getItem(storageKey)
      if (stored != null) {
        setKurs(normalizeKurs(stored))
        setIsKursHydrated(true)
        return
      }
    } catch {
      // ignore storage errors
    }

    if (seriesContext.kurs != null) {
      setKurs(normalizeKurs(seriesContext.kurs))
    }
    setIsKursHydrated(true)
  }, [isSeriesContextHydrated, props.timetable.id, seriesContext.timetableId, seriesContext.kurs])

  useEffect(() => {
    if (typeof window === 'undefined' || !isKursHydrated) return

    try {
      window.sessionStorage.setItem(getKursStorageKey(props.timetable.id), String(normalizeKurs(kurs)))
    } catch {
      // ignore storage errors
    }
  }, [isKursHydrated, props.timetable.id, kurs])

  useEffect(() => {
    const openHelp = () => setIsHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  const save = () => {
    setMessage('')
    startTransition(async () => {
      const res = await updateTimetable(props.timetable.id, {
        name: form.name,
        description: form.description,
        educPlanId: initialState.educPlanId,
        academicYear: toAcademicYearString(initialState.yearStart),
        semestr: initialState.semestr,
        startDate: initialState.startDate,
        endDate: initialState.endDate,
        status: form.status,
        expectedRowVersion
      })

      if (!res.success) {
        if (res.code === 'ROW_VERSION_CONFLICT') {
          setConflictEntity(res.conflictEntity ?? 'Timetable')
          return
        }
        setMessage(res.message || 'Ошибка сохранения')
        return
      }

      if (res.rowVersion) setExpectedRowVersion(res.rowVersion)
      setMessage(res.message)
      router.refresh()
    })
  }

  const remove = () => {
    setIsDeleteAlertOpen(true)
  }

  const confirmRemove = () => {
    setMessage('')
    startTransition(async () => {
      const res = await deleteTimetable(props.timetable.id)
      if (!res.success) {
        setMessage(res.message || 'Ошибка удаления')
        return
      }
      setIsDeleteAlertOpen(false)
      router.push('/schedule/timetable')
    })
  }

  return (
    <section className="mx-auto w-full max-w-[1120px] py-6">
      <TimetableDetailsForm
        timetable={props.timetable}
        form={form}
        setForm={setForm}
        message={message}
        onCloseMessage={() => setMessage('')}
        isPending={isPending}
        isDirty={isDirty}
        onSave={save}
        onDelete={remove}
        onOpenHistory={() => setIsAuditOpen(true)}
      />

      {props.timetable.isWorking ? (
        <div className="mt-4 rounded-lg border border-[#b9d5e8] bg-[#f4f9fc] px-5 py-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-[#0b2b50]">Заполненность рабочего расписания</span>
            <span className="text-sm font-bold text-[#315f85]">
              {workingCoveragePercent === undefined ? 'рассчитывается…' : workingCoveragePercent == null ? '—' : `${workingCoveragePercent}%`}
            </span>
            <div className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-[#dbe5ef]">
              <div
                className="h-full rounded-full bg-[#3b82b6]"
                style={{ width: `${workingCoveragePercent ?? 0}%` }}
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="mt-5 rounded-xl border border-[#dbe3ec] bg-white p-5 shadow-sm">
        {isKursHydrated ? (
          <EducPlansTable
            timetableId={props.timetable.id}
            timetableName={form.name || props.timetable.name}
            nFirm={nFirm}
            academicYearStart={academicYearStart}
            semestr={semestr}
            kurs={kurs}
            setKurs={setKurs}
            selectedEducPlanId={form.educPlanId}
          />
        ) : (
          <div className="py-10 text-center text-sm text-[#64748b]">Восстановление выбранного курса…</div>
        )}
      </div>

      <Alert
        isOpen={isDeleteAlertOpen}
        title="Удалить расписание?"
        message={`Расписание "${form.name || props.timetable.name}" будет удалено. Это действие нельзя отменить.`}
        type="danger"
        confirmText="Удалить"
        cancelText="Отмена"
        isPending={isPending}
        onConfirm={confirmRemove}
        onCancel={() => setIsDeleteAlertOpen(false)}
      />
      <ConcurrencyConflictDialog
        isOpen={conflictEntity != null}
        entity={conflictEntity}
        onReload={() => window.location.reload()}
        onStay={() => setConflictEntity(null)}
      />
      {isHelpOpen ? <TimetableEditorHelpDialog open onClose={() => setIsHelpOpen(false)} /> : null}
      <ScheduleAuditDialog
        open={isAuditOpen}
        onClose={() => setIsAuditOpen(false)}
        timetableId={props.timetable.id}
      />
    </section>
  )
}
