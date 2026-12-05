'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import FacultyPicker from '@/components/modals/FacultyPicker'
import { Faculty } from '@/app/groups/actions'
import { saveFacultyToSession } from '@/lib/facultySession'
import { useFacultySelection } from '@/lib/useFacultySelection'
import AppShell from '@/components/AppShell'

export default function SchedulePage() {
  const router = useRouter()
  const [selectedFaculty, setSelectedFaculty] = useState('')
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)
  const canSelectAnyFaculty = useFacultySelection()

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
    <>
      <AppShell mainClassName="px-4 py-9">
        <div className="mx-auto flex w-full max-w-[760px] flex-col items-center">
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

          <section className="app-card w-full max-w-[448px] px-6 py-6">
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
              onClick={() => canSelectAnyFaculty && setIsFacultyModalOpen(true)}
              disabled={!canSelectAnyFaculty}
              className="app-focus-ring h-10 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-left text-sm text-[#020817] shadow-sm transition-colors duration-200 hover:bg-[var(--app-accent-hover)] focus:border-[var(--app-focus)]"
            >
              {selectedFaculty || 'Выберите факультет'}
            </button>
          </section>

          <p className="mt-8 text-center text-sm leading-5 text-[#64748b]">
            Выберите факультет, чтобы открыть главную страницу расписаний
          </p>
        </div>
      </AppShell>

      {/* Модальное окно выбора факультета */}
      <FacultyPicker
        isOpen={isFacultyModalOpen}
        onClose={handleFacultyModalClose}
        onSelect={handleFacultySelect}
        selectedFacName={selectedFaculty}
        allowSelection={canSelectAnyFaculty}
      />
    </>
  )
}
