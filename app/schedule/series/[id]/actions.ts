'use server'

import { getDbPool } from '@/lib/db'
import type { LessonRecord } from '../new/LessonsTable'
import sql from 'mssql'

export interface SeriesEditorData {
  series: {
    id: string
    subject: string
    course: string
    year: string
    lessonType: string
    hours: string
  }
  lessons: LessonRecord[]
}

const MSU_SCHED = 'msu_sched.dbo'

function parseId(value: string): number {
  const n = Number.parseInt(value, 10)
  return Number.isFinite(n) ? n : NaN
}

function toDateTime(date: string, time: string): Date {
  // ожидаем date: YYYY-MM-DD, time: HH:mm
  return new Date(`${date}T${time}:00`)
}

function toIsoDate(dateValue: any): string {
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().split('T')[0]
}

function toHHmm(dateValue: any): string {
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue)
  if (Number.isNaN(d.getTime())) return ''
  return d.toTimeString().slice(0, 5)
}

export async function loadSeriesForEdit(seriesId: string): Promise<SeriesEditorData> {
  try {
    const idNum = parseId(seriesId)
    if (!Number.isFinite(idNum)) {
      throw new Error('Invalid series id')
    }
    const pool = await getDbPool()

    const seriesRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
        SELECT TOP 1
          s.id            AS series_id,
          s.Name          AS Name,
          s.hoursLoad     AS hoursLoad,
          s.classType_id  AS classType_id,
          t.academic_year AS academic_year
        FROM ${MSU_SCHED}.Series s
        LEFT JOIN ${MSU_SCHED}.Timetable t ON t.id = s.timetable_id
        WHERE s.id = @series_id
        `
      )

    if (!seriesRes.recordset?.length) {
      return {
        series: {
          id: seriesId,
          subject: '',
          course: '',
          year: '',
          lessonType: '',
          hours: ''
        },
        lessons: []
      }
    }

    const row: any = seriesRes.recordset[0]

    const lessonsRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
        SELECT id, startDt, endDt, paraNum, room_id, prepod_id, classType_id
        FROM ${MSU_SCHED}.Schedule
        WHERE series_id = @series_id
        ORDER BY startDt
        `
      )

    const lessons: LessonRecord[] = (lessonsRes.recordset || []).map((r: any) => ({
      id: String(r.id),
      date: toIsoDate(r.startDt),
      startTime: toHHmm(r.startDt),
      endTime: toHHmm(r.endDt),
      subject: row.Name || '',
      lessonType: String(row.classType_id ?? ''),
      prepods: [],
      auditoriya: '',
      groups: []
    }))

    const academicYear = row.academic_year ? Number(row.academic_year) : null
    const yearStr = academicYear ? `${academicYear}-${academicYear + 1}` : ''

    return {
      series: {
        id: String(row.series_id),
        subject: String(row.Name ?? ''),
        course: '',
        year: yearStr,
        lessonType: String(row.classType_id ?? ''),
        hours: String(row.hoursLoad ?? '')
      },
      lessons
    }
  } catch (error) {
    console.error('loadSeriesForEdit DB error:', error)
    // Fallback (офлайн / нет доступа к БД)
    return {
      series: {
        id: seriesId,
        subject: 'Серия (offline)',
        course: '1-ый',
        year: '2025-2026',
        lessonType: 'Лекция',
        hours: '0'
      },
      lessons: []
    }
  }
}

export async function saveSeriesEdits(seriesId: string, data: SeriesEditorData) {
  const idNum = parseId(seriesId)
  if (!Number.isFinite(idNum)) {
    return { success: false, message: 'Некорректный ID серии' }
  }

  const pool = await getDbPool()
  const tx = pool.transaction()
  await tx.begin()

  try {
    // 1) Обновляем Series (минимально: Name, hoursLoad, classType_id)
    await tx
      .request()
      .input('id', sql.Int, idNum)
      .input('Name', sql.NVarChar(200), data.series.subject ?? '')
      .input('hoursLoad', sql.Int, Number.parseInt(data.series.hours || '0', 10) || 0)
      .input('classType_id', sql.Int, Number.parseInt(data.series.lessonType || '0', 10) || null)
      .query(
        `
        UPDATE ${MSU_SCHED}.Series
        SET Name = @Name,
            hoursLoad = @hoursLoad,
            classType_id = COALESCE(@classType_id, classType_id)
        WHERE id = @id
        `
      )

    // 2) Синхронизируем Schedule: delete missing, update existing, insert new
    const existingRes = await tx
      .request()
      .input('series_id', sql.Int, idNum)
      .query(`SELECT id FROM ${MSU_SCHED}.Schedule WHERE series_id = @series_id`)

    const existingIds = new Set<number>((existingRes.recordset || []).map((r: any) => Number(r.id)))
    const incomingExistingIds = new Set<number>()

    for (const lesson of data.lessons || []) {
      const lessonIdNum = Number.parseInt(String(lesson.id), 10)
      const isExisting = Number.isFinite(lessonIdNum) && existingIds.has(lessonIdNum)
      if (isExisting) incomingExistingIds.add(lessonIdNum)

      const startDt = toDateTime(lesson.date, lesson.startTime)
      const endDt = toDateTime(lesson.date, lesson.endTime)

      if (isExisting) {
        await tx
          .request()
          .input('id', sql.Int, lessonIdNum)
          .input('startDt', sql.DateTime, startDt)
          .input('endDt', sql.DateTime, endDt)
          .query(
            `
            UPDATE ${MSU_SCHED}.Schedule
            SET startDt = @startDt,
                endDt = @endDt
            WHERE id = @id
            `
          )
      } else {
        // Вставка новой записи: минимально обязательные поля
        // prepod_id/room_id/paraNum пока не вычисляем из UI (нет id)
        await tx
          .request()
          .input('series_id', sql.Int, idNum)
          .input('prepod_id', sql.Int, null)
          .input('classType_id', sql.Int, Number.parseInt(data.series.lessonType || '0', 10) || null)
          .input('room_id', sql.Int, null)
          .input('paraNum', sql.Int, null)
          .input('startDt', sql.DateTime, startDt)
          .input('endDt', sql.DateTime, endDt)
          .query(
            `
            INSERT INTO ${MSU_SCHED}.Schedule (series_id, prepod_id, classType_id, room_id, paraNum, startDt, endDt)
            VALUES (@series_id, @prepod_id, COALESCE(@classType_id, 1), @room_id, @paraNum, @startDt, @endDt)
            `
          )
      }
    }

    // Удаляем записи, которых больше нет в списке
    for (const existingId of existingIds) {
      if (!incomingExistingIds.has(existingId)) {
        await tx.request().input('id', sql.Int, existingId).query(`DELETE FROM ${MSU_SCHED}.Schedule WHERE id = @id`)
      }
    }

    await tx.commit()
    return { success: true, message: 'Серия сохранена' }
  } catch (error) {
    await tx.rollback()
    console.error('saveSeriesEdits error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Ошибка сохранения серии' }
  }
}
