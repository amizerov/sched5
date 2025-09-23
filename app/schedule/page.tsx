'use client'

import { useState, useTransition, useActionState } from 'react'
import { saveScheduleTemplate, createScheduleSeries, validateScheduleData } from './actions'
import RoomPicker from '@/components/modals/RoomPicker'
import FacultyPicker from '@/components/modals/FacultyPicker'
import SubjectPicker from '@/components/modals/SubjectPicker'
import PrepodPicker from '@/components/modals/PrepodPicker'
import GroupPicker from '@/components/modals/GroupPicker'
import AddLessonPicker, { LessonData } from '@/components/modals/AddLessonPicker'

// Типы для факультета
interface Faculty {
  Nfirm: number;
  Firm_Name: string;
}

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
  weeks: number // Количество недель в семестре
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
  id?: string // Добавляем ID для редактирования
  day: number
  slot: number
  date: Date // Дата конкретного занятия
  startTime: string
  endTime: string
  auditoriya: string
  prepods: string[]
  weekNumbers: number[]
}

interface LessonRecord {
  id: string
  startTime: string
  endTime: string
  subject: string
  lessonType: string
  prepods: string[]
  auditoriya: string
}

interface BellSchedule {
  id: string
  name: string
  timeSlots: TimeSlot[]
}

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const SLOTS = ['1', '2', '3', '4', '5', '6']
const WEEKS_COUNT = 18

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

function ScheduleContent() {
  const [isPending, startTransition] = useTransition()
  const [validationState, setValidationState] = useState<{ isValid: boolean; errors: string[] } | null>(null)
  const [operationMessage, setOperationMessage] = useState<string>('')
  const [currentStep, setCurrentStep] = useState<'template' | 'series' | 'list'>('template')
  
  // Состояние модального окна выбора аудитории
  const [isAuditoriumModalOpen, setIsAuditoriumModalOpen] = useState(false)
  const [modalContext, setModalContext] = useState<{ day: number; slot: number } | null>(null)
  
  // Состояние модального окна выбора факультета
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)
  
  const [formData, setFormData] = useState<ScheduleFormData>({
    facultet: 'Физический факультет',
    subject: '',
    lessonType: 'Лекция',
    hours: '',
    course: '1-ый',
    year: '2025-2026',
    semester: 'Осенний',
    weeks: 18, // По умолчанию 18 недель
    groups: [],
    auditoriya: '',
    prepods: []
  })

  const [groupInput, setGroupInput] = useState('')
  const [showNotification, setShowNotification] = useState(false)
  const [notificationMessage, setNotificationMessage] = useState('')
  const [prepodInput, setPrepodInput] = useState('')
  const [isSubjectPickerOpen, setIsSubjectPickerOpen] = useState(false)
  const [isPrepodPickerOpen, setIsPrepodPickerOpen] = useState(false)
  const [isGroupPickerOpen, setIsGroupPickerOpen] = useState(false)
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
  
  // Список занятий для ручного редактирования
  const [lessonRecords, setLessonRecords] = useState<LessonRecord[]>([])
  const [editingLesson, setEditingLesson] = useState<LessonRecord | null>(null)
  const [isAddLessonPickerOpen, setIsAddLessonPickerOpen] = useState(false)

  // Функция для показа уведомления
  const showSuccessNotification = (message: string) => {
    setNotificationMessage(message)
    setShowNotification(true)
    setTimeout(() => {
      setShowNotification(false)
    }, 3000)
  }

  // Функция для открытия модального окна выбора аудитории
  const openAuditoriumModal = (day: number, slot: number) => {
    setModalContext({ day, slot });
    setIsAuditoriumModalOpen(true);
  };

  // Функция для расчета дат занятий
  const calculateLessonDates = (dayOfWeek: number, weeksCount: number): Date[] => {
    const dates: Date[] = []
    // Начинаем с 1 сентября текущего учебного года
    const startDate = new Date(new Date().getFullYear(), 8, 1) // 8 = сентябрь (месяцы с 0)
    
    // Находим первый понедельник сентября
    const firstMonday = new Date(startDate)
    while (firstMonday.getDay() !== 1) {
      firstMonday.setDate(firstMonday.getDate() + 1)
    }
    
    // Генерируем даты для каждой недели
    for (let week = 0; week < weeksCount; week++) {
      const lessonDate = new Date(firstMonday)
      lessonDate.setDate(firstMonday.getDate() + (week * 7) + dayOfWeek)
      dates.push(lessonDate)
    }
    
    return dates
  }

  // Обработчик выбора аудитории
  const handleAuditoriumSelect = (auditorium: { value: string }) => {
    if (modalContext) {
      toggleSlot(modalContext.day, modalContext.slot, auditorium.value);
      setIsAuditoriumModalOpen(false);
      setModalContext(null);
    }
  };

  // Обработчик закрытия модального окна
  const handleAuditoriumModalClose = () => {
    setIsAuditoriumModalOpen(false);
    setModalContext(null);
  }

  // Функции для модального окна выбора факультета
  const handleFacultySelect = (faculty: Faculty) => {
    setFormData(prev => ({
      ...prev,
      facultet: faculty.Firm_Name
    }));
    setIsFacultyModalOpen(false);
  };

  const handleFacultyModalClose = () => {
    setIsFacultyModalOpen(false);
  };

  const handleInputChange = (field: keyof ScheduleFormData, value: string | number) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
    
    // Очищаем сообщения об ошибках при изменении формы
    setValidationState(null)
    setOperationMessage('')
  }

  const removeGroup = (group: string) => {
    setFormData(prev => ({
      ...prev,
      groups: prev.groups.filter(g => g !== group)
    }))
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
    setIsSubjectPickerOpen(false)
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
      
      // Генерируем серии занятий на весь семестр с датами
      const selectedSlots = weekTemplate.flat().filter(slot => slot.isSelected)
      const currentTimeSlots = getCurrentTimeSlots()
      
      // Создаем отдельное занятие для каждой даты
      const newSeries: SeriesLesson[] = []
      selectedSlots.forEach(slot => {
        const dates = calculateLessonDates(slot.day, formData.weeks)
        dates.forEach((date, weekIndex) => {
          newSeries.push({
            day: slot.day,
            slot: slot.slot,
            date: date,
            startTime: currentTimeSlots[slot.slot].startTime,
            endTime: currentTimeSlots[slot.slot].endTime,
            auditoriya: slot.auditoriya || '',
            prepods: [...formData.prepods],
            weekNumbers: [weekIndex + 1]
          })
        })
      })

      // Сортируем по дате
      newSeries.sort((a, b) => a.date.getTime() - b.date.getTime())

      // Сохранение шаблона и переход к отображению серий
      const result = await saveScheduleTemplate(formData, selectedSlots)
      
      if (result.success) {
        setSeriesLessons(newSeries)
        setCurrentStep('series')
        setOperationMessage(`Создан шаблон расписания на ${formData.weeks} недель семестра. Показано ${newSeries.length} занятий.`)
      } else {
        setOperationMessage(result.message)
      }
    })
  }

  const createSeries = async () => {
    startTransition(async () => {
      const selectedSlots = weekTemplate.flat().filter(slot => slot.isSelected)
      const currentTimeSlots = getCurrentTimeSlots()
      
      // Создаем отдельное занятие для каждой даты
      const newSeries: SeriesLesson[] = []
      selectedSlots.forEach(slot => {
        const dates = calculateLessonDates(slot.day, formData.weeks)
        dates.forEach((date, weekIndex) => {
          newSeries.push({
            day: slot.day,
            slot: slot.slot,
            date: date,
            startTime: currentTimeSlots[slot.slot].startTime,
            endTime: currentTimeSlots[slot.slot].endTime,
            auditoriya: slot.auditoriya || '',
            prepods: [...formData.prepods],
            weekNumbers: [weekIndex + 1]
          })
        })
      })

      // Сортируем по дате
      newSeries.sort((a, b) => a.date.getTime() - b.date.getTime())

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

  const goToLessonsList = () => {
    // Если есть серии, конвертируем их в записи для списка
    if (seriesLessons.length > 0) {
      const records: LessonRecord[] = seriesLessons.map((lesson, index) => ({
        id: `${lesson.day}-${lesson.slot}-${index}`,
        startTime: lesson.startTime,
        endTime: lesson.endTime,
        subject: formData.subject,
        lessonType: formData.lessonType,
        prepods: lesson.prepods,
        auditoriya: lesson.auditoriya
      }))
      setLessonRecords(records)
    }
    setCurrentStep('list')
    setOperationMessage('')
    setValidationState(null)
  }

  const addLessonRecord = (record: Omit<LessonRecord, 'id'>) => {
    const newRecord: LessonRecord = {
      ...record,
      id: Date.now().toString()
    }
    setLessonRecords(prev => [...prev, newRecord])
    showSuccessNotification('Занятие добавлено')
  }

  const handleAddLessonSubmit = (lessonData: LessonData) => {
    const record: Omit<LessonRecord, 'id'> = {
      startTime: lessonData.startTime,
      endTime: lessonData.endTime,
      subject: lessonData.subject,
      lessonType: lessonData.lessonType,
      prepods: lessonData.prepods,
      auditoriya: lessonData.auditoriya
    }
    
    if (editingLesson) {
      updateLessonRecord(editingLesson.id, record)
      setEditingLesson(null)
    } else {
      addLessonRecord(record)
    }
    
    setIsAddLessonPickerOpen(false)
  }

  const updateLessonRecord = (id: string, record: Omit<LessonRecord, 'id'>) => {
    setLessonRecords(prev => prev.map(item => 
      item.id === id ? { ...record, id } : item
    ))
    setEditingLesson(null)
    showSuccessNotification('Занятие обновлено')
  }

  const deleteLessonRecord = (id: string) => {
    setLessonRecords(prev => prev.filter(item => item.id !== id))
    showSuccessNotification('Занятие удалено')
  }

  return (
    <div className="min-h-screen bg-gray-50 p-2">
      <div className="max-w-7xl mx-auto">
        {/* Главный заголовок */}
        <div className="text-center mb-4">
          <h1 className="text-3xl font-bold text-gray-900">Создание серии мероприятий</h1>
        </div>

        {/* Строка с факультетом, курсом, годом и семестром */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setIsFacultyModalOpen(true)}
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
            
            <select
              value={formData.weeks}
              onChange={(e) => handleInputChange('weeks', parseInt(e.target.value))}
              className="px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
              title="Количество недель в семестре"
            >
              <option value={16}>16 недель</option>
              <option value={17}>17 недель</option>
              <option value={18}>18 недель</option>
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
                onClick={() => setIsSubjectPickerOpen(true)}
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
              <div className="flex gap-1">
                <div className="flex-1 min-h-[38px] px-2 py-1.5 border border-gray-300 rounded-md focus-within:ring-2 focus-within:ring-blue-500 bg-gray-50 flex flex-wrap items-center gap-1">
                  {formData.prepods.map((prepod, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-800"
                    >
                      {prepod}
                      <button
                        type="button"
                        onClick={() => removePrepod(prepod)}
                        className="ml-2 text-gray-600 hover:text-gray-800 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {formData.prepods.length === 0 && (
                    <span className="text-sm text-gray-500">Выберите преподавателя</span>
                  )}
                  <input
                    type="text"
                    className="flex-1 min-w-[120px] bg-transparent border-none outline-none text-sm"
                    readOnly
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsPrepodPickerOpen(true)}
                  className="px-3 py-1.5 bg-gray-500 text-white rounded-md hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm cursor-pointer"
                  title="Выбрать из списка"
                >
                  📋
                </button>
              </div>
            </div>

            {/* Группы */}
            <div>
              <div className="flex gap-1">
                <div className="flex-1 min-h-[38px] px-2 py-1.5 border border-gray-300 rounded-md focus-within:ring-2 focus-within:ring-blue-500 bg-gray-50 flex flex-wrap items-center gap-1">
                  {formData.groups.map((group, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-800"
                    >
                      {group}
                      <button
                        type="button"
                        onClick={() => removeGroup(group)}
                        className="ml-2 text-gray-600 hover:text-gray-800 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {formData.groups.length === 0 && (
                    <span className="text-sm text-gray-500">Выберите группу</span>
                  )}
                  <input
                    type="text"
                    className="flex-1 min-w-[120px] bg-transparent border-none outline-none text-sm"
                    readOnly
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsGroupPickerOpen(true)}
                  className="px-3 py-1.5 bg-gray-500 text-white rounded-md hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm cursor-pointer"
                  title="Выбрать из списка"
                >
                  📋
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Сетка расписания или серии занятий или список */}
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
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={goToLessonsList}
                  className="px-4 py-2 bg-gray-600 text-white font-medium rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 cursor-pointer"
                >
                  Перейти к списку
                </button>
                <button
                  type="button"
                  onClick={generateSchedule}
                  disabled={isPending}
                  className="px-4 py-2 bg-indigo-600 text-white font-medium rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isPending ? 'Обработка...' : 'Заполнить по шаблону'}
                </button>
              </div>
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
                              ? 'bg-gray-500 border-gray-600 text-white'
                              : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          {!slot.isSelected ? (
                            <button
                              onClick={() => openAuditoriumModal(dayIndex, slotIndex)}
                              className="w-full h-full flex items-center justify-center text-gray-400 hover:text-gray-500 cursor-pointer"
                            >
                              +
                            </button>
                          ) : (
                            <div className="h-full relative">
                              {/* Кнопка удаления поверх */}
                              <button
                                onClick={() => toggleSlot(dayIndex, slotIndex)}
                                className="absolute top-0 right-0 w-4 h-4 bg-red-500 hover:bg-red-600 text-white rounded-full text-xs flex items-center justify-center cursor-pointer z-10 transform translate-x-1 -translate-y-1"
                                style={{ fontSize: '8px', lineHeight: '1' }}
                              >
                                ✕
                              </button>
                              
                              {/* Основная область с названием аудитории */}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openAuditoriumModal(dayIndex, slotIndex)
                                }}
                                className="w-full h-full flex items-center justify-center bg-white text-gray-800 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer rounded border shadow-sm"
                                title={slot.auditoriya ? `Аудитория: ${slot.auditoriya}` : 'Выберите аудиторию'}
                              >
                                <span className="text-xs font-medium truncate px-1">
                                  {slot.auditoriya || 'Выбрать аудиторию'}
                                </span>
                              </button>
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
        ) : currentStep === 'series' ? (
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
                  className="px-3 py-1.5 bg-gray-600 text-white font-medium rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Дата
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        День недели
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Время
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Предмет
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Аудитория
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Преподаватели
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Неделя
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {seriesLessons.map((lesson, index) => (
                      <tr key={index}>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                          {lesson.date.toLocaleDateString('ru-RU', { 
                            day: '2-digit', 
                            month: '2-digit', 
                            year: 'numeric' 
                          })}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                          {DAYS[lesson.day]}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                          {lesson.startTime} - {lesson.endTime}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                          {formData.subject}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                          {lesson.auditoriya}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-500">
                          {lesson.prepods.join(', ')}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-500">
                          {lesson.weekNumbers[0]}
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
                <strong>Расписание на семестр:</strong> Создано расписание на {formData.weeks} недель семестра, начиная с 1 сентября. 
                Всего занятий: <strong>{seriesLessons.length}</strong>. Занятия отсортированы по датам. 
                В будущем для каждого занятия можно будет изменить аудиторию и преподавателей.
              </p>
            </div>
          </div>
        ) : currentStep === 'list' ? (
          // Список занятий для ручного редактирования
          <div className="bg-white rounded-lg shadow-md p-3">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-gray-900">
                Список занятий
              </h2>
              <div className="space-x-2">
                <button
                  onClick={() => setCurrentStep('template')}
                  className="px-3 py-1.5 bg-gray-500 text-white font-medium rounded-md hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm cursor-pointer"
                >
                  Назад к шаблону
                </button>
                <button
                  onClick={() => setIsAddLessonPickerOpen(true)}
                  className="px-3 py-1.5 bg-gray-600 text-white font-medium rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm cursor-pointer"
                >
                  Добавить занятие
                </button>
              </div>
            </div>

            {lessonRecords.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Начало
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Конец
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
                        Аудитория
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Действия
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {lessonRecords.map((lesson) => (
                      <tr key={lesson.id}>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {lesson.startTime}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                          {lesson.endTime}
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
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                          {lesson.auditoriya}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">
                          <div className="flex space-x-2">
                            <button
                              onClick={() => {
                                setEditingLesson(lesson)
                                setIsAddLessonPickerOpen(true)
                              }}
                              className="text-indigo-600 hover:text-indigo-900 text-sm cursor-pointer"
                            >
                              Изменить
                            </button>
                            <button
                              onClick={() => deleteLessonRecord(lesson.id)}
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
                <strong>Ручное управление:</strong> Здесь вы можете добавлять, редактировать и удалять отдельные занятия. 
                Каждая запись может иметь свое время, предмет, тип занятия, преподавателей и аудиторию.
              </p>
            </div>
          </div>
        ) : null}

        {/* SubjectPicker */}
        <SubjectPicker
          isOpen={isSubjectPickerOpen}
          onClose={() => setIsSubjectPickerOpen(false)}
          onSelect={(subject) => {
            selectSubject(subject);
            setIsSubjectPickerOpen(false);
          }}
        />

        {/* PrepodPicker */}
        <PrepodPicker
          isOpen={isPrepodPickerOpen}
          onClose={() => setIsPrepodPickerOpen(false)}
          onSelect={(prepod) => {
            // Добавляем сразу в список, если еще нет
            if (!formData.prepods.includes(prepod)) {
              setFormData(prev => ({
                ...prev,
                prepods: [...prev.prepods, prepod]
              }));
            }
            setIsPrepodPickerOpen(false);
          }}
        />

        {/* GroupPicker */}
        <GroupPicker
          isOpen={isGroupPickerOpen}
          onClose={() => setIsGroupPickerOpen(false)}
          onSelect={(group) => {
            // Добавляем сразу в список, если еще нет
            if (!formData.groups.includes(group)) {
              setFormData(prev => ({
                ...prev,
                groups: [...prev.groups, group]
              }));
            }
            setIsGroupPickerOpen(false);
          }}
        />

        {/* Модальное окно выбора факультета */}
        <FacultyPicker
          isOpen={isFacultyModalOpen}
          onClose={handleFacultyModalClose}
          onSelect={handleFacultySelect}
          selectedFacName={formData.facultet}
        />

        {/* Всплывающее уведомление в стиле облака мысли */}
        {showNotification && (
          <div className="fixed top-4 right-4 z-[9999] animate-bounce">
            <div className="relative bg-green-50 border-2 border-green-200 rounded-xl px-4 py-3 shadow-lg max-w-sm">
              {/* Хвостик облака */}
              <div className="absolute -bottom-2 left-6 w-4 h-4 bg-green-50 border-r-2 border-b-2 border-green-200 transform rotate-45"></div>
              
              {/* Содержимое */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="text-green-600 text-xl">✅</div>
                  <p className="text-green-800 font-medium text-sm">
                    {notificationMessage}
                  </p>
                </div>
                <button
                  onClick={() => setShowNotification(false)}
                  className="text-green-400 hover:text-green-600 font-bold text-lg leading-none"
                  style={{ fontSize: '16px', lineHeight: '1' }}
                >
                  ×
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Модальное окно добавления/редактирования занятия */}
      <AddLessonPicker
        isOpen={isAddLessonPickerOpen}
        onClose={() => {
          setIsAddLessonPickerOpen(false)
          setEditingLesson(null)
        }}
        onSubmit={handleAddLessonSubmit}
        editingLesson={editingLesson}
      />

      {/* Модальное окно выбора аудитории */}
      <RoomPicker
        isOpen={isAuditoriumModalOpen}
        onClose={handleAuditoriumModalClose}
        onSelect={handleAuditoriumSelect}
      />

      {/* Всплывающие уведомления об ошибках */}
      {validationState && !validationState.isValid && (
        <div className="fixed top-4 right-4 z-50 max-w-md">
          <div className="bg-red-50 border-2 border-red-200 rounded-xl px-4 py-3 shadow-lg">
            <div className="text-red-800">
              <h3 className="font-medium mb-2">Необходимо исправить ошибки:</h3>
              <ul className="list-disc list-inside space-y-1">
                {validationState.errors.map((error, index) => (
                  <li key={index} className="text-sm">{error}</li>
                ))}
              </ul>
            </div>
            <div className="absolute -bottom-2 right-6 w-4 h-4 bg-red-50 border-r-2 border-b-2 border-red-200 transform rotate-45"></div>
          </div>
        </div>
      )}

      {/* Всплывающие уведомления об операциях */}
      {operationMessage && (
        <div className="fixed top-4 right-4 z-50 max-w-md">
          <div className={`rounded-xl px-4 py-3 shadow-lg border-2 ${
            operationMessage.includes('Ошибка') || operationMessage.includes('исправьте')
              ? 'bg-red-50 border-red-200'
              : 'bg-green-50 border-green-200'
          }`}>
            <p className={`text-sm font-medium ${
              operationMessage.includes('Ошибка') || operationMessage.includes('исправьте')
                ? 'text-red-800'
                : 'text-green-800'
            }`}>
              {operationMessage}
            </p>
            <div className={`absolute -bottom-2 right-6 w-4 h-4 border-r-2 border-b-2 transform rotate-45 ${
              operationMessage.includes('Ошибка') || operationMessage.includes('исправьте')
                ? 'bg-red-50 border-red-200'
                : 'bg-green-50 border-green-200'
            }`}></div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function SchedulePage() {
  return <ScheduleContent />;
}
