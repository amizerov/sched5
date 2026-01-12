"use client"

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import LessonsTable, { LessonRecord } from '../new/LessonsTable'
import LessonPicker from '@/components/modals/LessonPicker'
import { loadSeriesForEdit, saveSeriesEdits, type SeriesEditorData } from './actions'
import { useSeriesContext } from '../../SeriesContext'
import { loadFacultyFromSession } from '@/lib/facultySession'

function courseLabelFromNumber(kursNumber: number | null): string {
  const k = kursNumber == null ? NaN : Number(kursNumber)
  if (!Number.isFinite(k) || k <= 0) return ''
  const map: Record<number, string> = { 1: '1-ый', 2: '2-ой', 3: '3-ий', 4: '4-ый', 5: '5-ый', 6: '6-ой' }
  return map[k] ?? `${k}-ый`
}

function semestrLabel(semestr: 1 | 2 | null): string {
  if (semestr === 1) return 'Осенний'
  if (semestr === 2) return 'Весенний'
  return ''
}

export default function SeriesEditorPage() {
  const params = useParams() as { id?: string }
  const seriesId = params?.id || ''
  const router = useRouter()
  const { state: seriesCtx, setState: setSeriesCtx } = useSeriesContext()
  const [isPending, startTransition] = useTransition()
  const [isLoading, setIsLoading] = useState(true)
  const [series, setSeries] = useState<SeriesEditorData['series'] | null>(null)
  const [lessons, setLessons] = useState<LessonRecord[]>([])
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [editingLesson, setEditingLesson] = useState<LessonRecord | null>(null)

  const lessonPickerFacultyId = seriesCtx.faculty?.id ?? loadFacultyFromSession()?.id ?? 0

  const lessonPickerCourse = useMemo(() => {
    const fromCtx = seriesCtx.kurs != null ? courseLabelFromNumber(seriesCtx.kurs) : ''
    return fromCtx || series?.course || ''
  }, [seriesCtx.kurs, series?.course])

  const lessonPickerStudyYear = useMemo(() => {
    return series?.year || (seriesCtx.academicYearStart ? `${seriesCtx.academicYearStart}-${seriesCtx.academicYearStart + 1}` : '')
  }, [series?.year, seriesCtx.academicYearStart])

  const lessonPickerSemester = useMemo(() => {
    return series?.semester || semestrLabel(seriesCtx.semestr as any) || ''
  }, [series?.semester, seriesCtx.semestr])

  const lessonPickerTypeBusinessId = seriesCtx.typeBusinessId ?? 1

  useEffect(() => {
    if (!seriesId) return
    setIsLoading(true)
    loadSeriesForEdit(seriesId)
      .then((data) => {
        setSeries(data.series)
        setLessons(data.lessons || [])

        // Проставляем значения в глобальный контекст серии,
        // чтобы остальные экраны / модалки использовали единый источник истины.
        setSeriesCtx((prev) => {
          const faculty = prev.faculty ?? loadFacultyFromSession() ?? null
          return {
            faculty,
            timetableId: data.series.timetableId ?? prev.timetableId ?? null,
            educPlanId: data.series.educPlanId ?? prev.educPlanId ?? null,
            // educPlanName оставляем как есть (может быть null)
            typeBusinessId: data.series.typeBusinessId ?? prev.typeBusinessId ?? null,
            kurs: data.series.kursNumber ?? prev.kurs ?? null,
            academicYearStart: data.series.academicYearStart ?? prev.academicYearStart ?? null,
            semestr: (data.series.semestr ?? prev.semestr ?? null) as any,
            subjectId: data.series.subjectId ?? prev.subjectId ?? null,
            subjectName: data.series.subject ?? prev.subjectName ?? null,
            lessonTypeId: data.series.classTypeId ?? prev.lessonTypeId ?? null,
            lessonTypeName: data.series.lessonType ?? prev.lessonTypeName ?? null
          }
        })
      })
      .catch((err) => console.error('Failed to load series', err))
      .finally(() => setIsLoading(false))
  }, [seriesId, setSeriesCtx])

  const handleEdit = (lesson: LessonRecord) => {
    setEditingLesson(lesson)
    setIsPickerOpen(true)
  }

  const handleDelete = (id: string) => {
    setLessons(prev => prev.filter(l => l.id !== id))
  }

  const handleAdd = () => {
    setEditingLesson(null)
    setIsPickerOpen(true)
  }

  const handleBackToList = () => {
    router.push('/schedule/series')
  }

  const handleSave = async () => {
    startTransition(async () => {
      try {
        if (!series) {
          alert('Нет данных серии для сохранения')
          return
        }
        const result = await saveSeriesEdits(seriesId, { series, lessons })
        if (result.success) alert(result.message)
        else alert('Ошибка при сохранении: ' + result.message)
      } catch (e) {
        alert('Ошибка при сохранении')
      }
    })
  }

  const handlePickerSubmit = (lessonData: any) => {
    if (editingLesson) {
      setLessons(prev => prev.map(l => l.id === editingLesson.id ? { ...l, ...lessonData, id: editingLesson.id } : l))
    } else {
      const newRec: LessonRecord = { id: Date.now().toString(), ...lessonData }
      setLessons(prev => [...prev, newRec])
    }
    setIsPickerOpen(false)
    setEditingLesson(null)
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">Загрузка...</div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-5xl mx-auto">
        <div className="mb-4">
          <Link href="/schedule/series" className="text-gray-600 hover:text-gray-900">← Вернуться к списку серий</Link>
        </div>

        <div className="bg-white rounded-lg shadow p-4 mb-4">
          <h1 className="text-2xl font-bold">Редактирование серии</h1>
          <div className="mt-2 text-sm text-gray-600">ID: {series?.id}</div>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2">
            <div>
              <label className="block text-xs text-gray-500">Предмет</label>
              <input className="w-full px-2 py-1 border rounded" value={series?.subject || ''} onChange={(e) => setSeries(s => s ? { ...s, subject: e.target.value } : s)} />
            </div>
            <div>
              <label className="block text-xs text-gray-500">Курс</label>
              <input className="w-full px-2 py-1 border rounded" value={series?.course || ''} onChange={(e) => setSeries(s => s ? { ...s, course: e.target.value } : s)} />
            </div>
            <div>
              <label className="block text-xs text-gray-500">Год</label>
              <input className="w-full px-2 py-1 border rounded" value={series?.year || ''} onChange={(e) => setSeries(s => s ? { ...s, year: e.target.value } : s)} />
            </div>
          </div>
        </div>

        <LessonsTable
          lessons={lessons}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onAdd={handleAdd}
          onBackToTemplate={handleBackToList}
          onSaveSeries={handleSave}
        />
      </div>

      <LessonPicker
        isOpen={isPickerOpen}
        onClose={() => { setIsPickerOpen(false); setEditingLesson(null) }}
        onSubmit={(data: any) => handlePickerSubmit(data)}
        onDelete={(lessonId: string) => { handleDelete(lessonId); setIsPickerOpen(false) }}
        editingLesson={editingLesson as any}
        facultyId={lessonPickerFacultyId}
        course={lessonPickerCourse}
        studyYear={lessonPickerStudyYear}
        semester={lessonPickerSemester}
        typeBusinessId={lessonPickerTypeBusinessId}
      />
    </div>
  )
}
