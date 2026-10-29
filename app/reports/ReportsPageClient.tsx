'use client'

import { useEffect, useMemo, useState } from 'react'
import { CheckSquare, Printer, Square } from 'lucide-react'

import { listTimetablesByFaculty, type TimetableRow } from '@/app/schedule/timetable/actions'
import AppShell from '@/components/AppShell'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { buildPrintableMatrixCells, type PrintableReportGroup, type PrintableScheduleEvent } from '@/lib/printable-schedule-report'
import { resolveReportWorkingTimetable } from '@/lib/report-working-context'
import { loadPrintableCourseSchedule, loadPrintableReportForms, loadPrintableReportGroups, loadPrintableReportPlans, type PrintableReportForm, type PrintableReportPlan } from './actions'

const DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']
const EDUCATION_LEVELS = [
  { id: 1, name: 'Специалитет' },
  { id: 2, name: 'Бакалавриат' },
  { id: 3, name: 'Магистратура' }
]

type ReportContext = {
  faculty: SelectedFaculty | null
  timetableId: number | null
  timetableName: string | null
  educationLevelId: number | null
  educationFormId: number | null
  courseNo: number | null
  educPlanId: number | null
}

function readReportContext(): ReportContext {
  const fallbackFaculty = loadFacultyFromSession()
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem('sched5.seriesContext.v1') ?? '{}') as Record<string, unknown>
    const storedFaculty = parsed.faculty && typeof parsed.faculty === 'object' ? parsed.faculty as Record<string, unknown> : null
    const facultyId = Number(storedFaculty?.id)
    const timetableId = Number(parsed.timetableId)
    const educationLevelId = Number(parsed.educationLevelId)
    const educationFormId = Number(parsed.formEducId ?? parsed.educationFormId)
    const courseNo = Number(parsed.kurs)
    const educPlanId = Number(parsed.educPlanId)
    const faculty = fallbackFaculty ?? (Number.isInteger(facultyId) && facultyId > 0
      ? { id: facultyId, name: String(storedFaculty?.name ?? '') }
      : null)
    const storedContextMatchesFaculty = faculty !== null && faculty.id === facultyId
    return {
      faculty,
      timetableId: storedContextMatchesFaculty && Number.isInteger(timetableId) && timetableId > 0 ? timetableId : null,
      timetableName: storedContextMatchesFaculty ? String(parsed.timetableName ?? '').trim() || null : null,
      educationLevelId: storedContextMatchesFaculty && Number.isInteger(educationLevelId) && educationLevelId > 0 ? educationLevelId : null,
      educationFormId: storedContextMatchesFaculty && Number.isInteger(educationFormId) && educationFormId > 0 ? educationFormId : null,
      courseNo: storedContextMatchesFaculty && Number.isInteger(courseNo) && courseNo > 0 ? courseNo : null,
      educPlanId: storedContextMatchesFaculty && Number.isInteger(educPlanId) && educPlanId > 0 ? educPlanId : null
    }
  } catch {
    return { faculty: fallbackFaculty, timetableId: null, timetableName: null, educationLevelId: null, educationFormId: null, courseNo: null, educPlanId: null }
  }
}

function formatDate(value: string): string {
  const [year, month, day] = value.split('-')
  return year && month && day ? `${day}.${month}.${year}` : value
}

function lessonKey(event: PrintableScheduleEvent): string {
  return `${event.seriesId}-${event.firstDate}-${event.startTime}-${event.roomName}-${event.audienceNames}`
}

export default function ReportsPage() {
  const [context, setContext] = useState<ReportContext | null>(null)
  const [timetable, setTimetable] = useState<TimetableRow | null>(null)
  const [timetableContextState, setTimetableContextState] = useState<'idle' | 'loading' | 'ready' | 'no-faculty' | 'no-timetables' | 'no-working' | 'error'>('idle')
  const [educationLevelId, setEducationLevelId] = useState('1')
  const [forms, setForms] = useState<PrintableReportForm[]>([])
  const [educationFormId, setEducationFormId] = useState('')
  const [courseNo, setCourseNo] = useState('1')
  const [plans, setPlans] = useState<PrintableReportPlan[]>([])
  const [educPlanId, setEducPlanId] = useState('')
  const [groups, setGroups] = useState<PrintableReportGroup[]>([])
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([])
  const [events, setEvents] = useState<PrintableScheduleEvent[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const next = readReportContext()
    setContext(next)
    if (next.educationLevelId) setEducationLevelId(String(next.educationLevelId))
    if (next.educationFormId) setEducationFormId(String(next.educationFormId))
    if (next.courseNo) setCourseNo(String(next.courseNo))
    if (next.educPlanId) setEducPlanId(String(next.educPlanId))
  }, [])

  useEffect(() => {
    document.body.classList.add('reports-page-active')
    return () => document.body.classList.remove('reports-page-active')
  }, [])

  useEffect(() => {
    let cancelled = false
    setTimetable(null)
    setMessage('')
    if (!context?.faculty) {
      setTimetableContextState('no-faculty')
      return
    }
    setTimetableContextState('loading')
    listTimetablesByFaculty(context.faculty.id).then((result) => {
      if (cancelled) return
      if (!result.success) {
        setTimetableContextState('error')
        setMessage(result.message)
        return
      }
      const resolution = resolveReportWorkingTimetable(result.rows)
      setTimetableContextState(resolution.state)
      setTimetable(resolution.timetable)
      if (resolution.timetable) {
        setContext((current) => current ? {
          ...current,
          timetableId: resolution.timetable.id,
          timetableName: resolution.timetable.name
        } : current)
      }
    }).catch((error) => {
      if (cancelled) return
      console.error('Failed to load report working timetable context', error)
      setTimetableContextState('error')
      setMessage('Не удалось определить рабочее расписание факультета.')
    })
    return () => { cancelled = true }
  }, [context?.faculty?.id])

  useEffect(() => {
    let cancelled = false
    setForms([])
    setEducationFormId('')
    setPlans([])
    setEducPlanId('')
    setGroups([])
    setSelectedGroupIds([])
    setEvents(null)
    if (!context?.faculty || !timetable) return
    const academicYearStart = Number.parseInt(timetable.academicYear, 10)
    if (!Number.isInteger(academicYearStart)) return
    setLoading(true)
    setMessage('')
    loadPrintableReportForms({
      facultyNFirm: context.faculty.id,
      academicYearStart,
      semester: timetable.semestr,
      educationLevelId: Number(educationLevelId),
      courseNo: Number(courseNo)
    }).then((result) => {
      if (cancelled) return
      if (!result.success) return setMessage(result.message)
      setForms(result.forms)
      const preferredForm = result.forms.find((form) => form.id === context.educationFormId) ?? result.forms[0]
      setEducationFormId(preferredForm ? String(preferredForm.id) : '')
      if (!preferredForm) setMessage('Для выбранного уровня образования и курса формы обучения с активными группами не найдены.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [context, timetable, educationLevelId, courseNo])

  useEffect(() => {
    let cancelled = false
    setPlans([])
    setEducPlanId('')
    setGroups([])
    setSelectedGroupIds([])
    setEvents(null)
    if (!context?.faculty || !timetable || !Number(educationFormId)) return
    const academicYearStart = Number.parseInt(timetable.academicYear, 10)
    if (!Number.isInteger(academicYearStart)) return
    setLoading(true)
    setMessage('')
    loadPrintableReportPlans({
      facultyNFirm: context.faculty.id,
      academicYearStart,
      semester: timetable.semestr,
      educationLevelId: Number(educationLevelId),
      educationFormId: Number(educationFormId),
      courseNo: Number(courseNo)
    }).then((result) => {
      if (cancelled) return
      if (!result.success) return setMessage(result.message)
      setPlans(result.plans)
      const preferredPlan = result.plans.find((plan) => plan.id === context.educPlanId)
      setEducPlanId(preferredPlan ? String(preferredPlan.id) : '')
      if (!result.plans.length) setMessage('Для выбранного уровня, формы обучения и курса учебные планы с активными группами не найдены.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [context, timetable, educationLevelId, educationFormId, courseNo])

  useEffect(() => {
    let cancelled = false
    setGroups([])
    setSelectedGroupIds([])
    setEvents(null)
    if (!context?.faculty || !timetable || !Number(educationFormId) || !plans.length) return
    const academicYearStart = Number.parseInt(timetable.academicYear, 10)
    if (!Number.isInteger(academicYearStart)) return
    setLoading(true)
    setMessage('')
    const selectedPlanIds = Number(educPlanId)
      ? [Number(educPlanId)]
      : plans.map((plan) => plan.id)
    Promise.all(selectedPlanIds.map((planId) => loadPrintableReportGroups({
        facultyNFirm: context.faculty!.id,
        academicYearStart,
        courseNo: Number(courseNo),
        educPlanId: planId
      }))).then((results) => {
      if (cancelled) return
      const failed = results.find((result) => !result.success)
      if (failed && !failed.success) return setMessage(failed.message)
      const mergedGroups = Array.from(new Map(results.flatMap((result) => result.success ? result.groups : [])
        .map((group) => [group.id, group] as const)).values())
        .sort((left, right) => left.name.localeCompare(right.name, 'ru', { numeric: true }))
      setGroups(mergedGroups)
      setSelectedGroupIds(mergedGroups.map((group) => group.id))
      if (!mergedGroups.length) setMessage('Для выбранных учебных планов активные группы не найдены.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [context, timetable, educationFormId, courseNo, educPlanId, plans])

  const selectedGroups = useMemo(() => groups.filter((group) => selectedGroupIds.includes(group.id)), [groups, selectedGroupIds])
  const visibleEvents = useMemo(() => (events ?? []).filter((event) => event.groupIds.some((id) => selectedGroupIds.includes(id))), [events, selectedGroupIds])
  const selectedLevel = EDUCATION_LEVELS.find((level) => level.id === Number(educationLevelId)) ?? EDUCATION_LEVELS[0]
  const selectedForm = forms.find((form) => form.id === Number(educationFormId)) ?? null
  const selectedPlan = plans.find((plan) => plan.id === Number(educPlanId)) ?? null
  const selectedPlanLabel = selectedPlan?.name ?? 'Все учебные планы'
  const timetableContextName = timetable?.name ?? context?.timetableName ?? '—'
  const timetableContextPeriod = timetable
    ? `${timetable.academicYear}, ${timetable.semestr === 2 ? 'весенний' : 'осенний'} семестр`
    : null

  async function buildReport() {
    if (!context?.faculty || !timetable) return setMessage('Для формирования отчёта требуется рабочее расписание факультета.')
    if (!selectedForm) return setMessage('Выберите форму обучения.')
    if (!selectedGroupIds.length) return setMessage('Выберите хотя бы одну группу.')
    setLoading(true)
    setMessage('')
    const result = await loadPrintableCourseSchedule({
      facultyNFirm: context.faculty.id,
      timetableId: timetable.id,
      educationLevelId: Number(educationLevelId),
      educationFormId: Number(educationFormId),
      courseNo: Number(courseNo),
      educPlanId: Number(educPlanId) || null
    })
    setLoading(false)
    if (!result.success) {
      setEvents(null)
      return setMessage(result.message)
    }
    const filtered = result.events.filter((event) => event.groupIds.some((id) => selectedGroupIds.includes(id)))
    setEvents(filtered)
    if (!filtered.length) setMessage('Для выбранных групп занятия не найдены.')
  }

  function toggleGroup(groupId: number) {
    setSelectedGroupIds((current) => current.includes(groupId) ? current.filter((id) => id !== groupId) : [...current, groupId])
    setEvents(null)
  }

  const contextNotice = timetableContextState === 'loading' || timetableContextState === 'idle'
    ? 'Определяем рабочее расписание факультета…'
    : timetableContextState === 'no-faculty'
      ? 'Сначала выберите факультет.'
      : timetableContextState === 'no-timetables'
        ? 'У факультета пока нет расписаний. Сначала создайте рабочее расписание в разделе «Расписание».'
        : timetableContextState === 'no-working'
          ? 'У факультета не назначено рабочее расписание. Сначала выберите его в разделе «Расписание».'
          : null

  return (
    <AppShell width="full" showFooter={false} mainClassName="px-4 pb-6 pt-5">
      <section className="report-page">
        <div className="report-controls rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          {contextNotice ? <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{contextNotice}</div> : timetableContextState === 'ready' ? (
            <>
              <div className="mb-4 rounded-md border border-blue-100 bg-blue-50/60 p-3">
                <dl className="grid gap-x-5 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-5">
                  <div className="min-w-0"><dt className="text-xs text-slate-500">Факультет</dt><dd className="truncate font-semibold text-slate-800" title={context?.faculty?.name ?? undefined}>{context?.faculty?.name || '—'}</dd></div>
                  <div className="min-w-0"><dt className="text-xs text-slate-500">Рабочее расписание</dt><dd className="truncate font-semibold text-slate-800" title={timetableContextPeriod ? `${timetableContextName} · ${timetableContextPeriod}` : timetableContextName}>{timetableContextName}</dd>{timetableContextPeriod ? <dd className="truncate text-xs text-slate-500">{timetableContextPeriod}</dd> : null}</div>
                  <div><dt className="text-xs text-slate-500">Курс</dt><dd className="font-semibold text-slate-800">{courseNo}-й курс</dd></div>
                  <div><dt className="text-xs text-slate-500">Уровень образования</dt><dd className="font-semibold text-slate-800">{selectedLevel.name}</dd></div>
                  <div><dt className="text-xs text-slate-500">Форма обучения</dt><dd className="font-semibold text-slate-800">{selectedForm?.name ?? '—'}</dd></div>
                </dl>
              </div>
              <div className="grid gap-3 md:grid-cols-2 md:items-end xl:grid-cols-[minmax(170px,220px)_minmax(170px,220px)_120px_minmax(280px,1fr)_auto]">
                <label className="grid gap-1 text-sm font-semibold text-slate-700">Уровень образования<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value={educationLevelId} onChange={(event) => setEducationLevelId(event.target.value)}>{EDUCATION_LEVELS.map((level) => <option key={level.id} value={level.id}>{level.name}</option>)}</select></label>
                <label className="grid gap-1 text-sm font-semibold text-slate-700">Форма обучения<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value={educationFormId} onChange={(event) => setEducationFormId(event.target.value)} disabled={!forms.length}><option value="">Выберите форму</option>{forms.map((form) => <option key={form.id} value={form.id}>{form.name}</option>)}</select></label>
                <label className="grid gap-1 text-sm font-semibold text-slate-700">Курс<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value={courseNo} onChange={(event) => setCourseNo(event.target.value)}>{[1, 2, 3, 4, 5, 6].map((course) => <option key={course} value={course}>{course}-й курс</option>)}</select></label>
                <label className="grid gap-1 text-sm font-semibold text-slate-700">Учебный план<select className="h-10 min-w-0 rounded-md border border-slate-300 bg-white px-3 font-normal" value={educPlanId} onChange={(event) => setEducPlanId(event.target.value)}><option value="">Все учебные планы</option>{plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</select></label>
                <button type="button" className="h-10 justify-self-start rounded-md bg-[#347fb5] px-6 font-semibold text-white hover:bg-[#286b9c] disabled:opacity-60" onClick={buildReport} disabled={loading || !selectedForm || !selectedGroupIds.length}>{loading ? 'Формирование…' : 'Сформировать'}</button>
              </div>
              <div className="mt-4 rounded-md border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2"><b className="text-sm text-slate-800">Группы ({selectedGroupIds.length} из {groups.length})</b><div className="flex gap-3 text-xs"><button type="button" className="text-blue-700 hover:underline" onClick={() => { setSelectedGroupIds(groups.map((group) => group.id)); setEvents(null) }}>Выбрать все</button><button type="button" className="text-slate-600 hover:underline" onClick={() => { setSelectedGroupIds([]); setEvents(null) }}>Снять выбор</button></div></div>
                <div className="grid max-h-44 grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-1 overflow-auto p-2">
                  {groups.map((group) => { const selected = selectedGroupIds.includes(group.id); return <button key={group.id} type="button" className={`flex items-center gap-2 rounded px-2 py-1.5 text-left text-sm ${selected ? 'bg-blue-50 text-blue-900' : 'text-slate-600 hover:bg-slate-50'}`} onClick={() => toggleGroup(group.id)}>{selected ? <CheckSquare size={16} /> : <Square size={16} />}<span className="truncate"><b>{group.name}</b>{group.studentCount != null ? ` (${group.studentCount})` : ''}</span></button> })}
                </div>
              </div>
            </>
          ) : null}
          {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
        </div>

        {events ? <article className="report-print-root mt-4 overflow-x-auto bg-white p-4 text-slate-950 shadow-sm">
          <header className="report-print-header mb-4 border-b-2 border-slate-900 pb-3 text-center"><div className="text-[11px] font-semibold uppercase tracking-wide">Московский государственный университет имени М.В. Ломоносова</div><h2 className="mt-1 text-xl font-bold">Расписание {context?.faculty?.name}</h2><p>{selectedLevel.name}, {selectedForm?.name}, {courseNo}-й курс · {timetable?.academicYear} · {timetable?.semestr === 2 ? 'весенний семестр' : 'осенний семестр'}</p><p className="font-semibold">{selectedPlanLabel}</p><p className="text-sm text-slate-600">Группы: {selectedGroups.map((group) => group.name).join(', ')}</p></header>
          <div className="report-print-actions mb-3 flex justify-end"><button type="button" className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 font-semibold hover:bg-slate-50" onClick={() => window.print()}><Printer size={17} /> Печать</button></div>
          {visibleEvents.length && selectedGroups.length ? <table className="report-schedule-table report-group-matrix min-w-full border-collapse text-[10px]">
            <thead><tr><th className="w-[36px]">День</th><th className="w-[84px]">Время</th>{selectedGroups.map((group) => <th key={group.id} className="min-w-[105px]"><div>{group.name}</div>{group.studentCount != null ? <small>{group.studentCount} чел.</small> : null}</th>)}</tr></thead>
            <tbody>{DAYS.flatMap((dayName, dayIndex) => {
              const dayEvents = visibleEvents.filter((event) => event.dayOfWeek === dayIndex)
              if (!dayEvents.length) return []
              const times = Array.from(new Set(dayEvents.map((event) => `${event.startTime}|${event.endTime}`))).sort()
              return times.map((time, timeIndex) => {
                const [startTime, endTime] = time.split('|')
                const rowEvents = dayEvents.filter((event) => event.startTime === startTime && event.endTime === endTime)
                return <tr key={`${dayIndex}-${time}`}>{timeIndex === 0 ? <th rowSpan={times.length} className="report-day-axis"><span>{dayName}</span></th> : null}<th className="whitespace-nowrap align-top">{startTime}–{endTime}</th>{buildPrintableMatrixCells(selectedGroups, rowEvents).map((cell, cellIndex) => <td key={cellIndex} colSpan={cell.colSpan} className="align-top">{cell.events.map((event) => <div key={lessonKey(event)} className="report-lesson-card"><div className="font-bold">{event.seriesName}</div>{event.classTypeName ? <div>{event.classTypeName}</div> : null}<div>{event.teacherNames || 'Преподаватель не назначен'}</div>{event.roomName ? <div><b>ауд.</b> {event.roomName}</div> : null}{event.audienceNames ? <div className="report-audience-name">{event.audienceNames}</div> : null}<div className="report-period">{formatDate(event.firstDate)}{event.lastDate !== event.firstDate ? `–${formatDate(event.lastDate)}` : ''} · {event.occurrenceCount} зан.</div></div>)}</td>)}</tr>
              })
            })}</tbody>
          </table> : <div className="py-12 text-center text-slate-500">Занятия не найдены.</div>}
        </article> : null}
      </section>
    </AppShell>
  )
}
