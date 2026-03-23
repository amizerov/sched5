'use server'

import { getDbPool } from '@/lib/db'
import type { LessonRecord } from '../new/LessonsTable'
import sql from 'mssql'

type Semestr = 1 | 2

export interface SeriesEditorData {
  series: {
    id: string
    name: string
    subject: string
    course: string
    year: string
    semester: string
    lessonType: string
    hours: string

    // Optional metadata for SeriesContext
    timetableId?: number | null
    educPlanId?: number | null
    typeBusinessId?: number | null
    kursNumber?: number | null
    academicYearStart?: number | null
    semestr?: Semestr | null
    subjectId?: number | null
    classTypeId?: number | null
    prepods?: string[]
    prepodIds?: number[]
  }
  lessons: LessonRecord[]
  loadError?: string | null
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

function classTypeLabel(classTypeId: number | null): string {
  switch (classTypeId) {
    case 1:
      return 'Лекция'
    case 2:
      return 'Семинар'
    case 3:
      return 'Лабораторная работа'
    case 4:
      return 'Практикум'
    case 5:
      return 'Зачет'
    case 6:
      return 'Экзамен'
    default:
      return ''
  }
}

function parseAcademicYearStart(value: string | null | undefined): number | null {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const m = raw.match(/^(\d{4})\s*-/)
  if (m) {
    const y = Number(m[1])
    return Number.isFinite(y) ? y : null
  }
  const y = Number.parseInt(raw, 10)
  return Number.isFinite(y) ? y : null
}

function semestrLabelFromPeriodName(periodName: string | null | undefined): string {
  const raw = String(periodName ?? '').toLowerCase()
  if (raw.includes('1') || raw.includes('перв') || raw.includes('осен')) return 'Осенний'
  if (raw.includes('2') || raw.includes('втор') || raw.includes('весен')) return 'Весенний'
  return ''
}

function parseSemestrFromPeriodName(periodName: string | null | undefined): Semestr | null {
  const raw = String(periodName ?? '').toLowerCase()
  if (raw.includes('1') || raw.includes('перв') || raw.includes('осен')) return 1
  if (raw.includes('2') || raw.includes('втор') || raw.includes('весен')) return 2
  return null
}

function courseLabelFromNumber(kursNumber: number | null): string {
  const k = kursNumber == null ? NaN : Number(kursNumber)
  if (!Number.isFinite(k) || k <= 0) return ''
  const map: Record<number, string> = { 1: '1-ый', 2: '2-ой', 3: '3-ий', 4: '4-ый', 5: '5-ый', 6: '6-ой' }
  return map[k] ?? `${k}-ый`
}

function getClassTypeId(lessonType: string): number | null {
  const raw = String(lessonType ?? '').trim()
  const n = Number.parseInt(raw, 10)
  if (Number.isFinite(n) && n > 0) return n
  switch (raw) {
    case 'Лекция':
      return 1
    case 'Семинар':
      return 2
    case 'Лабораторная работа':
      return 3
    case 'Практикум':
      return 4
    case 'Зачет':
      return 5
    case 'Экзамен':
      return 6
    default:
      return null
  }
}

function buildSeriesName(subject: string, lessonType: string, fallbackName: string): string {
  const cleanSubject = String(subject ?? '').trim()
  const cleanLessonType = String(lessonType ?? '').trim()
  const cleanFallback = String(fallbackName ?? '').trim()

  if (cleanSubject && cleanLessonType) return `${cleanSubject} - ${cleanLessonType}`
  if (cleanSubject) return cleanSubject
  return cleanFallback
}

function extractSubjectFromSeriesName(seriesName: string, lessonType: string): string {
  const cleanSeriesName = String(seriesName ?? '').trim()
  const cleanLessonType = String(lessonType ?? '').trim()

  if (!cleanSeriesName) return ''
  if (!cleanLessonType) return cleanSeriesName

  const suffix = ` - ${cleanLessonType}`
  if (cleanSeriesName.endsWith(suffix)) {
    return cleanSeriesName.slice(0, -suffix.length).trim()
  }

  return cleanSeriesName
}

function normalizeTeacherIds(values: Array<number | string> | null | undefined): number[] {
  return Array.from(
    new Set(
      (values ?? [])
        .map((value) => (typeof value === 'number' ? Math.trunc(value) : Number.parseInt(String(value), 10)))
        .filter((value) => Number.isFinite(value) && value > 0)
    )
  )
}

function buildTeacherIdMap(names: string[] | null | undefined, ids: Array<number | string> | null | undefined): Map<string, number> {
  const map = new Map<string, number>()
  const normalizedIds = normalizeTeacherIds(ids)

  ;(names ?? []).forEach((name, index) => {
    const key = String(name ?? '').trim()
    const id = normalizedIds[index]
    if (!key || !id) return
    map.set(key, id)
  })

  return map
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
          s.Name          AS series_name,
          s.Description   AS series_description,
          s.hoursLoad     AS hoursLoad,
          s.classType_id  AS classType_id,
          s.subject_id    AS subject_id,
          s.timetable_id  AS timetable_id,
          s.educplan_id   AS educplan_id,
          t.academic_year AS academic_year,
          t.period_name   AS period_name
        FROM ${MSU_SCHED}.Series s
        LEFT JOIN ${MSU_SCHED}.Timetable t ON t.id = s.timetable_id
        WHERE s.id = @series_id
        `
      )

    if (!seriesRes.recordset?.length) {
      return {
        series: {
          id: seriesId,
          name: '',
          subject: '',
          course: '',
          year: '',
          semester: '',
          lessonType: '',
          hours: ''
        },
        lessons: []
      }
    }

    const row: any = seriesRes.recordset[0]

    const classTypeId = row.classType_id == null ? null : Number(row.classType_id)
    const subjectId = row.subject_id == null ? null : Number(row.subject_id)
    const timetableId = row.timetable_id == null ? null : Number(row.timetable_id)
    const educPlanId = row.educplan_id == null ? null : Number(row.educplan_id)

    const academicYearRaw = row.academic_year == null ? '' : String(row.academic_year).trim()
    const yearStartFromTimetable = parseAcademicYearStart(academicYearRaw)
    const academicYearStart = yearStartFromTimetable
    const yearStr = academicYearRaw || (academicYearStart ? `${academicYearStart}-${academicYearStart + 1}` : '')

    const semesterLabel = semestrLabelFromPeriodName(row.period_name)
    const semestr = parseSemestrFromPeriodName(row.period_name)
  const lessonTypeLabel = classTypeLabel(classTypeId) || ''
    const seriesName = String(row.series_name ?? '').trim()
  const subjectName = extractSubjectFromSeriesName(seriesName, lessonTypeLabel)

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

    const lessonTeacherRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
        IF OBJECT_ID(N'${MSU_SCHED}.v_Schedule_Prepod', N'U') IS NOT NULL
           AND OBJECT_ID(N'${MSU_SCHED}.Prepod', N'U') IS NOT NULL
        BEGIN
          SELECT
            sp.schedule_id AS schedule_id,
            p.id           AS prepod_id,
            p.Name         AS prepod_name
          FROM ${MSU_SCHED}.v_Schedule_Prepod sp
          JOIN ${MSU_SCHED}.Prepod p ON p.id = sp.prepod_id
          WHERE sp.schedule_id IN (
            SELECT sc.id
            FROM ${MSU_SCHED}.Schedule sc
            WHERE sc.series_id = @series_id
          )
        END
        ELSE
        BEGIN
          SELECT
            CAST(NULL AS INT) AS schedule_id,
            CAST(NULL AS INT) AS prepod_id,
            CAST(NULL AS NVARCHAR(200)) AS prepod_name
          WHERE 1 = 0
        END
        `
      )

    const seriesTeacherRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
        IF OBJECT_ID(N'${MSU_SCHED}.v_Prepod_Series', N'U') IS NOT NULL
           AND OBJECT_ID(N'${MSU_SCHED}.Prepod', N'U') IS NOT NULL
        BEGIN
          SELECT
            ps.prepod_id AS prepod_id,
            p.Name       AS prepod_name
          FROM ${MSU_SCHED}.v_Prepod_Series ps
          JOIN ${MSU_SCHED}.Prepod p ON p.id = ps.prepod_id
          WHERE ps.series_id = @series_id
          ORDER BY p.Name
        END
        ELSE
        BEGIN
          SELECT
            CAST(NULL AS INT) AS prepod_id,
            CAST(NULL AS NVARCHAR(200)) AS prepod_name
          WHERE 1 = 0
        END
        `
      )

    const prepodsBySchedule = new Map<string, string[]>()
    for (const row of lessonTeacherRes.recordset || []) {
      const scheduleId = row?.schedule_id == null ? '' : String(row.schedule_id)
      const prepodName = typeof row?.prepod_name === 'string' ? row.prepod_name.trim() : ''
      if (!scheduleId || !prepodName) continue
      const current = prepodsBySchedule.get(scheduleId) ?? []
      current.push(prepodName)
      prepodsBySchedule.set(scheduleId, current)
    }

    const seriesPrepods: Array<{ id: number; name: string }> = (seriesTeacherRes.recordset || [])
      .map((teacher: any) => ({
        id: teacher?.prepod_id == null ? null : Number(teacher.prepod_id),
        name: typeof teacher?.prepod_name === 'string' ? teacher.prepod_name.trim() : ''
      }))
      .filter((teacher: { id: number | null; name: string }): teacher is { id: number; name: string } => Boolean(teacher.id && teacher.name))

    const lessons: LessonRecord[] = (lessonsRes.recordset || []).map((r: any) => ({
      id: String(r.id),
      date: toIsoDate(r.startDt),
      startTime: toHHmm(r.startDt),
      endTime: toHHmm(r.endDt),
      subject: subjectName,
      lessonType: classTypeLabel(r.classType_id == null ? classTypeId : Number(r.classType_id)),
      prepods: prepodsBySchedule.get(String(r.id)) ?? [],
      auditoriya: r.room_id == null ? '' : `Ауд. #${r.room_id}`,
      groups: []
    }))

    return {
      series: {
        id: String(row.series_id),
        name: seriesName,
        subject: subjectName,
        course: '',
        year: yearStr,
        semester: semesterLabel,
        lessonType: lessonTypeLabel,
        hours: String(row.hoursLoad ?? ''),

        timetableId: Number.isFinite(timetableId as number) ? (timetableId as number) : null,
        educPlanId: Number.isFinite(educPlanId as number) ? (educPlanId as number) : null,
        typeBusinessId: null,
        kursNumber: null,
        academicYearStart,
        semestr,
        subjectId: Number.isFinite(subjectId as number) ? (subjectId as number) : null,
        classTypeId: Number.isFinite(classTypeId as number) ? (classTypeId as number) : null,
        prepods: seriesPrepods.map((teacher) => teacher.name),
        prepodIds: seriesPrepods.map((teacher) => teacher.id)
      },
      lessons,
      loadError: null
    }
  } catch (error) {
    console.error('loadSeriesForEdit DB error:', error)
    return {
      series: {
        id: seriesId,
        name: '',
        subject: '',
        course: '',
        year: '',
        semester: '',
        lessonType: '',
        hours: '',
        timetableId: null,
        educPlanId: null,
        typeBusinessId: null,
        kursNumber: null,
        academicYearStart: null,
        semestr: null,
        subjectId: null,
        classTypeId: null,
        prepods: [],
        prepodIds: []
      },
      lessons: [],
      loadError: error instanceof Error ? error.message : 'Не удалось загрузить серию из базы данных'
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
    const classTypeId = getClassTypeId(data.series.lessonType)
    const nextSeriesName = buildSeriesName(data.series.subject, data.series.lessonType, data.series.name)
    const normalizedSeriesTeacherIds = normalizeTeacherIds(data.series.prepodIds)
    const mainSeriesTeacherId = normalizedSeriesTeacherIds[0] ?? null
    const teacherIdMap = buildTeacherIdMap(data.series.prepods, data.series.prepodIds)
    await tx
      .request()
      .input('id', sql.Int, idNum)
      .input('Name', sql.NVarChar(200), nextSeriesName)
      .input('hoursLoad', sql.Int, Number.parseInt(data.series.hours || '0', 10) || 0)
      .input('classType_id', sql.Int, classTypeId)
      .input('subject_id', sql.Int, data.series.subjectId ?? null)
      .input('prepod_id', sql.Int, mainSeriesTeacherId)
      .query(
        `
        UPDATE ${MSU_SCHED}.Series
        SET Name = @Name,
            hoursLoad = @hoursLoad,
            classType_id = COALESCE(@classType_id, classType_id),
            subject_id = COALESCE(@subject_id, subject_id),
            prepod_id = @prepod_id
        WHERE id = @id
        `
      )

    await tx.request().input('series_id', sql.Int, idNum).query(`
      IF OBJECT_ID(N'${MSU_SCHED}.v_Prepod_Series', N'U') IS NOT NULL
      BEGIN
        DELETE FROM ${MSU_SCHED}.v_Prepod_Series
        WHERE series_id = @series_id;
      END
    `)

    if (normalizedSeriesTeacherIds.length) {
      const seriesTeacherValuesSql = normalizedSeriesTeacherIds.map((id) => `(${id})`).join(',')
      await tx.request().input('series_id', sql.Int, idNum).query(`
        IF OBJECT_ID(N'${MSU_SCHED}.v_Prepod_Series', N'U') IS NOT NULL
        BEGIN
          INSERT INTO ${MSU_SCHED}.v_Prepod_Series (series_id, prepod_id)
          SELECT @series_id, v.prepod_id
          FROM (VALUES ${seriesTeacherValuesSql}) AS v(prepod_id);
        END
      `)
    }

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
      const lessonTeacherIds = normalizeTeacherIds(
        (lesson.prepods || []).map((teacherName) => teacherIdMap.get(String(teacherName).trim()) ?? NaN)
      )
      const mainLessonTeacherId = lessonTeacherIds[0] ?? mainSeriesTeacherId

      if (isExisting) {
        await tx
          .request()
          .input('id', sql.Int, lessonIdNum)
          .input('startDt', sql.DateTime, startDt)
          .input('endDt', sql.DateTime, endDt)
          .input('classType_id', sql.Int, classTypeId)
          .input('prepod_id', sql.Int, mainLessonTeacherId)
          .query(
            `
            UPDATE ${MSU_SCHED}.Schedule
            SET startDt = @startDt,
                endDt = @endDt,
                classType_id = COALESCE(@classType_id, classType_id),
                prepod_id = @prepod_id
            WHERE id = @id
            `
          )

        await tx.request().input('schedule_id', sql.Int, lessonIdNum).query(`
          IF OBJECT_ID(N'${MSU_SCHED}.v_Schedule_Prepod', N'U') IS NOT NULL
          BEGIN
            DELETE FROM ${MSU_SCHED}.v_Schedule_Prepod
            WHERE schedule_id = @schedule_id;
          END
        `)

        if (lessonTeacherIds.length) {
          const lessonTeacherValuesSql = lessonTeacherIds.map((id) => `(${id})`).join(',')
          await tx.request().input('schedule_id', sql.Int, lessonIdNum).query(`
            IF OBJECT_ID(N'${MSU_SCHED}.v_Schedule_Prepod', N'U') IS NOT NULL
            BEGIN
              INSERT INTO ${MSU_SCHED}.v_Schedule_Prepod (schedule_id, prepod_id)
              SELECT @schedule_id, v.prepod_id
              FROM (VALUES ${lessonTeacherValuesSql}) AS v(prepod_id);
            END
          `)
        }
      } else {
        // Вставка новой записи: минимально обязательные поля
        // prepod_id/room_id/paraNum пока не вычисляем из UI (нет id)
        const insertRes = await tx
          .request()
          .input('series_id', sql.Int, idNum)
          .input('prepod_id', sql.Int, mainLessonTeacherId)
          .input('classType_id', sql.Int, classTypeId)
          .input('room_id', sql.Int, null)
          .input('paraNum', sql.Int, null)
          .input('startDt', sql.DateTime, startDt)
          .input('endDt', sql.DateTime, endDt)
          .query(
            `
            INSERT INTO ${MSU_SCHED}.Schedule (series_id, prepod_id, classType_id, room_id, paraNum, startDt, endDt)
            OUTPUT INSERTED.id AS id
            VALUES (@series_id, @prepod_id, COALESCE(@classType_id, 1), @room_id, @paraNum, @startDt, @endDt)
            `
          )

        const insertedScheduleId = Number(insertRes.recordset?.[0]?.id)
        if (Number.isFinite(insertedScheduleId) && lessonTeacherIds.length) {
          const lessonTeacherValuesSql = lessonTeacherIds.map((id) => `(${id})`).join(',')
          await tx.request().input('schedule_id', sql.Int, insertedScheduleId).query(`
            IF OBJECT_ID(N'${MSU_SCHED}.v_Schedule_Prepod', N'U') IS NOT NULL
            BEGIN
              INSERT INTO ${MSU_SCHED}.v_Schedule_Prepod (schedule_id, prepod_id)
              SELECT @schedule_id, v.prepod_id
              FROM (VALUES ${lessonTeacherValuesSql}) AS v(prepod_id);
            END
          `)
        }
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
