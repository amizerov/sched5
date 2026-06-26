'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import FacultyPicker from '@/components/modals/FacultyPicker'
import { Faculty } from '@/app/groups/actions'
import { saveFacultyToSession } from '@/lib/facultySession'
import AppHeader from '@/components/AppHeader'

export default function SchedulePage() {
  const router = useRouter()
  const [selectedFaculty, setSelectedFaculty] = useState('')
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)

  // Загружаем выбранный факультет из localStorage при инициализации
  useEffect(() => {
    const savedFaculty = localStorage.getItem('selectedFaculty')
    
    if (savedFaculty) {
      setSelectedFaculty(savedFaculty)
      router.replace('/schedule/timetable')
    }
  }, [router])

  const handleFacultySelect = (faculty: Faculty) => {
    setSelectedFaculty(faculty.Firm_Name)
    setIsFacultyModalOpen(false)
    saveFacultyToSession(faculty)
    router.push('/schedule/timetable')
  }

  const handleFacultyModalClose = () => {
    setIsFacultyModalOpen(false)
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#020817]">
      <AppHeader />
      <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center px-4 py-9">
        <header className="mb-9 flex flex-col items-center text-center">
          <img
            src="/images/logo/znak-NIVC-110x100.jpg"
            alt="Логотип НИВЦ МГУ"
            className="mb-5 h-[55px] w-[61px] object-contain"
          />
          <h1 className="text-[26px] font-bold leading-8 tracking-normal text-black">
            АИС &quot;Расписание&quot;
          </h1>
          <p className="mt-1 text-sm leading-5 text-[#64748b]">Управление расписанием МГУ</p>
        </header>

        <section className="w-full max-w-[448px] rounded-lg border border-[#e2e8f0] bg-white px-6 py-6 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
          {!selectedFaculty && (
            <div className="mb-7">
              <h2 className="text-2xl font-bold leading-8 text-black">Выбор факультета</h2>
              <p className="mt-1 text-sm leading-5 text-[#64748b]">Выберите факультет для продолжения работы</p>
            </div>
          )}

          <label className="mb-2 block text-sm font-semibold text-black">
            Факультет
          </label>
          <button
            type="button"
            onClick={() => setIsFacultyModalOpen(true)}
            className="h-10 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-left text-sm text-[#020817] shadow-sm transition-colors duration-200 hover:bg-slate-50 focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
          >
            {selectedFaculty || 'Выберите факультет'}
          </button>
        </section>

        <p className="mt-8 text-center text-sm leading-5 text-[#64748b]">
          Выберите факультет, чтобы открыть главную страницу расписаний
        </p>

        <p className="mt-auto pt-6 text-center text-xs leading-5 text-[#64748b]">
          © 2025 НИВЦ МГУ имени М.В.Ломоносова
        </p>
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
