'use client'

import { useState, useTransition } from 'react'
import { saveScheduleTemplate, validateScheduleData } from './actions'
import RoomPicker from '@/components/modals/RoomPicker'
import FacultyPicker from '@/components/modals/FacultyPicker'
import SubjectPicker from '@/components/modals/SubjectPicker'
import PrepodPicker from '@/components/modals/PrepodPicker'
import GroupPicker from '@/components/modals/GroupPicker'
import LessonPicker, { LessonData } from '@/components/modals/LessonPicker'
import InfoCloud, { ValidationErrorCloud, OperationMessageCloud } from '@/components/InfoCloud'
import LessonsTable, { LessonRecord } from './LessonsTable'
import ScheduleGrid, { ScheduleSlot, TimeSlot } from './ScheduleGrid'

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
  facultetId: number  // Добавляем ID факультета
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
  hoursData?: { // Информация о часах по всем типам
    lect: number;
    sem: number;
    lab: number;
    pract: number;
  };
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

interface BellSchedule {
  id: string
  name: string
  timeSlots: TimeSlot[]
}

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
  const [currentStep, setCurrentStep] = useState<'template' | 'list'>('template')
  
  // Состояние модального окна выбора аудитории
  const [isAuditoriumModalOpen, setIsAuditoriumModalOpen] = useState(false)
  const [modalContext, setModalContext] = useState<{ day: number; slot: number } | null>(null)
  
  // Состояние модального окна выбора факультета
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)
  
  const [formData, setFormData] = useState<ScheduleFormData>({
    facultet: 'Физический факультет',
    facultetId: 1, // ID по умолчанию для Физического факультета
    subject: '',
    lessonType: 'Лекция',
    hours: '',
    course: '1-ый',
    year: '2025-2026',
    semester: 'Осенний',
    weeks: 18, // По умолчанию 18 недель
    groups: [],
    auditoriya: '',
    prepods: [],
    hoursData: { lect: 0, sem: 0, lab: 0, pract: 0 }
  })

  const [isNotificationVisible, setIsNotificationVisible] = useState(false)
  const [notificationMessage, setNotificationMessage] = useState('')
  const [isSubjectPickerOpen, setIsSubjectPickerOpen] = useState(false)
  const [isPrepodPickerOpen, setIsPrepodPickerOpen] = useState(false)
  const [isGroupPickerOpen, setIsGroupPickerOpen] = useState(false)
  const [selectedBellSchedule, setSelectedBellSchedule] = useState<string>('standard')
  
  // Шаблонная неделя расписания
  const [weekTemplate, setWeekTemplate] = useState<ScheduleSlot[][]>(() => {
    return Array.from({ length: 6 }, (_, day) =>
      Array.from({ length: 6 }, (_, slot) => ({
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
  const showNotification = (message: string) => {
    setNotificationMessage(message)
    setIsNotificationVisible(true)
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
      facultet: faculty.Firm_Name,
      facultetId: faculty.Nfirm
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

  // Функция для получения часов по типу занятия
  const getHoursForLessonType = (lessonType: string, hoursData?: { lect: number; sem: number; lab: number; pract: number }): number => {
    if (!hoursData) return 0;
    
    switch (lessonType) {
      case 'Лекция':
        return hoursData.lect;
      case 'Семинар':
        return hoursData.sem;
      case 'Лабораторная работа':
        return hoursData.lab;
      case 'Практикум':
        return hoursData.pract;
      default:
        return 0;
    }
  };

  const selectSubject = (subject: string, hours?: { lect: number; sem: number; lab: number; pract: number }) => {
    const currentHours = hours ? getHoursForLessonType(formData.lessonType, hours) : 0;
    
    setFormData(prev => ({
      ...prev,
      subject: subject,
      hoursData: hours || { lect: 0, sem: 0, lab: 0, pract: 0 },
      hours: currentHours.toString()
    }))
    setIsSubjectPickerOpen(false)
    setValidationState(null)
    setOperationMessage('')
  }

  // Обновление часов при изменении типа занятия
  const updateHoursForLessonType = (field: keyof ScheduleFormData, value: any) => {
    if (field === 'lessonType') {
      const hours = getHoursForLessonType(value, formData.hoursData);
      setFormData(prev => ({
        ...prev,
        [field]: value,
        hours: hours.toString()
      }));
    } else {
      handleInputChange(field, value);
    }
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

      // Сохранение шаблона и переход к редактируемому списку
      const result = await saveScheduleTemplate(formData, selectedSlots)
      
      if (result.success) {
        setSeriesLessons(newSeries)
        // Конвертируем серии в редактируемые записи
        const records: LessonRecord[] = newSeries.map((lesson, index) => ({
          id: `${lesson.day}-${lesson.slot}-${index}`,
          date: lesson.date.toISOString().split('T')[0],
          startTime: lesson.startTime,
          endTime: lesson.endTime,
          subject: formData.subject,
          lessonType: formData.lessonType,
          prepods: lesson.prepods,
          auditoriya: lesson.auditoriya,
          groups: formData.groups
        }))
        setLessonRecords(records)
        setCurrentStep('list')
        setOperationMessage(`Создан шаблон расписания на ${formData.weeks} недель семестра. Показано ${newSeries.length} занятий для редактирования.`)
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
        date: lesson.date.toISOString().split('T')[0],
        startTime: lesson.startTime,
        endTime: lesson.endTime,
        subject: formData.subject,
        lessonType: formData.lessonType,
        prepods: lesson.prepods,
        auditoriya: lesson.auditoriya,
        groups: formData.groups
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
    showNotification('Занятие добавлено')
  }

  const handleAddLessonSubmit = (lessonData: LessonData) => {
    const record: Omit<LessonRecord, 'id'> = {
      date: lessonData.date,
      startTime: lessonData.startTime,
      endTime: lessonData.endTime,
      subject: lessonData.subject,
      lessonType: lessonData.lessonType,
      prepods: lessonData.prepods,
      auditoriya: lessonData.auditoriya,
      groups: lessonData.groups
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
    showNotification('Занятие обновлено')
  }

  const deleteLessonRecord = (id: string) => {
    setLessonRecords(prev => prev.filter(item => item.id !== id))
    showNotification('Занятие удалено')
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
                onChange={(e) => updateHoursForLessonType('lessonType', e.target.value)}
                className="w-full px-2 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer"
              >
                <option value="Лекция">
                  Лекция {formData.hoursData ? `(${formData.hoursData.lect}ч)` : ''}
                </option>
                <option value="Семинар">
                  Семинар {formData.hoursData ? `(${formData.hoursData.sem}ч)` : ''}
                </option>
                <option value="Лабораторная работа">
                  Лабораторная работа {formData.hoursData ? `(${formData.hoursData.lab}ч)` : ''}
                </option>
                <option value="Практикум">
                  Практикум {formData.hoursData ? `(${formData.hoursData.pract}ч)` : ''}
                </option>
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
                    <span className="text-sm text-gray-500">Группы (необязательно)</span>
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
                  {isPending ? 'Создание...' : 'Создать серию'}
                </button>
              </div>
            </div>
            
            <ScheduleGrid
              weekTemplate={weekTemplate}
              timeSlots={getCurrentTimeSlots()}
              onToggleSlot={toggleSlot}
              onOpenAuditoriumModal={openAuditoriumModal}
            />
          </div>
        ) : currentStep === 'list' ? (
          // Список занятий для редактирования
          <LessonsTable
            lessons={lessonRecords}
            onEdit={(lesson) => {
              setEditingLesson(lesson)
              setIsAddLessonPickerOpen(true)
            }}
            onDelete={deleteLessonRecord}
            onAdd={() => setIsAddLessonPickerOpen(true)}
            onBackToTemplate={() => setCurrentStep('template')}
          />
        ) : null}

        {/* SubjectPicker */}
        <SubjectPicker
          isOpen={isSubjectPickerOpen}
          onClose={() => setIsSubjectPickerOpen(false)}
          onSelect={(subject, hours) => {
            selectSubject(subject, hours);
          }}
          facultyId={formData.facultetId}
          course={formData.course}
          studyYear={formData.year}
          semester={formData.semester}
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
      </div>

      {/* Модальное окно добавления/редактирования занятия */}
      <LessonPicker
        isOpen={isAddLessonPickerOpen}
        onClose={() => {
          setIsAddLessonPickerOpen(false)
          setEditingLesson(null)
        }}
        onSubmit={handleAddLessonSubmit}
        onDelete={(lessonId: string) => {
          deleteLessonRecord(lessonId)
          setIsAddLessonPickerOpen(false)
          setEditingLesson(null)
        }}
        editingLesson={editingLesson}
        facultyId={formData.facultetId}
        course={formData.course}
        studyYear={formData.year}
        semester={formData.semester}
      />

      {/* Модальное окно выбора аудитории */}
      <RoomPicker
        isOpen={isAuditoriumModalOpen}
        onClose={handleAuditoriumModalClose}
        onSelect={handleAuditoriumSelect}
      />

      {/* Компоненты уведомлений */}
      <InfoCloud
        isVisible={isNotificationVisible}
        message={notificationMessage}
        type="success"
        onClose={() => setIsNotificationVisible(false)}
      />

      <ValidationErrorCloud
        isVisible={validationState !== null && !validationState.isValid}
        errors={validationState?.errors || []}
      />

      <OperationMessageCloud
        isVisible={!!operationMessage}
        message={operationMessage}
        onClose={() => setOperationMessage('')}
      />
    </div>
  )
}

export default function SchedulePage() {
  return <ScheduleContent />;
}
