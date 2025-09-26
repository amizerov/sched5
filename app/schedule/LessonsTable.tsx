'use client';

import { useState } from 'react';

export interface LessonRecord {
  id: string
  date: string
  startTime: string
  endTime: string
  subject: string
  lessonType: string
  prepods: string[]
  auditoriya: string
  groups: string[]
}

interface LessonsTableProps {
  lessons: LessonRecord[]
  onEdit: (lesson: LessonRecord) => void
  onDelete: (id: string) => void
  onAdd: () => void
  onBackToTemplate: () => void
}

export default function LessonsTable({
  lessons,
  onEdit,
  onDelete,
  onAdd,
  onBackToTemplate
}: LessonsTableProps) {
  return (
    <div className="bg-white rounded-lg shadow-md p-3">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold text-gray-900">
          Список занятий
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
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Действия
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {lessons.map((lesson) => (
                <tr key={lesson.id}>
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
                    {lesson.groups.join(', ')}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                    {lesson.auditoriya}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                    <div className="flex space-x-2">
                      <button
                        onClick={() => onEdit(lesson)}
                        className="text-indigo-600 hover:text-indigo-900 text-sm cursor-pointer"
                      >
                        Изменить
                      </button>
                      <button
                        onClick={() => onDelete(lesson.id)}
                        className="text-red-600 hover:text-red-900 text-sm cursor-pointer"
                      >
                        Удалить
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
          <strong>Управление занятиями:</strong> Здесь вы можете добавлять, редактировать и удалять занятия. 
          Занятия, созданные из шаблона, можно изменять индивидуально. 
          Каждое занятие может иметь свое время, предмет, тип, преподавателей и аудиторию.
        </p>
      </div>
    </div>
  );
}