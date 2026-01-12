'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { TimetableDetails } from '../actions'
import { deleteTimetable, updateTimetable } from '../actions'
import { EducPlansTable } from '../components/educplans'
import {
  getCurrentAcademicYearStart,
  parseAcademicYearStart,
  TimetableDetailsForm,
  type TimetableFormState,
  toAcademicYearString
} from '../components/details'

export default function TimetableEditorClient(props: {
  timetable: TimetableDetails
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<string>('')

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

  const academicYearStart = useMemo(() => form.yearStart, [form.yearStart])
  const semestr = useMemo(() => form.semestr, [form.semestr])
  const nFirm = props.timetable.nFirm ?? null

  const isDirty = useMemo(() => {
    return JSON.stringify(form) !== JSON.stringify(initialState)
  }, [form, initialState])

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
    if (!window.confirm('Удалить расписание? Это действие нельзя отменить.')) return
    setMessage('')
    startTransition(async () => {
      const res = await deleteTimetable(props.timetable.id)
      if (!res.success) {
        setMessage(res.message || 'Ошибка удаления')
        return
      }
      router.push('/schedule/timetable')
    })
  }

  return (
    <div className="bg-white rounded-lg shadow-md p-6">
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
      />

      <div className="my-6">
        <div className="h-px w-full bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
      </div>

      <EducPlansTable
        timetableId={props.timetable.id}
        nFirm={nFirm}
        academicYearStart={academicYearStart}
        semestr={semestr}
        selectedEducPlanId={form.educPlanId}
      />
    </div>
  )
}
