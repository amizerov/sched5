'use client'

import Link from 'next/link'
import React, { useState, useEffect } from 'react'
import FacultyPicker from '@/components/modals/FacultyPicker'
import { Faculty } from '@/app/groups/actions'

export default function SchedulePage() {
  const [selectedFaculty, setSelectedFaculty] = useState('')
  const [selectedFacultyId, setSelectedFacultyId] = useState<number>(0)
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)

  // Загружаем выбранный факультет из localStorage при инициализации
  useEffect(() => {
    const savedFaculty = localStorage.getItem('selectedFaculty')
    const savedFacultyId = localStorage.getItem('selectedFacultyId')
    
    if (savedFaculty && savedFacultyId) {
      setSelectedFaculty(savedFaculty)
      setSelectedFacultyId(parseInt(savedFacultyId))
    }
  }, [])

  const handleFacultySelect = (faculty: Faculty) => {
    setSelectedFaculty(faculty.Firm_Name)
    setSelectedFacultyId(faculty.Nfirm)
    setIsFacultyModalOpen(false)
    
    // Сохраняем в localStorage
    localStorage.setItem('selectedFaculty', faculty.Firm_Name)
    localStorage.setItem('selectedFacultyId', faculty.Nfirm.toString())
  }

  const clearFacultySelection = () => {
    setSelectedFaculty('')
    setSelectedFacultyId(0)
    localStorage.removeItem('selectedFaculty')
    localStorage.removeItem('selectedFacultyId')
  }

  const handleFacultyModalClose = () => {
    setIsFacultyModalOpen(false)
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Заголовок */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900">Система управления расписанием</h1>
          <p className="text-lg text-gray-600 mt-2">Выберите факультет для работы с расписанием</p>
        </div>

        {/* Выбор факультета */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8 max-w-2xl mx-auto">
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Факультет
            </label>
            <button
              onClick={() => setIsFacultyModalOpen(true)}
              className="w-full px-4 py-3 text-left border border-gray-300 rounded-md bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {selectedFaculty || 'Выберите факультет'}
            </button>
          </div>

          {/* Информация о выбранном факультете */}
          {selectedFaculty && (
            <div className="mt-4 p-4 bg-blue-50 rounded-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <span className="text-blue-800 font-medium">Выбран факультет:</span>
                  <span className="ml-2 text-blue-900">{selectedFaculty}</span>
                  <span className="ml-2 text-blue-600">(ID: {selectedFacultyId})</span>
                </div>
                <button
                  onClick={clearFacultySelection}
                  className="text-blue-600 hover:text-blue-800 text-sm underline"
                  title="Изменить факультет"
                >
                  Изменить
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Модули системы */}
        {selectedFaculty && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
            {/* Серии занятий */}
            <div className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow">
              <div className="text-center">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <span className="text-2xl">📋</span>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Серии занятий</h3>
                <p className="text-gray-600 mb-4">Создание и управление сериями мероприятий</p>
                <Link
                  href="/schedule/series"
                  className="inline-block px-6 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
                >
                  Управление сериями
                </Link>
              </div>
            </div>

            {/* Расписание */}
            <div className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow">
              <div className="text-center">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <span className="text-2xl">📅</span>
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">Расписание</h3>
                <p className="text-gray-600 mb-4">Просмотр и управление расписанием</p>
                <button
                  disabled
                  className="inline-block px-6 py-2 bg-gray-400 text-white font-medium rounded-md cursor-not-allowed"
                >
                  В разработке
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Подсказка если факультет не выбран */}
        {!selectedFaculty && (
          <div className="text-center text-gray-500 mt-8">
            <span className="text-4xl mb-4 block">🎓</span>
            <p>Выберите факультет, чтобы продолжить работу с системой</p>
          </div>
        )}
      </div>

      {/* Модальное окно выбора факультета */}
      <FacultyPicker
        isOpen={isFacultyModalOpen}
        onClose={handleFacultyModalClose}
        onSelect={handleFacultySelect}
        selectedFacName={selectedFaculty}
      />
    </div>
  )
}