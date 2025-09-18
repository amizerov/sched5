'use server'

import { redirect } from 'next/navigation'

export interface ScheduleData {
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

export interface SeriesLesson {
  day: number
  slot: number
  startTime: string
  endTime: string
  auditoriya: string
  prepods: string[]
  weekNumbers: number[]
}

export async function saveScheduleTemplate(scheduleData: ScheduleData, selectedSlots: any[]) {
  try {
    // Имитация сохранения в базу данных
    await new Promise(resolve => setTimeout(resolve, 1000))
    
    console.log('Сохранение шаблона расписания:', {
      scheduleData,
      selectedSlots
    })
    
    return { success: true, message: 'Шаблон расписания успешно сохранен' }
  } catch (error) {
    console.error('Ошибка сохранения шаблона:', error)
    return { success: false, message: 'Ошибка при сохранении шаблона расписания' }
  }
}

export async function createScheduleSeries(
  scheduleData: ScheduleData,
  seriesLessons: SeriesLesson[]
) {
  try {
    // Имитация создания серий в базе данных
    await new Promise(resolve => setTimeout(resolve, 1500))
    
    console.log('Создание серий занятий:', {
      scheduleData,
      seriesLessons,
      totalSeries: seriesLessons.length
    })
    
    // В реальном приложении здесь была бы работа с базой данных
    // Например, вставка данных в таблицу Timetable
    
    return { 
      success: true, 
      message: `Успешно создано ${seriesLessons.length} серий занятий`,
      seriesCount: seriesLessons.length
    }
  } catch (error) {
    console.error('Ошибка создания серий:', error)
    return { success: false, message: 'Ошибка при создании серий занятий' }
  }
}

export async function validateScheduleData(scheduleData: ScheduleData) {
  'use server'
  
  const errors: string[] = []
  
  if (!scheduleData.subject.trim()) {
    errors.push('Не выбран предмет')
  }
  
  if (!scheduleData.lessonType.trim()) {
    errors.push('Не выбран тип занятия')
  }
  
  if (!scheduleData.hours.trim() || parseInt(scheduleData.hours) <= 0) {
    errors.push('Неверно указано количество часов')
  }
  
  if (scheduleData.groups.length === 0) {
    errors.push('Не добавлены группы')
  }
  
  if (scheduleData.prepods.length === 0) {
    errors.push('Не добавлены преподаватели')
  }
  
  return {
    isValid: errors.length === 0,
    errors
  }
}