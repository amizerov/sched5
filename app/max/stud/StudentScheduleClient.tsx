'use client'

import { useMemo, useState, useTransition } from 'react'
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, Clock3, LogOut, MapPin } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useMaxBridge } from '@/components/max/MaxBridgeProvider'
import { shiftIsoDate } from '@/lib/max/date'
import type { MaxScheduleDay, MaxScheduleLesson, MaxStudentSchedule } from '@/lib/max/types'
import { logoutMaxStudent } from './actions'

type ViewMode = 'day' | 'week'

function TeacherAvatar() {
  return (
    <svg className="max-teacher-avatar" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle className="max-teacher-avatar-bg" cx="12" cy="12" r="10.25" />
      <path className="max-teacher-avatar-cap" d="M4.75 8.15 12 4.7l7.25 3.45L12 11.6 4.75 8.15Z" />
      <path className="max-teacher-avatar-cap" d="M7.4 10.35v2.65c0 1.45 2.05 2.55 4.6 2.55s4.6-1.1 4.6-2.55v-2.65" />
      <path className="max-teacher-avatar-face" d="M9.35 17.8c.68-.95 1.57-1.42 2.65-1.42s1.97.47 2.65 1.42" />
      <path className="max-teacher-avatar-face" d="M9.9 12.45a2.1 2.1 0 0 0 4.2 0" />
      <path className="max-teacher-avatar-tassel" d="M18.25 8.65v3.85l1.05 1.15" />
    </svg>
  )
}

function LessonCard({ lesson }: { lesson: MaxScheduleLesson }) {
  return (
    <article className="max-lesson-card">
      <div className="max-lesson-time" aria-label={`Время ${lesson.startTime}–${lesson.endTime}`}>
        <strong>{lesson.startTime}</strong>
        <span>{lesson.endTime}</span>
      </div>
      <div className="max-lesson-body">
        <div className="max-lesson-kind">{lesson.classType}</div>
        <h3>{lesson.subject}</h3>
        <div className="max-lesson-details">
          <p><TeacherAvatar /><span>{lesson.teachers.length ? lesson.teachers.join(', ') : 'Преподаватель не назначен'}</span></p>
          <p><MapPin aria-hidden="true" size={17} /><span>{lesson.room ?? 'Аудитория не назначена'}</span></p>
        </div>
      </div>
    </article>
  )
}

function EmptyDay({ today }: { today: boolean }) {
  return (
    <div className="max-empty-state">
      <div className="max-empty-icon"><BookOpen aria-hidden="true" size={28} /></div>
      <strong>{today ? 'Сегодня занятий нет' : 'Занятий нет'}</strong>
      <span>{today ? 'Можно посвятить день самостоятельной работе.' : 'На этот день занятия не назначены.'}</span>
    </div>
  )
}

function DaySection({ day, compactEmpty = false }: { day: MaxScheduleDay; compactEmpty?: boolean }) {
  return (
    <section className={`max-day-section${day.isToday ? ' max-day-today' : ''}${day.isSelected ? ' max-day-selected' : ''}`}>
      <header className="max-day-heading">
        <div><h2>{day.weekday}</h2><span>{day.dateLabel}</span></div>
        {day.isToday ? <span className="max-today-badge">Сегодня</span> : null}
      </header>
      {day.lessons.length ? (
        <div className="max-lessons-list">{day.lessons.map((lesson) => <LessonCard key={lesson.id} lesson={lesson} />)}</div>
      ) : compactEmpty ? <p className="max-compact-empty">Занятий нет</p> : <EmptyDay today={day.isToday} />}
    </section>
  )
}

export default function StudentScheduleClient({
  schedule,
  studentName
}: {
  schedule: MaxStudentSchedule
  studentName: string
}) {
  const [mode, setMode] = useState<ViewMode>('day')
  const [pending, startTransition] = useTransition()
  const bridge = useMaxBridge()
  const router = useRouter()
  const selectedDay = useMemo(
    () => schedule.days.find((day) => day.isSelected) ?? schedule.days[0],
    [schedule.days]
  )
  const hasLessons = useMemo(
    () => schedule.days.some((day) => day.lessons.length > 0),
    [schedule.days]
  )

  const selectMode = (nextMode: ViewMode) => {
    if (nextMode === mode) return
    setMode(nextMode)
    bridge?.notifySelectionChanged()
  }

  const selectDate = (date: string, switchToDay = false) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return
    if (switchToDay) setMode('day')
    bridge?.notifySelectionChanged()
    startTransition(() => router.replace(`/max/stud?date=${encodeURIComponent(date)}`, { scroll: false }))
  }

  const move = (direction: -1 | 1) => {
    selectDate(shiftIsoDate(schedule.selectedDate, direction * (mode === 'week' ? 7 : 1)))
  }

  const logout = () => {
    startTransition(async () => {
      await logoutMaxStudent()
      router.replace('/max/stud')
      router.refresh()
    })
  }

  return (
    <main className={`max-student-page${pending ? ' max-page-pending' : ''}`} aria-busy={pending}>
      <header className="max-student-header">
        <div className="max-product-mark">
          <span className="max-product-logo">МГУ</span>
          <span className="max-student-name">{studentName}</span>
          <button className="max-logout-button" type="button" aria-label="Выйти" onClick={logout} disabled={pending}>
            <LogOut aria-hidden="true" size={17} />
          </button>
        </div>

        <div className="max-title-row">
          <div><p>Моё расписание</p><h1>{mode === 'day' ? selectedDay.dateLabel : schedule.weekLabel}</h1></div>
          <label className="max-calendar-mark max-date-picker" aria-label="Выбрать дату">
            <CalendarDays aria-hidden="true" size={24} />
            <input type="date" value={schedule.selectedDate} onChange={(event) => selectDate(event.target.value, true)} />
          </label>
        </div>

        <div className="max-date-navigation">
          <button type="button" aria-label={mode === 'week' ? 'Предыдущая неделя' : 'Предыдущий день'} onClick={() => move(-1)}><ChevronLeft aria-hidden="true" size={20} /></button>
          <button type="button" className="max-today-button" onClick={() => selectDate(schedule.actualToday, true)}>Сегодня</button>
          <button type="button" aria-label={mode === 'week' ? 'Следующая неделя' : 'Следующий день'} onClick={() => move(1)}><ChevronRight aria-hidden="true" size={20} /></button>
        </div>

        <div className="max-view-switch" role="tablist" aria-label="Период расписания">
          <button type="button" role="tab" aria-selected={mode === 'day'} className={mode === 'day' ? 'active' : ''} onClick={() => selectMode('day')}>День</button>
          <button type="button" role="tab" aria-selected={mode === 'week'} className={mode === 'week' ? 'active' : ''} onClick={() => selectMode('week')}>Неделя</button>
        </div>

        {mode === 'week' ? (
          <div className="max-week-strip" aria-label="Дни недели">
            {schedule.days.map((day) => (
              <button key={day.date} type="button" className={`${day.isSelected ? 'selected ' : ''}${day.isToday ? 'today' : ''}`} onClick={() => selectDate(day.date, true)}>
                <span>{day.weekday.slice(0, 2)}</span><strong>{Number(day.date.slice(-2))}</strong><i>{day.lessons.length || ''}</i>
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <div className="max-schedule-content">
        {!hasLessons ? (
          <div className="max-empty-state">
            <div className="max-empty-icon"><BookOpen aria-hidden="true" size={28} /></div>
            <strong>Для вас пока нет занятий в опубликованном расписании</strong>
            <span>Когда занятия появятся в ваших составах, они будут показаны здесь.</span>
          </div>
        ) : mode === 'day' ? (
          <DaySection day={selectedDay} />
        ) : (
          schedule.days.map((day) => <DaySection key={day.date} day={day} compactEmpty />)
        )}
      </div>

      <footer className="max-student-footer"><Clock3 aria-hidden="true" size={15} /><span>Показаны фактические занятия рабочего расписания</span></footer>
    </main>
  )
}
