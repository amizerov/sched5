'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import type { TimetableDetails } from '../actions'
import { deleteTimetable, loadWorkingTimetableCoverage, saveTimetableBellSchemeSettings, updateTimetable } from '../actions'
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
import { getTimetableCourseStorageKey, normalizeTimetableCourse, saveTimetableCourse } from '@/lib/timetable-course-context'
import TimetableBellSchemesEditor, { type TimetableBellSchemeState } from '../components/TimetableBellSchemesEditor'

function computeNumTerm(kurs: number, semestr: number): number {
  const k = Number(kurs)
  const s = Number(semestr)
  if (!Number.isFinite(k) || k < 1) return NaN
  if (!Number.isFinite(s) || (s !== 1 && s !== 2)) return NaN
  return (k - 1) * 2 + s
}

export default function TimetableEditorClient(props: {
  timetable: TimetableDetails
  mode?: 'page' | 'dialog'
  onSaved?: () => void
  onDeleted?: () => void
  onCancel?: () => void
  onMakeWorking?: () => void
  isMakingWorking?: boolean
}) {
  const router = useRouter()
  const { state: seriesContext, isHydrated: isSeriesContextHydrated } = useSeriesContext()
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<string>('')
  const [messageVariant, setMessageVariant] = useState<'success' | 'error'>('success')
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isAuditOpen, setIsAuditOpen] = useState(false)
  const [expectedRowVersion, setExpectedRowVersion] = useState(props.timetable.rowVersion)
  const [conflictEntity, setConflictEntity] = useState<string | null>(null)
  const [workingCoveragePercent, setWorkingCoveragePercent] = useState<number | null | undefined>(undefined)
  const [bellSchemeState, setBellSchemeState] = useState<TimetableBellSchemeState | null>(null)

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
  const isDialog = props.mode === 'dialog'
  const isReadOnly = props.timetable.status === 'archived'
  const hasExpandedDescription = isDialog

  const isDirty = useMemo(() => {
    const formDirty = form.name !== initialState.name || form.description !== initialState.description || form.status !== initialState.status
    const bellDirty = bellSchemeState != null
      && (bellSchemeState.schemeIds.join(',') !== bellSchemeState.initialSchemeIds.join(',')
        || bellSchemeState.defaultSchemeId !== bellSchemeState.initialDefaultSchemeId)
    return formDirty || bellDirty
  }, [bellSchemeState, form, initialState])

  useEffect(() => {
    setExpectedRowVersion(props.timetable.rowVersion)
  }, [props.timetable.rowVersion])

  useEffect(() => {
    let cancelled = false
    if (!isDialog || !props.timetable.isWorking) {
      setWorkingCoveragePercent(null)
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
  }, [isDialog, props.timetable.id, props.timetable.isWorking])

  useEffect(() => {
    if (typeof window === 'undefined' || !isSeriesContextHydrated) return

    const storageKey = getTimetableCourseStorageKey(props.timetable.id)

    if (seriesContext.timetableId === props.timetable.id && seriesContext.kurs != null) {
      setKurs(normalizeTimetableCourse(seriesContext.kurs))
      setIsKursHydrated(true)
      return
    }

    try {
      const stored = window.sessionStorage.getItem(storageKey)
      if (stored != null) {
        setKurs(normalizeTimetableCourse(stored))
        setIsKursHydrated(true)
        return
      }
    } catch {
      // ignore storage errors
    }

    if (seriesContext.kurs != null) {
      setKurs(normalizeTimetableCourse(seriesContext.kurs))
    }
    setIsKursHydrated(true)
  }, [isSeriesContextHydrated, props.timetable.id, seriesContext.timetableId, seriesContext.kurs])

  useEffect(() => {
    if (typeof window === 'undefined' || !isKursHydrated) return

    saveTimetableCourse(props.timetable.id, kurs)
  }, [isKursHydrated, props.timetable.id, kurs])

  useEffect(() => {
    const openHelp = () => setIsHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  const save = () => {
    setMessage('')
    setMessageVariant('success')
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
        setMessageVariant('error')
        setMessage(res.message || 'Ошибка сохранения')
        return
      }

      if (res.rowVersion) setExpectedRowVersion(res.rowVersion)
      if (bellSchemeState?.configured) {
        const bellResult = await saveTimetableBellSchemeSettings({
          timetableId: props.timetable.id,
          schemeIds: bellSchemeState.schemeIds,
          defaultSchemeId: bellSchemeState.defaultSchemeId
        })
        if (!bellResult.success) {
          setMessageVariant('error')
          setMessage(`${res.message} ${bellResult.message}`)
          return
        }
      }
      setMessage(res.message)
      props.onSaved?.()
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
      if (props.onDeleted) props.onDeleted()
      else router.push('/schedule/timetable')
    })
  }

  return (
    <section className={isDialog
      ? 'flex h-full min-h-0 w-full flex-col py-4'
      : 'mx-auto w-full max-w-[1120px] py-6'}>
      {isDialog ? (
        <>
          {isReadOnly ? (
            <div className="mb-4 rounded-lg border border-[#dbe3ec] bg-[#f8fafc] px-4 py-3 text-sm text-[#52657d]">
              Архивное расписание доступно только для просмотра. Его свойства и содержимое нельзя изменить.
            </div>
          ) : null}
          <TimetableBellSchemesEditor
            timetableId={props.timetable.id}
            readOnly={isReadOnly}
            onChange={setBellSchemeState}
          />
          <TimetableDetailsForm
            timetable={props.timetable}
            form={form}
            setForm={setForm}
            message={message}
            messageVariant={messageVariant}
            onCloseMessage={() => setMessage('')}
            isPending={isPending}
            isDirty={isDirty}
            onSave={save}
            onDelete={remove}
            onCancel={props.onCancel}
            onMakeWorking={props.onMakeWorking}
            isMakingWorking={props.isMakingWorking}
            onOpenHistory={() => setIsAuditOpen(true)}
            coveragePercent={props.timetable.isWorking ? workingCoveragePercent : null}
            showHeader={false}
            readOnly={isReadOnly}
            inlineDescription={hasExpandedDescription}
            fillAvailableHeight={hasExpandedDescription}
          />
        </>
      ) : null}

      {!isDialog ? (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#020817]">Контекст расписания</h1>
            <p className="mt-1 text-sm font-medium text-[#64748b]">
              {props.timetable.name} · ID {props.timetable.id} · Учебный год {props.timetable.academicYear} · Семестр {props.timetable.semestr === 1 ? 'Осенний' : 'Весенний'}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/schedule/timetable"
              className="text-sm font-medium text-[#315f85] hover:underline"
            >
              ← Назад
            </Link>
          </div>
        </div>
      ) : null}

      {props.timetable.isWorking && !isDialog ? (
        <div className="rounded-xl border border-[#dbe3ec] bg-white p-5 shadow-sm">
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
      ) : null}

      {isDialog ? (
        <>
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
          <ScheduleAuditDialog
            open={isAuditOpen}
            onClose={() => setIsAuditOpen(false)}
            timetableId={props.timetable.id}
          />
        </>
      ) : null}
      {isHelpOpen ? <TimetableEditorHelpDialog open onClose={() => setIsHelpOpen(false)} /> : null}
    </section>
  )
}
