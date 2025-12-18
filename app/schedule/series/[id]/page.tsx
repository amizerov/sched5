"use client"

import { useEffect, useState, useTransition } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import LessonsTable, { LessonRecord } from '../new/LessonsTable'
import LessonPicker from '@/components/modals/LessonPicker'
import { loadSeriesForEdit, saveSeriesEdits, type SeriesEditorData } from './actions'

export default function SeriesEditorPage() {
  const params = useParams() as { id?: string }
  const seriesId = params?.id || ''
  const [isPending, startTransition] = useTransition()
  const [isLoading, setIsLoading] = useState(true)
  const [series, setSeries] = useState<SeriesEditorData['series'] | null>(null)
  const [lessons, setLessons] = useState<LessonRecord[]>([])
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [editingLesson, setEditingLesson] = useState<LessonRecord | null>(null)

  useEffect(() => {
    if (!seriesId) return
    setIsLoading(true)
    loadSeriesForEdit(seriesId)
      .then((data) => {
        setSeries(data.series)
        setLessons(data.lessons || [])
      })
      .catch((err) => console.error('Failed to load series', err))
      .finally(() => setIsLoading(false))
  }, [seriesId])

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
    window.location.href = '/schedule/series'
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
        facultyId={0}
        course={''}
        studyYear={series?.year || ''}
        semester={''}
        typeBusinessId={1}
      />
    </div>
  )
}
