'use client'

import { useEffect, useMemo, useState } from 'react'
import { FileText, Printer } from 'lucide-react'

import type { Faculty } from '@/app/groups/actions'
import { listTimetablesByFaculty, type TimetableRow } from '@/app/schedule/timetable/actions'
import AppShell from '@/components/AppShell'
import FacultyPicker from '@/components/modals/FacultyPicker'
import { loadFacultyFromSession, saveFacultyToSession, type SelectedFaculty } from '@/lib/facultySession'
import type { PrintableScheduleEvent } from '@/lib/printable-schedule-report'
import { loadPrintableCourseSchedule } from './actions'

const DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']
const EDUCATION_LEVELS = [
  { id: 1, name: 'Специалитет' },
  { id: 2, name: 'Бакалавриат' },
  { id: 3, name: 'Магистратура' }
]

function formatDate(value: string): string {
  const [year, month, day] = value.split('-')
  return year && month && day ? `${day}.${month}.${year}` : value
}

export default function ReportsPage() {
  const [faculty, setFaculty] = useState<SelectedFaculty | null>(null)
  const [facultyPickerOpen, setFacultyPickerOpen] = useState(false)
  const [timetables, setTimetables] = useState<TimetableRow[]>([])
  const [timetableId, setTimetableId] = useState('')
  const [educationLevelId, setEducationLevelId] = useState('1')
  const [courseNo, setCourseNo] = useState('1')
  const [events, setEvents] = useState<PrintableScheduleEvent[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => setFaculty(loadFacultyFromSession()), [])
  useEffect(() => {
    document.body.classList.add('reports-page-active')
    return () => document.body.classList.remove('reports-page-active')
  }, [])

  useEffect(() => {
    let cancelled = false
    setTimetables([])
    setTimetableId('')
    setEvents(null)
    if (!faculty) return
    setLoading(true)
    listTimetablesByFaculty(faculty.id).then((result) => {
      if (cancelled) return
      if (!result.success) {
        setMessage(result.message)
        return
      }
      setTimetables(result.rows)
      const preferred = result.rows.find((row) => row.isWorking)
        ?? result.rows.find((row) => row.status === 'active')
        ?? result.rows[0]
      setTimetableId(preferred ? String(preferred.id) : '')
      setMessage(result.rows.length ? '' : 'Для факультета пока нет расписаний.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [faculty])

  const selectedTimetable = timetables.find((row) => row.id === Number(timetableId)) ?? null
  const selectedLevel = EDUCATION_LEVELS.find((level) => level.id === Number(educationLevelId)) ?? EDUCATION_LEVELS[0]
  const timeRows = useMemo(() => Array.from(new Set((events ?? []).map((event) => `${event.startTime}|${event.endTime}`)))
    .map((value) => {
      const [startTime, endTime] = value.split('|')
      return { key: value, startTime, endTime }
    })
    .sort((left, right) => left.startTime.localeCompare(right.startTime) || left.endTime.localeCompare(right.endTime)), [events])

  async function buildReport() {
    if (!faculty || !timetableId) return setMessage('Выберите факультет и расписание.')
    setLoading(true)
    setMessage('')
    const result = await loadPrintableCourseSchedule({
      facultyNFirm: faculty.id,
      timetableId: Number(timetableId),
      educationLevelId: Number(educationLevelId),
      courseNo: Number(courseNo)
    })
    setLoading(false)
    if (!result.success) {
      setEvents(null)
      return setMessage(result.message)
    }
    setEvents(result.events)
    if (!result.events.length) setMessage('Для выбранного уровня и курса занятия не найдены.')
  }

  function selectFaculty(value: Faculty) {
    saveFacultyToSession(value)
    setFaculty({ id: value.Nfirm, name: value.Firm_Name })
    setFacultyPickerOpen(false)
  }

  return (
    <AppShell width="full" showFooter={false} mainClassName="px-4 pb-6 pt-5">
      <section className="report-page">
        <div className="report-controls rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <span className="rounded-lg bg-blue-50 p-2 text-blue-700"><FileText size={22} /></span>
            <div><h1 className="text-2xl font-bold text-slate-950">Печатная форма расписания</h1><p className="text-sm text-slate-500">Выберите учебный контекст и сформируйте недельное расписание.</p></div>
          </div>
          <div className="grid gap-3 md:grid-cols-[minmax(220px,1.3fr)_minmax(220px,1.5fr)_minmax(160px,0.8fr)_120px_auto] md:items-end">
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Факультет<button type="button" className="h-10 rounded-md border border-slate-300 bg-white px-3 text-left font-normal hover:bg-slate-50" onClick={() => setFacultyPickerOpen(true)}>{faculty?.name ?? 'Выберите факультет'}</button></label>
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Расписание<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value={timetableId} onChange={(event) => { setTimetableId(event.target.value); setEvents(null) }} disabled={!faculty || loading}><option value="">Выберите расписание</option>{timetables.map((row) => <option key={row.id} value={row.id}>{row.name} · {row.academicYear}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Уровень образования<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value={educationLevelId} onChange={(event) => { setEducationLevelId(event.target.value); setEvents(null) }}>{EDUCATION_LEVELS.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Курс<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value={courseNo} onChange={(event) => { setCourseNo(event.target.value); setEvents(null) }}>{[1, 2, 3, 4, 5, 6].map((course) => <option key={course} value={course}>{course}-й курс</option>)}</select></label>
            <button type="button" className="h-10 rounded-md bg-[#347fb5] px-5 font-semibold text-white hover:bg-[#286b9c] disabled:opacity-60" onClick={buildReport} disabled={loading || !faculty || !timetableId}>{loading ? 'Формирование…' : 'Сформировать'}</button>
          </div>
          {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
        </div>

        {events ? (
          <article className="report-print-root mt-4 bg-white p-4 text-slate-950 shadow-sm">
            <header className="report-print-header mb-4 border-b-2 border-slate-900 pb-3 text-center">
              <h2 className="text-xl font-bold">Расписание занятий</h2><p className="mt-1 font-semibold">{faculty?.name}</p>
              <p>{selectedLevel.name}, {courseNo}-й курс · {selectedTimetable?.academicYear} · {selectedTimetable?.semestr === 2 ? 'Весенний семестр' : 'Осенний семестр'}</p><p className="text-sm text-slate-600">{selectedTimetable?.name}</p>
            </header>
            <div className="report-print-actions mb-3 flex justify-end"><button type="button" className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 font-semibold hover:bg-slate-50" onClick={() => window.print()}><Printer size={17} /> Печать</button></div>
            {events.length ? (
              <table className="report-schedule-table w-full table-fixed border-collapse text-[11px]">
                <thead><tr><th className="w-[82px]">Время</th>{DAYS.map((day) => <th key={day}>{day}</th>)}</tr></thead>
                <tbody>{timeRows.map((time) => <tr key={time.key}><th className="align-top"><span className="whitespace-nowrap">{time.startTime}–{time.endTime}</span></th>{DAYS.map((_, dayIndex) => <td key={dayIndex} className="align-top">{events.filter((event) => event.dayOfWeek === dayIndex && event.startTime === time.startTime && event.endTime === time.endTime).map((event) => <div key={`${event.seriesId}-${event.firstDate}-${event.roomName}`} className="report-lesson-card"><div className="font-bold">{event.seriesName}</div>{event.classTypeName ? <div>{event.classTypeName}</div> : null}{event.audienceNames ? <div><b>Состав:</b> {event.audienceNames}</div> : null}{event.teacherNames ? <div><b>Преподаватель:</b> {event.teacherNames}</div> : null}{event.roomName ? <div><b>Аудитория:</b> {event.roomName}</div> : null}<div className="report-period">{formatDate(event.firstDate)}{event.lastDate !== event.firstDate ? `–${formatDate(event.lastDate)}` : ''} · {event.occurrenceCount} зан.</div></div>)}</td>)}</tr>)}</tbody>
              </table>
            ) : <div className="py-12 text-center text-slate-500">Занятия не найдены.</div>}
          </article>
        ) : null}
      </section>
      <FacultyPicker isOpen={facultyPickerOpen} onClose={() => setFacultyPickerOpen(false)} onSelect={selectFaculty} selectedFacName={faculty?.name ?? ''} />
    </AppShell>
  )
}
