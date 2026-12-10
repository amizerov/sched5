'use server'

import sql from 'mssql'

import { authorize } from '@/lib/auth/authorization'
import { getMsuSchedDbPool, getSchedTmpDbPool } from '@/lib/db'
import mysql from '@/lib/mysql'
import { occupancyDayOfWeek, occupancyWeekNumber, occupancyWeekStart } from '@/lib/room-occupancy-period'

export type SeriesRoomOccupancyPool = {
  id: number
  name: string
  academicYear: number
  semester: number
  dateFrom: string
  dateTo: string
  status: number
}

export type SeriesRoomOccupancyOptionsResult =
  | {
      success: true
      migrationInstalled: boolean
      academicYear: number
      semester: number
      occurrenceCount: number
      isSingleOccurrence: boolean
      pools: SeriesRoomOccupancyPool[]
      syncedPoolIds: number[]
    }
  | { success: false; message: string }

export type SeriesRoomOccupancyActionResult =
  | { success: true; message: string }
  | { success: false; message: string }

type SourceContext = {
  seriesId: number
  academicYear: number
  semester: number
  facultyId: number
  course: number | null
  bellSchemaId: number
  subjectId: number
  subjectText: string
}

type SourceOccurrence = {
  id: number
  date: string
  startTime: string
  endTime: string
  pairNo: number | null
  roomId: number
  roomText: string
  classTypeId: number | null
  classTypeText: string
  teacherId: number | null
  teacherText: string
  groups: Array<{ id: number; name: string; studentsCount: number | null }>
}

function positiveInteger(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

function isoDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'), String(value.getDate()).padStart(2, '0')].join('-')
  }
  const match = String(value ?? '').match(/^(\d{4}-\d{2}-\d{2})/)
  return match?.[1] ?? ''
}

function hhmm(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
  }
  const match = String(value ?? '').match(/(?:T|\s)?(\d{2}:\d{2})/)
  return match?.[1] ?? ''
}

function parsePeriod(academicYearValue: unknown, periodNameValue: unknown): { academicYear: number; semester: number } {
  const yearMatch = String(academicYearValue ?? '').trim().match(/^(\d{4})-\d{4}$/)
  const academicYear = yearMatch ? Number(yearMatch[1]) : NaN
  const periodName = String(periodNameValue ?? '').trim()
  if (!Number.isInteger(academicYear) || (periodName !== '1' && periodName !== '2')) {
    throw new Error('В расписании не указан корректный учебный год или семестр (period_name должен быть «1» или «2»).')
  }
  return { academicYear, semester: Number(periodName) }
}

async function authorizeSeries(seriesId: number) {
  await authorize({ permission: 'schedule.edit', resource: { type: 'series', id: seriesId } })
}

async function loadSourceContext(seriesId: number): Promise<SourceContext> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('series_id', sql.Int, seriesId)
    .query(`
      SELECT TOP (1)
        series_item.id AS series_id,
        timetable.academic_year,
        timetable.period_name,
        faculty.NFirm AS faculty_id,
        series_item.kurs,
        series_item.bellSchema_id,
        series_item.subject_id,
        subject_item.[Name] AS subject_name
      FROM dbo.Series AS series_item
      INNER JOIN dbo.Timetable AS timetable ON timetable.id = series_item.timetable_id
      INNER JOIN dbo.Facultet AS faculty ON faculty.id = timetable.facultet_id
      INNER JOIN dbo.Subject AS subject_item ON subject_item.id = series_item.subject_id
      WHERE series_item.id = @series_id;
    `)
  const row = result.recordset[0]
  if (!row) throw new Error('Занятие не найдено.')
  const period = parsePeriod(row.academic_year, row.period_name)
  const facultyId = positiveInteger(row.faculty_id)
  const bellSchemaId = positiveInteger(row.bellSchema_id)
  const subjectId = positiveInteger(row.subject_id)
  if (!facultyId || !bellSchemaId || !subjectId) {
    throw new Error('Для занятия не удалось определить факультет, дисциплину или схему звонков.')
  }
  return {
    seriesId,
    ...period,
    facultyId,
    course: positiveInteger(row.kurs),
    bellSchemaId,
    subjectId,
    subjectText: String(row.subject_name ?? '').trim() || 'Занятие'
  }
}

async function loadSourceOccurrences(seriesId: number): Promise<SourceOccurrence[]> {
  const pool = await getMsuSchedDbPool()
  const [occurrencesResult, teachersResult, groupsResult] = await Promise.all([
    pool.request().input('series_id', sql.Int, seriesId).query(`
      SELECT
        schedule_item.id,
        schedule_item.startDt,
        schedule_item.endDt,
        schedule_item.paraNum,
        schedule_item.room_id,
        schedule_item.room_name,
        schedule_item.classType_id,
        class_type.[Name] AS class_type_name,
        schedule_item.prepod_id,
        prepod.[Name] AS prepod_name
      FROM dbo.Schedule AS schedule_item
      LEFT JOIN dbo.ClassType AS class_type ON class_type.id = schedule_item.classType_id
      LEFT JOIN dbo.Prepod AS prepod ON prepod.id = schedule_item.prepod_id
      WHERE schedule_item.series_id = @series_id
        AND ISNULL(schedule_item.is_cancelled, 0) = 0
        AND schedule_item.endDt > schedule_item.startDt
      ORDER BY schedule_item.startDt, schedule_item.id;
    `),
    pool.request().input('series_id', sql.Int, seriesId).query(`
      SELECT link.schedule_id, prepod.id, prepod.[Name]
      FROM dbo.x_Schedule_Prepod AS link
      INNER JOIN dbo.Schedule AS schedule_item ON schedule_item.id = link.schedule_id
      INNER JOIN dbo.Prepod AS prepod ON prepod.id = link.prepod_id
      WHERE schedule_item.series_id = @series_id
        AND ISNULL(schedule_item.is_cancelled, 0) = 0
      ORDER BY link.schedule_id, prepod.[Name], prepod.id;
    `),
    pool.request().input('series_id', sql.Int, seriesId).query(`
      SELECT
        link.schedule_id,
        audience.id,
        COALESCE(NULLIF(LTRIM(RTRIM(audience.[Name])), N''), NULLIF(LTRIM(RTRIM(audience.ShortName)), N''), N'Состав #' + CONVERT(NVARCHAR(20), audience.id)) AS group_name,
        CASE
          WHEN audience.AudienceType = N'stream' THEN COALESCE(stream_groups.expected_count, audience.expected_count)
          ELSE audience.expected_count
        END AS expected_count
      FROM dbo.x_Schedule_Audience AS link
      INNER JOIN dbo.Schedule AS schedule_item ON schedule_item.id = link.schedule_id
      INNER JOIN dbo.Audience AS audience ON audience.id = link.audience_id
      OUTER APPLY (
        SELECT SUM(ISNULL(child.expected_count, 0)) AS expected_count
        FROM dbo.AudiencePart AS part
        INNER JOIN dbo.Audience AS child ON child.id = part.child_audience_id
        WHERE part.parent_audience_id = audience.id
          AND child.AudienceType = N'group'
          AND ISNULL(child.is_active, 1) = 1
      ) AS stream_groups
      WHERE schedule_item.series_id = @series_id
        AND ISNULL(schedule_item.is_cancelled, 0) = 0
      ORDER BY link.schedule_id, group_name, audience.id;
    `)
  ])

  const teachers = new Map<number, Array<{ id: number; name: string }>>()
  for (const row of teachersResult.recordset) {
    const scheduleId = positiveInteger(row.schedule_id)
    const id = positiveInteger(row.id)
    const name = String(row.Name ?? '').trim()
    if (!scheduleId || !id || !name) continue
    const list = teachers.get(scheduleId) ?? []
    if (!list.some((item) => item.id === id)) list.push({ id, name })
    teachers.set(scheduleId, list)
  }
  const groups = new Map<number, SourceOccurrence['groups']>()
  for (const row of groupsResult.recordset) {
    const scheduleId = positiveInteger(row.schedule_id)
    const id = positiveInteger(row.id)
    const name = String(row.group_name ?? '').trim()
    if (!scheduleId || !id || !name) continue
    const list = groups.get(scheduleId) ?? []
    list.push({ id, name, studentsCount: row.expected_count == null ? null : Number(row.expected_count) })
    groups.set(scheduleId, list)
  }

  return occurrencesResult.recordset.map((row): SourceOccurrence => {
    const id = Number(row.id)
    const date = isoDate(row.startDt)
    const startTime = hhmm(row.startDt)
    const endTime = hhmm(row.endDt)
    const roomId = positiveInteger(row.room_id)
    if (!Number.isSafeInteger(id) || id <= 0 || !date || !startTime || !endTime || !roomId) {
      throw new Error(`У проведения занятия ID ${row.id ?? '—'} не указана корректная дата, время или аудитория.`)
    }
    const linkedTeachers = teachers.get(id) ?? []
    const mainTeacherId = positiveInteger(row.prepod_id)
    const mainTeacherName = String(row.prepod_name ?? '').trim()
    if (mainTeacherId && mainTeacherName && !linkedTeachers.some((item) => item.id === mainTeacherId)) {
      linkedTeachers.unshift({ id: mainTeacherId, name: mainTeacherName })
    }
    return {
      id,
      date,
      startTime,
      endTime,
      pairNo: positiveInteger(row.paraNum),
      roomId,
      roomText: String(row.room_name ?? '').trim(),
      classTypeId: positiveInteger(row.classType_id),
      classTypeText: String(row.class_type_name ?? '').trim(),
      teacherId: linkedTeachers[0]?.id ?? mainTeacherId,
      teacherText: linkedTeachers.map((item) => item.name).join(', '),
      groups: groups.get(id) ?? []
    }
  })
}

async function migrationInstalled(): Promise<boolean> {
  const pool = await getSchedTmpDbPool()
  const result = await pool.request().query(`SELECT CASE WHEN COL_LENGTH(N'dbo.Loads', N'source_series_id') IS NULL THEN 0 ELSE 1 END AS installed;`)
  return Number(result.recordset[0]?.installed) === 1
}

async function loadMatchingPools(context: SourceContext, occurrences: SourceOccurrence[]): Promise<SeriesRoomOccupancyPool[]> {
  if (!occurrences.length) return []
  const firstDate = occurrences[0].date
  const lastDate = occurrences[occurrences.length - 1].date
  const pool = await getSchedTmpDbPool()
  const result = await pool.request()
    .input('academic_year', sql.SmallInt, context.academicYear)
    .input('semester', sql.TinyInt, context.semester)
    .input('first_date', sql.Date, firstDate)
    .input('last_date', sql.Date, lastDate)
    .query(`
      SELECT id, [name], academic_year, period, date_from, date_to, status
      FROM dbo.LoadPools
      WHERE academic_year = @academic_year
        AND period = @semester
        AND status = 1
        AND date_from IS NOT NULL
        AND date_to IS NOT NULL
        AND date_from <= @first_date
        AND date_to >= @last_date
      ORDER BY date_from DESC, id DESC;
    `)
  return result.recordset.map((row) => ({
    id: Number(row.id),
    name: String(row.name ?? '').trim() || `Пул #${row.id}`,
    academicYear: Number(row.academic_year),
    semester: Number(row.period),
    dateFrom: isoDate(row.date_from),
    dateTo: isoDate(row.date_to),
    status: Number(row.status)
  }))
}

async function loadActivePeriodPool(context: SourceContext, loadPoolId: number): Promise<SeriesRoomOccupancyPool | null> {
  const pool = await getSchedTmpDbPool()
  const result = await pool.request()
    .input('load_pool_id', sql.BigInt, loadPoolId)
    .input('academic_year', sql.SmallInt, context.academicYear)
    .input('semester', sql.TinyInt, context.semester)
    .query(`
      SELECT id, [name], academic_year, period, date_from, date_to, status
      FROM dbo.LoadPools
      WHERE id = @load_pool_id
        AND academic_year = @academic_year
        AND period = @semester
        AND status = 1
        AND date_from IS NOT NULL
        AND date_to IS NOT NULL;
    `)
  const row = result.recordset[0]
  return row ? {
    id: Number(row.id),
    name: String(row.name ?? '').trim() || `Пул #${row.id}`,
    academicYear: Number(row.academic_year),
    semester: Number(row.period),
    dateFrom: isoDate(row.date_from),
    dateTo: isoDate(row.date_to),
    status: Number(row.status)
  } : null
}

async function loadSyncedPoolIds(seriesId: number): Promise<number[]> {
  if (!(await migrationInstalled())) return []
  const pool = await getSchedTmpDbPool()
  const result = await pool.request().input('series_id', sql.Int, seriesId).query(`
    SELECT load_pool_id FROM dbo.Loads WHERE source_series_id = @series_id ORDER BY load_pool_id;
  `)
  return result.recordset.map((row) => Number(row.load_pool_id)).filter((id) => Number.isSafeInteger(id) && id > 0)
}

async function loadPoolsByIds(poolIds: number[]): Promise<SeriesRoomOccupancyPool[]> {
  if (!poolIds.length) return []
  const pool = await getSchedTmpDbPool()
  const request = pool.request()
  const parameters = poolIds.map((id, index) => {
    request.input(`pool_id_${index}`, sql.BigInt, id)
    return `@pool_id_${index}`
  })
  const result = await request.query(`
    SELECT id, [name], academic_year, period, date_from, date_to, status
    FROM dbo.LoadPools
    WHERE id IN (${parameters.join(', ')})
    ORDER BY academic_year DESC, period DESC, id DESC;
  `)
  return result.recordset.map((row) => ({
    id: Number(row.id),
    name: String(row.name ?? '').trim() || `Пул #${row.id}`,
    academicYear: Number(row.academic_year),
    semester: Number(row.period),
    dateFrom: isoDate(row.date_from),
    dateTo: isoDate(row.date_to),
    status: Number(row.status)
  }))
}

export async function loadSeriesRoomOccupancyOptions(seriesIdValue: number): Promise<SeriesRoomOccupancyOptionsResult> {
  try {
    const seriesId = positiveInteger(seriesIdValue)
    if (!seriesId) return { success: false, message: 'Некорректный идентификатор занятия.' }
    await authorizeSeries(seriesId)
    const context = await loadSourceContext(seriesId)
    const occurrences = await loadSourceOccurrences(seriesId)
    const installed = await migrationInstalled()
    const [matchingPools, syncedPoolIds] = await Promise.all([
      loadMatchingPools(context, occurrences),
      installed ? loadSyncedPoolIds(seriesId) : Promise.resolve([])
    ])
    const syncedPools = await loadPoolsByIds(syncedPoolIds)
    const poolsById = new Map<number, SeriesRoomOccupancyPool>()
    for (const pool of [...matchingPools, ...syncedPools]) poolsById.set(pool.id, pool)
    const pools = [...poolsById.values()]
    return {
      success: true,
      migrationInstalled: installed,
      academicYear: context.academicYear,
      semester: context.semester,
      occurrenceCount: occurrences.length,
      isSingleOccurrence: occurrences.length === 1,
      pools,
      syncedPoolIds
    }
  } catch (error) {
    console.error('loadSeriesRoomOccupancyOptions error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось определить параметры синхронизации.' }
  }
}

async function loadRoomDetails(roomIds: number[]): Promise<Map<number, { name: string; capacity: number | null; buildingId: number }>> {
  if (!roomIds.length) return new Map()
  const placeholders = roomIds.map(() => '?').join(', ')
  const [rows] = await mysql.execute(`
    SELECT
      room.room_id,
      room.building_id,
      COALESCE(NULLIF(TRIM(room.room_number), ''), NULLIF(TRIM(room.name), ''), CONCAT('#', room.room_id)) AS room_name,
      capacity.seats_number
    FROM room AS room
    LEFT JOIN (
      SELECT room_id, MAX(seats_number) AS seats_number
      FROM room_capacity_type_pivot
      WHERE is_deleted = 0 AND is_primary = 1
      GROUP BY room_id
    ) AS capacity ON capacity.room_id = room.room_id
    WHERE room.is_deleted = 0 AND room.room_id IN (${placeholders})
  `, roomIds)
  const result = new Map<number, { name: string; capacity: number | null; buildingId: number }>()
  for (const row of rows as Array<Record<string, unknown>>) {
    const id = positiveInteger(row.room_id)
    const buildingId = positiveInteger(row.building_id)
    if (!id || !buildingId) continue
    result.set(id, {
      name: String(row.room_name ?? '').trim() || `#${id}`,
      capacity: row.seats_number == null ? null : Number(row.seats_number),
      buildingId
    })
  }
  return result
}

async function deleteSeriesProjection(seriesId: number, loadPoolId: number): Promise<boolean> {
  const pool = await getSchedTmpDbPool()
  const transaction = new sql.Transaction(pool)
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    const loadResult = await new sql.Request(transaction)
      .input('series_id', sql.Int, seriesId)
      .input('load_pool_id', sql.BigInt, loadPoolId)
      .query(`
        SELECT id FROM dbo.Loads WITH (UPDLOCK, HOLDLOCK)
        WHERE source_series_id = @series_id AND load_pool_id = @load_pool_id;
      `)
    const loadId = positiveInteger(loadResult.recordset[0]?.id)
    if (loadId) {
      await new sql.Request(transaction).input('load_id', sql.BigInt, loadId).query(`
        DELETE groups_item
        FROM dbo.LessonGroups AS groups_item
        INNER JOIN dbo.Lessons AS lesson ON lesson.id = groups_item.lesson_id
        WHERE lesson.load_id = @load_id;
        DELETE FROM dbo.Lessons WHERE load_id = @load_id;
        DELETE FROM dbo.Loads WHERE id = @load_id;
      `)
    }
    await transaction.commit()
    return loadId != null
  } catch (error) {
    await transaction.rollback()
    throw error
  }
}

export async function syncSeriesWithRoomOccupancy(seriesIdValue: number, loadPoolIdValue: number): Promise<SeriesRoomOccupancyActionResult> {
  const seriesId = positiveInteger(seriesIdValue)
  const loadPoolId = positiveInteger(loadPoolIdValue)
  if (!seriesId || !loadPoolId) return { success: false, message: 'Некорректное занятие или пул загрузки.' }
  try {
    await authorizeSeries(seriesId)
    if (!(await migrationInstalled())) {
      return { success: false, message: 'Сначала примените подготовленную миграцию update_room_occupancy_series_sync.sql к sched_tmp.' }
    }
    const context = await loadSourceContext(seriesId)
    const occurrences = await loadSourceOccurrences(seriesId)
    if (!occurrences.length) {
      const selectedPool = await loadActivePeriodPool(context, loadPoolId)
      if (!selectedPool) {
        return { success: false, message: 'Выбранный активный пул не соответствует учебному году и семестру занятия.' }
      }
      const removed = await deleteSeriesProjection(seriesId, loadPoolId)
      return {
        success: true,
        message: removed
          ? 'У занятия нет действующих проведений. Ранее переданная занятость удалена из выбранного пула.'
          : 'У занятия нет действующих проведений; переданная занятость в выбранном пуле отсутствует.'
      }
    }
    const matchingPools = await loadMatchingPools(context, occurrences)
    const selectedPool = matchingPools.find((item) => item.id === loadPoolId)
    if (!selectedPool) {
      return { success: false, message: 'Выбранный активный пул не соответствует учебному году, семестру или диапазону дат проведения занятия.' }
    }
    const uniqueRoomIds = [...new Set(occurrences.map((item) => item.roomId))]
    const roomDetails = await loadRoomDetails(uniqueRoomIds)
    const missingRoomIds = uniqueRoomIds.filter((id) => !roomDetails.has(id))
    if (missingRoomIds.length) {
      return { success: false, message: `Аудитории не найдены в аудиторном фонде: ${missingRoomIds.join(', ')}.` }
    }

    const targetPool = await getSchedTmpDbPool()
    const transaction = new sql.Transaction(targetPool)
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
    try {
      const existing = await new sql.Request(transaction)
        .input('series_id', sql.Int, seriesId)
        .input('load_pool_id', sql.BigInt, loadPoolId)
        .query(`
          SELECT id FROM dbo.Loads WITH (UPDLOCK, HOLDLOCK)
          WHERE source_series_id = @series_id AND load_pool_id = @load_pool_id;
        `)
      let loadId = positiveInteger(existing.recordset[0]?.id)
      if (loadId) {
        await new sql.Request(transaction).input('load_id', sql.BigInt, loadId).query(`
          DELETE groups_item
          FROM dbo.LessonGroups AS groups_item
          INNER JOIN dbo.Lessons AS lesson ON lesson.id = groups_item.lesson_id
          WHERE lesson.load_id = @load_id;
          DELETE FROM dbo.Lessons WHERE load_id = @load_id;
        `)
        await new sql.Request(transaction)
          .input('load_id', sql.BigInt, loadId)
          .input('faculty_id', sql.Int, context.facultyId)
          .input('year_start', sql.SmallInt, context.academicYear)
          .input('semester', sql.TinyInt, context.semester)
          .input('kurs', sql.Int, context.course)
          .input('bell_schema_id', sql.Int, context.bellSchemaId)
          .input('load_kind', sql.NVarChar(50), occurrences.length === 1 ? 'АИС · разовая серия' : 'АИС · серия')
          .query(`
            UPDATE dbo.Loads
            SET faculty_id = @faculty_id, year_start = @year_start, semester = @semester,
                kurs = @kurs, bell_schema_id = @bell_schema_id, load_kind = @load_kind, loaded_at = SYSDATETIME()
            WHERE id = @load_id;
          `)
      } else {
        const inserted = await new sql.Request(transaction)
          .input('load_pool_id', sql.BigInt, loadPoolId)
          .input('faculty_id', sql.Int, context.facultyId)
          .input('year_start', sql.SmallInt, context.academicYear)
          .input('semester', sql.TinyInt, context.semester)
          .input('kurs', sql.Int, context.course)
          .input('bell_schema_id', sql.Int, context.bellSchemaId)
          .input('load_kind', sql.NVarChar(50), occurrences.length === 1 ? 'АИС · разовая серия' : 'АИС · серия')
          .input('series_id', sql.Int, seriesId)
          .query(`
            INSERT INTO dbo.Loads (
              load_pool_id, faculty_id, year_start, semester, kurs, [level], form,
              bell_schema_id, loaded_at, load_kind, source_series_id
            )
            OUTPUT INSERTED.id
            VALUES (
              @load_pool_id, @faculty_id, @year_start, @semester, @kurs, NULL, NULL,
              @bell_schema_id, SYSDATETIME(), @load_kind, @series_id
            );
          `)
        loadId = positiveInteger(inserted.recordset[0]?.id)
      }
      if (!loadId) throw new Error('Не удалось создать загрузку занятия.')

      for (const occurrence of occurrences) {
        const room = roomDetails.get(occurrence.roomId)!
        const weekStart = occupancyWeekStart(occurrence.date)
        const week = occupancyWeekNumber(weekStart, selectedPool.dateFrom)
        const dayOfWeek = occupancyDayOfWeek(occurrence.date)
        if (!week || week > 255 || !dayOfWeek) throw new Error(`Не удалось определить учебную неделю для ${occurrence.date}.`)
        const groupsText = occurrence.groups.map((item) => item.name).join(', ')
        const insertedLesson = await new sql.Request(transaction)
          .input('load_id', sql.BigInt, loadId)
          .input('day_of_week', sql.TinyInt, dayOfWeek)
          .input('start_time', sql.NVarChar(5), occurrence.startTime)
          .input('end_time', sql.NVarChar(5), occurrence.endTime)
          .input('pair_no', sql.TinyInt, occurrence.pairNo)
          .input('room_id', sql.Int, occurrence.roomId)
          .input('room_text', sql.NVarChar(150), room.name || occurrence.roomText)
          .input('room_capacity', sql.Int, room.capacity)
          .input('building_id', sql.Int, room.buildingId)
          .input('subject_id', sql.Int, context.subjectId)
          .input('subject_text', sql.NVarChar(500), context.subjectText)
          .input('class_type_id', sql.Int, occurrence.classTypeId)
          .input('class_type_text', sql.NVarChar(200), occurrence.classTypeText || null)
          .input('teacher_id', sql.Int, occurrence.teacherId)
          .input('teacher_text', sql.NVarChar(500), occurrence.teacherText || null)
          .input('groups_text', sql.NVarChar(1000), groupsText || null)
          .input('week', sql.TinyInt, week)
          .query(`
            INSERT INTO dbo.Lessons (
              load_id, day_of_week, start_time, end_time, pair_no,
              room_id, room_text, room_capacity, building_id,
              subject_id, subject_text, class_type_id, class_type_text,
              teacher_id, teacher_text, groups_text, week_parity, start_week, end_week
            )
            OUTPUT INSERTED.id
            VALUES (
              @load_id, @day_of_week, CONVERT(TIME(0), @start_time), CONVERT(TIME(0), @end_time), @pair_no,
              @room_id, @room_text, @room_capacity, @building_id,
              @subject_id, @subject_text, @class_type_id, @class_type_text,
              @teacher_id, @teacher_text, @groups_text, 0, @week, @week
            );
          `)
        const lessonId = positiveInteger(insertedLesson.recordset[0]?.id)
        if (!lessonId) throw new Error('Не удалось сохранить проведение занятия.')
        for (const group of occurrence.groups) {
          await new sql.Request(transaction)
            .input('lesson_id', sql.BigInt, lessonId)
            .input('group_id', sql.Int, group.id)
            .input('group_name', sql.NVarChar(150), group.name)
            .input('students_count', sql.Int, group.studentsCount)
            .query(`
              INSERT INTO dbo.LessonGroups (lesson_id, group_id, group_name, students_count)
              VALUES (@lesson_id, @group_id, @group_name, @students_count);
            `)
        }
      }
      await transaction.commit()
      return { success: true, message: `Передано проведений: ${occurrences.length}. Ранее переданная версия этого занятия в пуле заменена.` }
    } catch (error) {
      await transaction.rollback()
      throw error
    }
  } catch (error) {
    console.error('syncSeriesWithRoomOccupancy error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось синхронизировать занятие.' }
  }
}

export async function removeSeriesFromRoomOccupancy(seriesIdValue: number, loadPoolIdValue: number): Promise<SeriesRoomOccupancyActionResult> {
  const seriesId = positiveInteger(seriesIdValue)
  const loadPoolId = positiveInteger(loadPoolIdValue)
  if (!seriesId || !loadPoolId) return { success: false, message: 'Некорректное занятие или пул загрузки.' }
  try {
    await authorizeSeries(seriesId)
    if (!(await migrationInstalled())) return { success: false, message: 'Миграция ручной синхронизации ещё не применена.' }
    const removed = await deleteSeriesProjection(seriesId, loadPoolId)
    return { success: true, message: removed ? 'Занятие удалено из выбранного пула аудиторного фонда.' : 'В выбранном пуле синхронизированное занятие отсутствует.' }
  } catch (error) {
    console.error('removeSeriesFromRoomOccupancy error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось убрать занятие из аудиторного фонда.' }
  }
}
