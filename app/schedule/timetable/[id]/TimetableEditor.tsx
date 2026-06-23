'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import type { TimetableDetails } from '../actions'
import { deleteTimetable, getTermDates, updateTimetable } from '../actions'
import { EducPlansTable } from '../components/educplans'
import Alert from '@/components/Alert'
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
  const { state: seriesContext } = useSeriesContext()
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<string>('')
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false)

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
  const [datesTouched, setDatesTouched] = useState(false)

  const academicYearStart = useMemo(() => form.yearStart, [form.yearStart])
  const semestr = useMemo(() => form.semestr, [form.semestr])
  const nFirm = props.timetable.nFirm ?? null

  const isDirty = useMemo(() => {
    return JSON.stringify(form) !== JSON.stringify(initialState)
  }, [form, initialState])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const storageKey = getKursStorageKey(props.timetable.id)

    if (seriesContext.timetableId === props.timetable.id && seriesContext.kurs != null) {
      setKurs(normalizeKurs(seriesContext.kurs))
      return
    }

    try {
      const stored = window.sessionStorage.getItem(storageKey)
      if (stored != null) {
        setKurs(normalizeKurs(stored))
        return
      }
    } catch {
      // ignore storage errors
    }

    if (seriesContext.kurs != null) {
      setKurs(normalizeKurs(seriesContext.kurs))
    }
  }, [props.timetable.id, seriesContext.timetableId, seriesContext.kurs])

  useEffect(() => {
    if (typeof window === 'undefined') return

    try {
      window.sessionStorage.setItem(getKursStorageKey(props.timetable.id), String(normalizeKurs(kurs)))
    } catch {
      // ignore storage errors
    }
  }, [props.timetable.id, kurs])

  useEffect(() => {
    const planId = form.educPlanId
    if (!planId) return
    if (!Number.isFinite(form.yearStart) || form.yearStart <= 1900) return

    const term = computeNumTerm(kurs, form.semestr)
    if (!Number.isFinite(term)) return
    if (datesTouched) return

    let cancelled = false
    getTermDates({ planId, yearStudy: form.yearStart, term })
      .then((res) => {
        if (cancelled) return
        if (!res.success) return
        setForm((prev) => {
          if (prev.startDate === res.startDate && prev.endDate === res.endDate) return prev
          return { ...prev, startDate: res.startDate, endDate: res.endDate }
        })
      })
      .catch((e) => {
        console.error('Failed to load term dates', e)
      })

    return () => {
      cancelled = true
    }
  }, [form.educPlanId, form.yearStart, form.semestr, kurs, datesTouched])

  const save = () => {
    setMessage('')
    startTransition(async () => {
      const res = await updateTimetable(props.timetable.id, {
        name: form.name,
        description: form.description,
        educPlanId: form.educPlanId,
        academicYear: toAcademicYearString(form.yearStart),
        semestr: form.semestr,
        startDate: form.startDate,
        endDate: form.endDate,
        status: form.status
      })

      if (!res.success) {
        setMessage(res.message || 'Ошибка сохранения')
        return
      }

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
    <section className="bg-white px-6 py-6">
      <TimetableDetailsForm
        timetable={props.timetable}
        form={form}
        setForm={(updater) => {
          setForm((prev) => {
            const next = typeof updater === 'function' ? (updater as any)(prev) : updater
            if (next.startDate !== prev.startDate || next.endDate !== prev.endDate) setDatesTouched(true)
            return next
          })
        }}
        message={message}
        onCloseMessage={() => setMessage('')}
        isPending={isPending}
        isDirty={isDirty}
        onSave={save}
        onDelete={remove}
      />

      <div className="my-6">
        <div className="h-px w-full bg-[#e2e8f0]" />
      </div>

      <EducPlansTable
        timetableId={props.timetable.id}
        nFirm={nFirm}
        academicYearStart={academicYearStart}
        semestr={semestr}
        kurs={kurs}
        setKurs={setKurs}
        selectedEducPlanId={form.educPlanId}
      />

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
    </section>
  )
}
