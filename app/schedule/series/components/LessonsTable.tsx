'use client';

import { useMemo, useState } from 'react';
import Alert from '@/components/Alert';
import { durationToAcademicHours } from '@/lib/academic-hours';

export interface LessonRecord {
  id: string
  rowVersion?: string | null
  date: string
  startTime: string
  endTime: string
  academicHours?: number | null
  subject: string
  lessonType: string
  prepods: string[]
  auditoriya: string
  roomId?: number | null
  groups: string[]
  audienceIds?: number[]
  comment?: string | null
  lockMask?: number
  isManualOverride?: boolean
  manualOverrideMask?: number
  manualOverrideAt?: string | null
  seriesSlotId?: number | null
  occurrenceNo?: number | null
  plannedDayOfWeek?: number | null
  plannedSlotIndex?: number | null
  isCancelled?: boolean
}

interface LessonsTableProps {
  lessons: LessonRecord[]
  selectedGroups?: string[]
  selectedAudienceLabel?: string
  groupStudentCounts?: Array<number | null>
  plannedHours?: number | string | null
  subject?: string
  lessonType?: string
  onEdit: (lesson: LessonRecord) => void
  onDelete: (id: string) => void
  onAdd: () => void
  onBackToTemplate: () => void
}

export default function LessonsTable({
  lessons,
  selectedGroups = [],
  selectedAudienceLabel,
  groupStudentCounts = [],
  plannedHours = null,
  subject,
  lessonType,
  onEdit,
  onDelete,
  onAdd,
  onBackToTemplate
}: LessonsTableProps) {
  const groupCountMap = new Map(
    selectedGroups.map((groupName, index) => [groupName, groupStudentCounts[index] ?? null] as const)
  )
  const plannedHoursNumber = Number(plannedHours)
  const hasPlannedHours = Number.isFinite(plannedHoursNumber) && plannedHoursNumber > 0
  const actualHours = lessons.reduce((sum, lesson) => {
    if (lesson.isCancelled) return sum
    const start = new Date(`2000-01-01T${lesson.startTime}:00`)
    const end = new Date(`2000-01-01T${lesson.endTime}:00`)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return sum + 2
    }
    const savedAcademicHours = Number(lesson.academicHours)
    const hours = Number.isFinite(savedAcademicHours) && savedAcademicHours > 0
      ? savedAcademicHours
      : durationToAcademicHours((end.getTime() - start.getTime()) / 1000 / 60)
    return sum + (Number.isFinite(hours) && hours > 0 ? hours : 2)
  }, 0)
  const [pageIndex, setPageIndex] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const pageCount = Math.max(1, Math.ceil(lessons.length / pageSize))
  const normalizedPageIndex = Math.min(pageIndex, pageCount - 1)
  const pagedLessons = useMemo(() => {
    const start = normalizedPageIndex * pageSize
    return lessons.slice(start, start + pageSize)
  }, [lessons, normalizedPageIndex, pageSize])
  const canPreviousPage = normalizedPageIndex > 0
  const canNextPage = normalizedPageIndex < pageCount - 1

  const changePageSize = (value: number) => {
    setPageSize(value)
    setPageIndex(0)
  }

  const [deleteAlert, setDeleteAlert] = useState<{
    isOpen: boolean;
    lessonId: string | null;
    lessonTitle: string;
  }>({
    isOpen: false,
    lessonId: null,
    lessonTitle: ''
  });

  const handleDeleteClick = (lesson: LessonRecord) => {
    const lessonTitle = `${lesson.subject} (${new Date(lesson.date).toLocaleDateString('ru-RU')}, ${lesson.startTime})`;
    setDeleteAlert({
      isOpen: true,
      lessonId: lesson.id,
      lessonTitle
    });
  };

  const confirmDelete = () => {
    if (deleteAlert.lessonId) {
      onDelete(deleteAlert.lessonId);
    }
    setDeleteAlert({ isOpen: false, lessonId: null, lessonTitle: '' });
  };

  const cancelDelete = () => {
    setDeleteAlert({ isOpen: false, lessonId: null, lessonTitle: '' });
  };
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col rounded-lg bg-white p-3 shadow-md">
      <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="whitespace-nowrap text-sm font-medium text-[#020817]">
          {lessons.length} проведений, {Math.round(actualHours)} часов{hasPlannedHours ? `, по плану ${plannedHoursNumber}` : ''}
        </div>
        <div className="flex justify-end gap-2">
          <button
            onClick={onBackToTemplate}
            className="px-3 py-1.5 bg-gray-500 text-white font-medium rounded-md hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm cursor-pointer"
          >
            Назад к шаблону
          </button>
          <button
            onClick={onAdd}
            className="px-3 py-1.5 bg-gray-600 text-white font-medium rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm cursor-pointer"
          >
            Добавить проведение
          </button>
        </div>
      </div>

      {lessons.length > 0 ? (
        <>
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Дата
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Время
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Преподаватели
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Группы
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Аудитория
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {pagedLessons.map((lesson) => (
                <tr
                  key={lesson.id}
                  onClick={() => onEdit(lesson)}
                  className={`${lesson.isCancelled ? 'bg-slate-50 opacity-70' : 'hover:bg-gray-50'} cursor-pointer group transition-colors`}
                >
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{new Date(lesson.date).toLocaleDateString('ru-RU')}</span>
                      {lesson.isManualOverride ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          изменено вручную
                        </span>
                      ) : null}
                      {lesson.isCancelled ? (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          отменено
                        </span>
                      ) : null}
                      {!lesson.seriesSlotId && lesson.occurrenceNo == null ? (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                          сверх шаблона
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                    {lesson.startTime} - {lesson.endTime}
                  </td>
                  <td className="px-4 py-4 text-sm text-gray-500">
                    {lesson.prepods.length ? lesson.prepods.join(', ') : 'Преподаватель не назначен'}
                  </td>
                  <td className="px-4 py-4 text-sm text-gray-500">
                    {lesson.groups.length
                      ? lesson.groups
                        .map((groupName) => {
                          const studentCount = groupCountMap.get(groupName)
                          return typeof studentCount === 'number' && studentCount > 0
                            ? `${groupName} (${studentCount})`
                            : groupName
                        })
                        .join(', ')
                      : Boolean(lesson.isManualOverride) && ((lesson.manualOverrideMask ?? 0) & 4) === 4
                        ? 'Состав не задан'
                        : selectedAudienceLabel || selectedGroups.join(', ') || 'Состав не задан'}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500 relative">
                    <div className="flex items-center justify-between">
                      <span>{lesson.auditoriya}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteClick(lesson);
                        }}
                        className="w-5 h-5 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold ml-2 cursor-pointer"
                        title="Удаление записи"
                      >
                        ×
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>

          <div className="flex shrink-0 items-center justify-between border-t border-[#e2e8f0] bg-white px-4 py-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPageIndex(0)}
                disabled={!canPreviousPage}
                className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
              >
                {'<<'}
              </button>
              <button
                type="button"
                onClick={() => setPageIndex((page) => Math.max(0, page - 1))}
                disabled={!canPreviousPage}
                className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
              >
                Назад
              </button>
              <span className="text-sm text-[#020817]">
                Страница {normalizedPageIndex + 1} из {pageCount}
              </span>
              <button
                type="button"
                onClick={() => setPageIndex((page) => Math.min(pageCount - 1, page + 1))}
                disabled={!canNextPage}
                className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
              >
                Далее
              </button>
              <button
                type="button"
                onClick={() => setPageIndex(pageCount - 1)}
                disabled={!canNextPage}
                className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
              >
                {'>>'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-sm text-[#020817]">Показать:</span>
              <select
                value={pageSize}
                onChange={(event) => changePageSize(Number(event.target.value))}
                className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
              >
                {[10, 20, 30, 40, 50].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
              <span className="text-sm text-[#020817]">записей</span>
            </div>
          </div>
        </>
      ) : (
        <div className="text-center py-8">
          <p className="text-gray-500 mb-4">
            Список проведений пуст. Добавьте проведение вручную или вернитесь к шаблону.
          </p>
        </div>
      )}

      {/* Alert для подтверждения удаления */}
      <Alert
        isOpen={deleteAlert.isOpen}
        title="Удаление проведения"
        message={`Вы действительно хотите удалить проведение занятия "${deleteAlert.lessonTitle}"? Это действие нельзя отменить.`}
        type="danger"
        confirmText="Удалить"
        cancelText="Отмена"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
