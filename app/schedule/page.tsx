'use client'

import { useState, useTransition, useActionState } from 'react'
import { saveScheduleTemplate, createScheduleSeries, validateScheduleData } from './actions'

// Экспорт метаданных для Next.js 15
export const dynamic = 'force-dynamic' // Для интерактивного контента

// Типы данных на основе структуры БД
interface ScheduleFormData {
  facultet: string
  subject: string
  lessonType: string
  hours: string
  course: string
  year: string
  semester: string
  groups: string[]
  auditoriya: string
  prepods: string[]
}

interface ScheduleSlot {
  day: number // 0-5 (Пн-Сб)
  slot: number // 0-5 (1-6 пары)
  isSelected: boolean
  auditoriya?: string // Выбранная аудитория для этого слота
}

interface TimeSlot {
  startTime: string
  endTime: string
}

interface SeriesLesson {
  day: number
  slot: number
  startTime: string
  endTime: string
  auditoriya: string
  prepods: string[]
  weekNumbers: number[]
}

interface BellSchedule {
  id: string
  name: string
  timeSlots: TimeSlot[]
}

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const SLOTS = ['1', '2', '3', '4', '5', '6']
const WEEKS_COUNT = 18

// Список факультетов
const FACULTIES = [
  'Физический факультет',
  'Математический факультет', 
  'Химический факультет',
  'Биологический факультет',
  'Геологический факультет',
  'Исторический факультет',
  'Филологический факультет',
  'Экономический факультет',
  'Юридический факультет',
  'Психологический факультет'
]

// Список предметов
const SUBJECTS = [
  'Математический анализ',
  'Линейная алгебра',
  'Аналитическая геометрия',
  'Общая физика',
  'Теоретическая механика',
  'Молекулярная физика',
  'Электричество и магнетизм',
  'Оптика',
  'Атомная физика',
  'Квантовая механика',
  'Термодинамика',
  'Статистическая физика',
  'Программирование',
  'Численные методы',
  'Методы математической физики'
]

// Схемы звонков
const BELL_SCHEDULES: BellSchedule[] = [
  {
    id: 'standard',
    name: 'Стандартная схема',
    timeSlots: [
      { startTime: '08:30', endTime: '10:00' },
      { startTime: '10:15', endTime: '11:45' },
      { startTime: '12:00', endTime: '13:30' },
      { startTime: '14:15', endTime: '15:45' },
      { startTime: '16:00', endTime: '17:30' },
      { startTime: '17:45', endTime: '19:15' }
    ]
  },
  {
    id: 'early',
    name: 'Ранняя схема',
    timeSlots: [
      { startTime: '08:00', endTime: '09:30' },
      { startTime: '09:45', endTime: '11:15' },
      { startTime: '11:30', endTime: '13:00' },
      { startTime: '13:45', endTime: '15:15' },
      { startTime: '15:30', endTime: '17:00' },
      { startTime: '17:15', endTime: '18:45' }
    ]
  },
  {
    id: 'evening',
    name: 'Вечерняя схема',
    timeSlots: [
      { startTime: '18:00', endTime: '19:30' },
      { startTime: '19:40', endTime: '21:10' },
      { startTime: '21:20', endTime: '22:50' },
      { startTime: '23:00', endTime: '00:30' },
      { startTime: '00:40', endTime: '02:10' },
      { startTime: '02:20', endTime: '03:50' }
    ]
  },
  {
    id: 'weekend',
    name: 'Выходная схема',
    timeSlots: [
      { startTime: '09:00', endTime: '10:30' },
      { startTime: '10:45', endTime: '12:15' },
      { startTime: '13:00', endTime: '14:30' },
      { startTime: '14:45', endTime: '16:15' },
      { startTime: '16:30', endTime: '18:00' },
      { startTime: '18:15', endTime: '19:45' }
    ]
  }
]

export default function SchedulePage() {
  const [isPending, startTransition] = useTransition()
  const [validationState, setValidationState] = useState<{ isValid: boolean; errors: string[] } | null>(null)
  const [operationMessage, setOperationMessage] = useState<string>('')
  
  const [formData, setFormData] = useState<ScheduleFormData>({
    facultet: 'Физический факультет', // Фиксированное значение
    subject: '',
    lessonType: 'Лекция',
    hours: '',
    course: '1-ый',
    year: '2025-2026',
    semester: 'Осенний',
    groups: [],
    auditoriya: '',
    prepods: []
  })

  const [groupInput, setGroupInput] = useState('')
  const [prepodInput, setPrepodInput] = useState('')
  const [isSubjectDialogOpen, setIsSubjectDialogOpen] = useState(false)
  const [isFacultyDialogOpen, setIsFacultyDialogOpen] = useState(false)
  const [currentStep, setCurrentStep] = useState<'template' | 'series'>('template')
  const [selectedBellSchedule, setSelectedBellSchedule] = useState<string>('standard')
  
  // Шаблонная неделя расписания
  const [weekTemplate, setWeekTemplate] = useState<ScheduleSlot[][]>(() => {
    return Array.from({ length: DAYS.length }, (_, day) =>
      Array.from({ length: SLOTS.length }, (_, slot) => ({
        day,
        slot,
        isSelected: false
      }))
    )
  })

  // Серии занятий для формирования в таблицу Timetable
  const [seriesLessons, setSeriesLessons] = useState<SeriesLesson[]>([])

  const handleInputChange = (field: keyof ScheduleFormData, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
    
    // Очищаем сообщения об ошибках при изменении формы
    setValidationState(null)
    setOperationMessage('')
  }

  const addGroup = () => {
    if (groupInput.trim() && !formData.groups.includes(groupInput.trim())) {
      setFormData(prev => ({
        ...prev,
        groups: [...prev.groups, groupInput.trim()]
      }))
      setGroupInput('')
      setValidationState(null)
      setOperationMessage('')
    }
  }

  const removeGroup = (group: string) => {
    setFormData(prev => ({
      ...prev,
      groups: prev.groups.filter(g => g !== group)
    }))
  }

  const addPrepod = () => {
    if (prepodInput.trim() && !formData.prepods.includes(prepodInput.trim())) {
      setFormData(prev => ({
        ...prev,
        prepods: [...prev.prepods, prepodInput.trim()]
      }))
      setPrepodInput('')
      setValidationState(null)
      setOperationMessage('')
    }
  }

  const removePrepod = (prepod: string) => {
    setFormData(prev => ({
      ...prev,
      prepods: prev.prepods.filter(p => p !== prepod)
    }))
  }

  const selectSubject = (subject: string) => {
    setFormData(prev => ({
      ...prev,
      subject: subject
    }))
    setIsSubjectDialogOpen(false)
    setValidationState(null)
    setOperationMessage('')
  }

  const selectFaculty = (faculty: string) => {
    setFormData(prev => ({
      ...prev,
      facultet: faculty
    }))
    setIsFacultyDialogOpen(false)
    setValidationState(null)
    setOperationMessage('')
  }

  const getCurrentTimeSlots = (): TimeSlot[] => {
    const currentSchedule = BELL_SCHEDULES.find(schedule => schedule.id === selectedBellSchedule)
    return currentSchedule ? currentSchedule.timeSlots : BELL_SCHEDULES[0].timeSlots
  }

  const toggleSlot = (day: number, slot: number, auditoriya?: string) => {
    setWeekTemplate(prev => {
      const newTemplate = [...prev]
      if (newTemplate[day][slot].isSelected && !auditoriya) {
        // Если слот уже выбран и аудитория не передана, снимаем выбор
        newTemplate[day][slot].isSelected = false
        newTemplate[day][slot].auditoriya = undefined
      } else if (auditoriya) {
        // Если передана аудитория, устанавливаем ее
        newTemplate[day][slot].isSelected = true
        newTemplate[day][slot].auditoriya = auditoriya
      }
      return newTemplate
    })
  }

  const generateSchedule = async () => {
    startTransition(async () => {
      // Валидация на сервере
      const validation = await validateScheduleData(formData)
      
      if (!validation.isValid) {
        setValidationState(validation)
        setOperationMessage('Пожалуйста, исправьте ошибки в форме')
        return
      }
      
      setValidationState(null)
      
      // Сохранение шаблона
      const selectedSlots = weekTemplate.flat().filter(slot => slot.isSelected)
      const result = await saveScheduleTemplate(formData, selectedSlots)
      
      if (result.success) {
        setCurrentStep('series')
        setOperationMessage(result.message)
      } else {
        setOperationMessage(result.message)
      }
    })
  }

  const createSeries = async () => {
    startTransition(async () => {
      const selectedSlots = weekTemplate.flat().filter(slot => slot.isSelected)
      const currentTimeSlots = getCurrentTimeSlots()
      
      const newSeries: SeriesLesson[] = selectedSlots.map(slot => ({
        day: slot.day,
        slot: slot.slot,
        startTime: currentTimeSlots[slot.slot].startTime,
        endTime: currentTimeSlots[slot.slot].endTime,
        auditoriya: slot.auditoriya || '',
        prepods: [...formData.prepods],
        weekNumbers: Array.from({ length: WEEKS_COUNT }, (_, i) => i + 1) // Все недели семестра
      }))

      // Создание серий на сервере
      const result = await createScheduleSeries(formData, newSeries)
      
      if (result.success) {
        setSeriesLessons(newSeries)
        setOperationMessage(result.message)
      } else {
        setOperationMessage(result.message)
      }
    })
  }

  const backToTemplate = () => {
    setCurrentStep('template')
    setOperationMessage('')
    setValidationState(null)
  }

  return (
    <div className="min-h-screen bg-gray-50 p-2">
      <div className="max-w-7xl mx-auto">
        {/* Главный заголовок */}
        <div className="text-center mb-4">
          <h1 className="text-3xl font-bold text-gray-900">Создание дисциплины</h1>
        </div>

        {/* Сообщения об ошибках и успехе */}
        {validationState && !validationState.isValid && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-md">
            <div className="text-red-800">
              <h3 className="font-medium mb-2">Необходимо исправить ошибки:</h3>
              <ul className="list-disc list-inside space-y-1">
                {validationState.errors.map((error, index) => (
                  <li key={index} className="text-sm">{error}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {operationMessage && (
          <div className={`mb-4 p-4 rounded-md ${
            operationMessage.includes('Ошибка') || operationMessage.includes('исправьте')
              ? 'bg-red-50 border border-red-200 text-red-800'
              : 'bg-green-50 border border-green-200 text-green-800'
          }`}>
            <p className="text-sm font-medium">{operationMessage}</p>
          </div>
        )}

        {/* Строка с факультетом, курсом, годом и семестром */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setIsFacultyDialogOpen(true)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-left bg-white hover:bg-gray-50 text-lg font-semibold cursor-pointer"
            >
              {formData.facultet || 'Выберите факультет'}
            </button>
            <select
              value={formData.course}
              onChange={(e) => handleInputChange('course', e.target.value)}
              className="px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
            >
              <option value="1-ый">1-ый курс</option>
              <option value="2-ой">2-ой курс</option>
              <option value="3-ий">3-ий курс</option>
              <option value="4-ый">4-ый курс</option>
              <option value="5-ый">5-ый курс</option>
              <option value="6-ой">6-ой курс</option>
            </select>
          </div>
          
          {/* Выбор года и семестра */}
          <div className="flex items-center gap-2">
            <select
              value={formData.year}
              onChange={(e) => handleInputChange('year', e.target.value)}
              className="px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
            >
              <option value="2022-2023">2022-2023</option>
              <option value="2023-2024">2023-2024</option>
              <option value="2024-2025">2024-2025</option>
              <option value="2025-2026">2025-2026</option>
              <option value="2026-2027">2026-2027</option>
            </select>
            
            <select
              value={formData.semester}
              onChange={(e) => handleInputChange('semester', e.target.value)}
              className="px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
            >
              <option value="Осенний">Осенний семестр</option>
              <option value="Весенний">Весенний семестр</option>
            </select>
          </div>
        </div>

        {/* Предмет, тип занятия, преподаватели и группы */}
        <div className="bg-white rounded-lg shadow-md p-3 mb-3">
          {/* Первая строка: Предмет, тип занятия и нагрузка */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
            {/* Название предмета */}
            <div className="md:col-span-2">
              <button
                type="button"
                onClick={() => setIsSubjectDialogOpen(true)}
                className="w-full px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-left bg-white hover:bg-gray-50 text-sm cursor-pointer"
              >
                {formData.subject || 'Выберите предмет'}
              </button>
            </div>

            {/* Тип занятия */}
            <div>
              <select
                value={formData.lessonType}
                onChange={(e) => handleInputChange('lessonType', e.target.value)}
                className="w-full px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
              >
                <option value="Лекция">Лекция</option>
                <option value="Семинар">Семинар</option>
                <option value="Лабораторная">Лабораторная</option>
                <option value="Практика">Практика</option>
                <option value="Зачет">Зачет</option>
                <option value="Экзамен">Экзамен</option>
              </select>
            </div>

            {/* Нагрузка в часах */}
            <div>
              <input
                type="number"
                value={formData.hours}
                onChange={(e) => handleInputChange('hours', e.target.value)}
                className="w-full px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                placeholder="Часов"
                min="1"
                max="999"
              />
            </div>
          </div>

          {/* Вторая строка: Преподаватели и группы */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Преподаватели */}
            <div>
              <div className="flex gap-1 mb-1">
                <input
                  type="text"
                  value={prepodInput}
                  onChange={(e) => setPrepodInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && addPrepod()}
                  className="flex-1 px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  placeholder="Введите ФИО преподавателя"
                />
                <button
                  type="button"
                  onClick={addPrepod}
                  className="px-3 py-1.5 bg-blue-500 text-white rounded-md hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
                >
                  +
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {formData.prepods.map((prepod, index) => (
                  <span
                    key={index}
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-800"
                  >
                    {prepod}
                    <button
                      type="button"
                      onClick={() => removePrepod(prepod)}
                      className="ml-2 text-green-600 hover:text-green-800 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Группы */}
            <div>
              <div className="flex gap-1 mb-1">
                <input
                  type="text"
                  value={groupInput}
                  onChange={(e) => setGroupInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && addGroup()}
                  className="flex-1 px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  placeholder="Введите группу (например, Г1, Г2, Г3)"
                />
                <button
                  type="button"
                  onClick={addGroup}
                  className="px-3 py-1.5 bg-blue-500 text-white rounded-md hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
                >
                  +
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {formData.groups.map((group, index) => (
                  <span
                    key={index}
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-800"
                  >
                    {group}
                    <button
                      type="button"
                      onClick={() => removeGroup(group)}
                      className="ml-2 text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Сетка расписания или серии занятий */}
        {currentStep === 'template' ? (
          <div className="bg-white rounded-lg shadow-md p-3">
            {/* Схема звонков и кнопка Далее в одной строке */}
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">
                  Схема звонков:
                </label>
                <select
                  value={selectedBellSchedule}
                  onChange={(e) => setSelectedBellSchedule(e.target.value)}
                  className="px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
                >
                  {BELL_SCHEDULES.map(schedule => (
                    <option key={schedule.id} value={schedule.id}>
                      {schedule.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={generateSchedule}
                disabled={isPending}
                className="px-4 py-2 bg-indigo-600 text-white font-medium rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isPending ? 'Обработка...' : 'Заполнить по шаблону'}
              </button>
            </div>
            
            <div className="overflow-x-auto">
              <div className="min-w-full">
                {/* Заголовок таблицы */}
                <div className="grid grid-cols-7 gap-1 mb-2">
                  <div className="text-center font-medium text-gray-700 py-1 text-sm">
                    Пара / Время
                  </div>
                  {DAYS.map((day) => (
                    <div key={day} className="text-center font-medium text-gray-700 py-1 text-sm">
                      {day}
                    </div>
                  ))}
                </div>

                {/* Строки с парами */}
                {SLOTS.map((slot, slotIndex) => {
                  const currentTimeSlots = getCurrentTimeSlots()
                  return (
                  <div key={slotIndex} className="grid grid-cols-7 gap-1 mb-1">
                    <div className="text-center py-1.5 bg-gray-50 font-medium text-gray-700 rounded text-sm">
                      <div>{slot} пара</div>
                      <div className="text-xs text-gray-500">
                        {currentTimeSlots[slotIndex].startTime}-{currentTimeSlots[slotIndex].endTime}
                      </div>
                    </div>
                    {DAYS.map((day, dayIndex) => {
                      const slot = weekTemplate[dayIndex][slotIndex]
                      return (
                        <div
                          key={`${dayIndex}-${slotIndex}`}
                          className={`h-12 rounded border-2 transition-colors p-1 ${
                            slot.isSelected
                              ? 'bg-blue-500 border-blue-600 text-white'
                              : 'bg-white border-gray-200 hover:border-blue-300 hover:bg-blue-50'
                          }`}
                        >
                          {!slot.isSelected ? (
                            <button
                              onClick={() => toggleSlot(dayIndex, slotIndex)}
                              className="w-full h-full flex items-center justify-center text-gray-400 hover:text-blue-500 cursor-pointer"
                            >
                              +
                            </button>
                          ) : (
                            <div className="h-full flex flex-col">
                              <button
                                onClick={() => toggleSlot(dayIndex, slotIndex)}
                                className="text-right text-xs text-blue-200 hover:text-white mb-1 cursor-pointer"
                              >
                                ✕
                              </button>
                              <input
                                type="text"
                                placeholder="Ауд."
                                value={slot.auditoriya || ''}
                                onChange={(e) => toggleSlot(dayIndex, slotIndex, e.target.value)}
                                className="w-full text-xs px-1 py-0.5 bg-white text-black rounded border-0 focus:outline-none"
                                onClick={(e) => e.stopPropagation()}
                                style={{ fontSize: '10px' }}
                              />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-md p-3">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-lg font-semibold text-gray-900">
                Серии занятий для записи в Timetable
              </h2>
              <div className="space-x-2">
                <button
                  onClick={backToTemplate}
                  className="px-3 py-1.5 bg-gray-500 text-white font-medium rounded-md hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm cursor-pointer"
                >
                  Назад
                </button>
                <button
                  onClick={createSeries}
                  disabled={isPending}
                  className="px-3 py-1.5 bg-green-600 text-white font-medium rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isPending ? 'Создание...' : 'Создать серии'}
                </button>
              </div>
            </div>

            {seriesLessons.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        День недели
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Время
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Предмет
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Аудитория
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Преподаватели
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Недели
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {seriesLessons.map((lesson, index) => (
                      <tr key={index}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {DAYS[lesson.day]}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {lesson.startTime} - {lesson.endTime}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formData.subject}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {lesson.auditoriya}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500">
                          {lesson.prepods.join(', ')}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500">
                          1-{WEEKS_COUNT} (все недели)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-gray-500">
                  Нажмите "Создать серии" для формирования записей в Timetable
                </p>
              </div>
            )}

            {/* Информация о сериях */}
            <div className="mt-6 p-4 bg-green-50 rounded-md">
              <p className="text-sm text-green-800">
                <strong>Серии занятий:</strong> Каждая серия представляет собой набор занятий по выбранному шаблону 
                на весь семестр (18 недель). В будущем для каждого занятия можно будет изменить аудиторию и преподавателей.
              </p>
            </div>
          </div>
        )}

        {/* Диалог выбора предмета */}
        {isSubjectDialogOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-96 overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">Выберите предмет</h3>
                <button
                  onClick={() => setIsSubjectDialogOpen(false)}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  ×
                </button>
              </div>
              <div className="space-y-2">
                {SUBJECTS.map((subject, index) => (
                  <button
                    key={index}
                    onClick={() => selectSubject(subject)}
                    className="w-full text-left px-3 py-2 rounded-md hover:bg-blue-50 hover:text-blue-600 transition-colors cursor-pointer"
                  >
                    {subject}
                  </button>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t">
                <input
                  type="text"
                  placeholder="Или введите свой предмет"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') {
                      const value = (e.target as HTMLInputElement).value.trim()
                      if (value) {
                        selectSubject(value)
                      }
                    }
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Диалог выбора факультета */}
        {isFacultyDialogOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-96 overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">Выберите факультет</h3>
                <button
                  onClick={() => setIsFacultyDialogOpen(false)}
                  className="text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  ×
                </button>
              </div>
              <div className="space-y-2">
                {FACULTIES.map((faculty, index) => (
                  <button
                    key={index}
                    onClick={() => selectFaculty(faculty)}
                    className="w-full text-left px-3 py-2 rounded-md hover:bg-blue-50 hover:text-blue-600 transition-colors cursor-pointer"
                  >
                    {faculty}
                  </button>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t">
                <input
                  type="text"
                  placeholder="Или введите свой факультет"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') {
                      const value = (e.target as HTMLInputElement).value.trim()
                      if (value) {
                        selectFaculty(value)
                      }
                    }
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
