'use server'

import { getDbPool } from '@/lib/db';
import sql from 'mssql';

export type TermDatesResult =
  |
    {
      success: true
      planId: number
      yearStudy: number
      term: number
      course: number | null
      durationWeeks: number | null
      startDate: string
      endDate: string
    }
  |
    {
      success: false
      message: string
    }

function toIsoDate(value: unknown): string | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString().slice(0, 10)
}

/**
 * Получает даты начала/окончания терма по учебному плану.
 * Обёртка над dbo.am_GetTermDates.
 */
export async function getTermDates(args: {
  planId: number
  yearStudy: number
  term: number
}): Promise<TermDatesResult> {
  try {
    const planId = Number(args.planId)
    const yearStudy = Number(args.yearStudy)
    const term = Number(args.term)

    if (!Number.isFinite(planId) || planId <= 0) {
      return { success: false, message: 'Некорректный PlanID' }
    }
    if (!Number.isFinite(yearStudy) || yearStudy < 1900 || yearStudy > 2200) {
      return { success: false, message: 'Некорректный Year_Study' }
    }
    if (!Number.isFinite(term) || term <= 0 || term > 20) {
      return { success: false, message: 'Некорректный Term' }
    }

    const pool = await getDbPool()
    const req = pool.request()
    req.input('PlanID', sql.Int, planId)
    req.input('Year_Study', sql.Int, yearStudy)
    req.input('Term', sql.Int, term)

    const res = await req.execute('dbo.am_GetTermDates')
    const row = res.recordset?.[0]
    if (!row) {
      return { success: false, message: 'Процедура не вернула данных' }
    }

    const startDate = toIsoDate(row.StartDate)
    const endDate = toIsoDate(row.EndDate)
    if (!startDate || !endDate) {
      return { success: false, message: 'Не удалось распарсить даты терма' }
    }

    return {
      success: true,
      planId,
      yearStudy,
      term,
      course: row.Course != null ? Number(row.Course) : null,
      durationWeeks: row.DurationWeeks != null ? Number(row.DurationWeeks) : null,
      startDate,
      endDate
    }
  } catch (error) {
    console.error('[getTermDates] error:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Неизвестная ошибка'
    }
  }
}

export interface SeriesData {
  facultet: string
  facultetId: number
  educPlanId?: number | null
  subject: string
  subjectId?: number  // Добавляем ID предмета
  lessonType: string
  hours: string
  course: string
  year: string
  semester: string
  weeks: number
  groups: string[]
  auditoriya: string
  prepods: string[]
  prepodIds?: number[]  // Добавляем ID преподавателей
  typeBusiness: number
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

/**
 * Получить ID типа занятия по названию
 */
function getClassTypeId(lessonType: string): number {
  switch (lessonType) {
    case 'Лекция':
      return 1;
    case 'Семинар':
      return 2;
    case 'Лабораторная работа':
      return 3;
    case 'Практикум':
      return 4;
    case 'Зачет':
      return 5;
    case 'Экзамен':
      return 6;
    default:
      return 1; // По умолчанию лекция
  }
}

function parseKursValue(value: unknown): number {
  if (typeof value === 'number') {
    if (Number.isFinite(value) && value > 0) return Math.trunc(value)
  }
  const raw = String(value ?? '').trim()
  const n = Number.parseInt(raw, 10)
  if (Number.isFinite(n) && n > 0) return n
  const m = raw.match(/\d+/)
  const n2 = m ? Number.parseInt(m[0], 10) : NaN
  return Number.isFinite(n2) && n2 > 0 ? n2 : 1
}

/**
 * Сохраняет серию занятий в базу данных (таблицы Series и Schedule)
 */
export async function saveSeriesToDatabase(
  seriesData: SeriesData,
  lessons: LessonRecord[]
): Promise<{ success: boolean; message: string; seriesId?: number }> {
  try {
    const pool = await getDbPool();
    
    // Начинаем транзакцию
    const transaction = pool.transaction();
    await transaction.begin();

    try {
      // 1. Сохраняем серию в таблицу Series
      const seriesRequest = transaction.request();
      
      // Извлекаем год из строки "2025-2026" -> 2025
      const educYear = parseInt(seriesData.year.split('-')[0]);
      
      // Определяем ID типа занятия
      const classTypeId = getClassTypeId(seriesData.lessonType);
      
      // Получаем ID главного преподавателя (берем первого)
      let mainPrepodId: number | null = null;
      if (seriesData.prepodIds && seriesData.prepodIds.length > 0) {
        mainPrepodId = seriesData.prepodIds[0];
      } 
      
      seriesRequest.input('Name', sql.NVarChar(200), `${seriesData.subject} - ${seriesData.lessonType}`);
      seriesRequest.input('TypeBusiness', sql.Int, seriesData.typeBusiness); // 1-бакалавр, 2-магистр, 3-специалист
      const kursNumber = parseKursValue(seriesData.course)
      seriesRequest.input('Kurs', sql.Int, kursNumber);
      seriesRequest.input('Educ_Year', sql.Int, educYear); // 2025
      seriesRequest.input('subject_id', sql.Int, seriesData.subjectId || null); // ID предмета из SubjectPicker
      seriesRequest.input('prepod_id', sql.Int, mainPrepodId); // ID главного преподавателя серии
      seriesRequest.input('classType_id', sql.Int, classTypeId); // ID типа занятия
      seriesRequest.input('hoursLoad', sql.Int, parseInt(seriesData.hours) || 0);
      
      const seriesResult = await seriesRequest.query(`
        msu_sched..SaveSeriesTemplate 
          @Name, @TypeBusiness, @Kurs, @Educ_Year, 
          @subject_id, @prepod_id, @classType_id, @hoursLoad
      `);

      const seriesId = seriesResult.recordset[0].series_id;
      console.log('Серия создана с ID:', seriesId);

      // 1.1. Привязываем учебный план к серии (Series.educplan_id)
      const educPlanId = seriesData.educPlanId == null ? null : Number(seriesData.educPlanId)
      if (educPlanId != null && Number.isFinite(educPlanId) && educPlanId > 0) {
        const linkReq = transaction.request()
        linkReq.input('series_id', sql.Int, seriesId)
        linkReq.input('educplan_id', sql.Int, educPlanId)
        await linkReq.query(`
          UPDATE msu_sched.dbo.Series
          SET educplan_id = @educplan_id
          WHERE id = @series_id
        `)
      }

      // 2. Сохраняем занятия в таблицу Schedule (связанную с Series через series_id)
      for (let i = 0; i < lessons.length; i++) {
        const lesson = lessons[i];
        
        // Определяем ID преподавателя для этого занятия
        let lessonPrepodId = mainPrepodId; // По умолчанию главный преподаватель серии
        if (lesson.prepods.length > 0) {
          // Если для занятия указан конкретный преподаватель, пытаемся найти его ID
          if (seriesData.prepodIds) {
            // Находим индекс преподавателя в списке
            const prepodIndex = seriesData.prepods.findIndex(p => p === lesson.prepods[0]);
            if (prepodIndex >= 0 && seriesData.prepodIds[prepodIndex]) {
              lessonPrepodId = seriesData.prepodIds[prepodIndex];
            }
          }
        }
        
        const seriesRequest = transaction.request();
        seriesRequest.input('series_id', sql.Int, seriesId);
        seriesRequest.input('prepod_id', sql.Int, lessonPrepodId);
        seriesRequest.input('classType_id', sql.Int, classTypeId); // Используем тот же тип занятия
        seriesRequest.input('room_id', sql.Int, 1); // TODO: Получить ID аудитории по названию
        seriesRequest.input('paraNum', sql.Int, i + 1); // Номер пары
        seriesRequest.input('startDt', sql.DateTime, new Date(`${lesson.date}T${lesson.startTime}`));
        seriesRequest.input('endDt', sql.DateTime, new Date(`${lesson.date}T${lesson.endTime}`));

        await seriesRequest.query(`
          INSERT INTO Schedule (series_id, prepod_id, classType_id, room_id, paraNum, startDt, endDt)
          VALUES (@series_id, @prepod_id, @classType_id, @room_id, @paraNum, @startDt, @endDt)
        `);
      }

      // Подтверждаем транзакцию
      await transaction.commit();

      return {
        success: true,
        message: `Серия "${seriesData.subject} - ${seriesData.lessonType}" успешно сохранена с ID ${seriesId}. Создано ${lessons.length} занятий.`,
        seriesId: seriesId
      };

    } catch (error) {
      // Откатываем транзакцию при ошибке
      await transaction.rollback();
      throw error;
    }

  } catch (error) {
    console.error('Ошибка сохранения серии:', error);
    return {
      success: false,
      message: `Ошибка сохранения серии: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}`
    };
  }
}

export async function saveScheduleTemplate(scheduleData: SeriesData, selectedSlots: any[]) {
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
  scheduleData: SeriesData,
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

export async function validateScheduleData(scheduleData: SeriesData) {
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
  
  if (scheduleData.prepods.length === 0) {
    errors.push('Не добавлены преподаватели')
  }
  
  return {
    isValid: errors.length === 0,
    errors
  }
}