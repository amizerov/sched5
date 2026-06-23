'use client';

import { useState } from 'react';
import Alert from '@/components/Alert';

export interface LessonRecord {
  id: string
  date: string
  startTime: string
  endTime: string
  subject: string
  lessonType: string
  prepods: string[]
  auditoriya: string
  roomId?: number | null
  groups: string[]
}

interface LessonsTableProps {
  lessons: LessonRecord[]
  selectedGroups?: string[]
  groupStudentCounts?: Array<number | null>
  plannedHours?: number | string | null
  onEdit: (lesson: LessonRecord) => void
  onDelete: (id: string) => void
  onAdd: () => void
  onBackToTemplate: () => void
}

export default function LessonsTable({
  lessons,
  selectedGroups = [],
  groupStudentCounts = [],
  plannedHours = null,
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
    const start = new Date(`2000-01-01T${lesson.startTime}:00`)
    const end = new Date(`2000-01-01T${lesson.endTime}:00`)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return sum + 2
    }
    const hours = (end.getTime() - start.getTime()) / 1000 / 60 / 45
    return sum + (Number.isFinite(hours) && hours > 0 ? hours : 2)
  }, 0)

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
    <div className="bg-white rounded-lg shadow-md p-3">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-gray-900">
          Список занятий, всего {lessons.length} занятий, суммарно {Math.round(actualHours)} часов
          {hasPlannedHours ? `, по плану ${plannedHoursNumber} часов` : ''}
        </h2>
        <div className="space-x-2">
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
            Добавить занятие
          </button>
        </div>
      </div>

      {lessons.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Дата и время
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Предмет
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Тип занятия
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
              {lessons.map((lesson) => (
                <tr 
                  key={lesson.id}
                  onClick={() => onEdit(lesson)}
                  className="hover:bg-gray-50 cursor-pointer group transition-colors"
                >
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                    <div className="font-medium">{new Date(lesson.date).toLocaleDateString('ru-RU')}</div>
                    <div className="text-gray-500 text-xs">{lesson.startTime} - {lesson.endTime}</div>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                    {lesson.subject}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                    {lesson.lessonType}
                  </td>
                  <td className="px-4 py-4 text-sm text-gray-500">
                    {lesson.prepods.join(', ')}
                  </td>
                  <td className="px-4 py-4 text-sm text-gray-500">
                    {lesson.groups
                      .map((groupName) => {
                        const studentCount = groupCountMap.get(groupName)
                        return typeof studentCount === 'number' && studentCount > 0
                          ? `${groupName} (${studentCount})`
                          : groupName
                      })
                      .join(', ')}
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
      ) : (
        <div className="text-center py-8">
          <p className="text-gray-500 mb-4">
            Список занятий пуст. Добавьте занятия вручную или вернитесь к шаблону.
          </p>
        </div>
      )}

      {/* Информация о списке */}
      <div className="mt-6 p-4 bg-blue-50 rounded-md">
        <p className="text-sm text-blue-800">
          <strong>Управление занятиями:</strong> Кликните на строку для редактирования занятия. 
          Наведите на строку и нажмите на крестик (×) для удаления. 
          Занятия, созданные из шаблона, можно изменять индивидуально. 
          Каждое занятие может иметь свое время, предмет, тип, преподавателей и аудиторию.
        </p>
      </div>

      {/* Alert для подтверждения удаления */}
      <Alert
        isOpen={deleteAlert.isOpen}
        title="Удаление занятия"
        message={`Вы действительно хотите удалить занятие "${deleteAlert.lessonTitle}"? Это действие нельзя отменить.`}
        type="danger"
        confirmText="Удалить"
        cancelText="Отмена"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}
