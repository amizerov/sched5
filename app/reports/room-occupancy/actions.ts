'use server'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sql from 'mssql'

import { authorize } from '@/lib/auth/authorization'
import { getSchedTmpDbPool } from '@/lib/db'
import mysql from '@/lib/mysql'

export type RoomOccupancyPool = {
  id: number
  name: string
  academicYear: number
  period: number
  dateFrom: string | null
  dateTo: string | null
  status: number
  note: string | null
  loadsCount?: number
}

export type RoomOccupancyLesson = {
  id: number
  loadId: number
  facultyId: number
  course: number | null
  bellSchemaId: number | null
  dayOfWeek: number
  startTime: string
  endTime: string
  pairNo: number | null
  roomId: number | null
  roomText: string
  sourceRoomText: string
  roomBindingId: number | null
  roomCapacity: number | null
  buildingId: number | null
  subjectId: number | null
  subjectText: string
  classTypeId: number | null
  classTypeText: string
  teacherId: number | null
  teacherText: string
  groupsText: string
  studentsCount: number | null
  weekParity: number
  startWeek: number | null
  endWeek: number | null
}

export type RoomOccupancyBellSchema = {
  id: number
  name: string
  description: string | null
  buildingId: number | null
  slots: RoomOccupancyBellSlot[]
}

export type RoomOccupancyBellSlot = {
  paraNumId: number
  pairNo: number
  startTime: string
  endTime: string
}

export type RoomOccupancyBuilding = {
  id: number
  name: string
  shortName: string
  address: string
  campusName: string
}

export type RoomOccupancyRoom = {
  id: number
  buildingId: number
  name: string
  capacity: number | null
  capacityTypes: RoomOccupancyRoomCapacity[]
}

export type RoomOccupancyRoomCapacity = {
  typeId: number
  typeName: string
  typeShortName: string
  seats: number | null
  isPrimary: boolean
}

export type RoomOccupancyLoad = {
  id: number
  facultyId: number
  facultyName: string
  yearStart: number
  semester: number
  course: number | null
  level: number | null
  form: number | null
  bellSchemaId: number
  loadKind: string
}

export type RoomOccupancyLessonGroup = {
  id: number | null
  groupId: number | null
  name: string
  studentsCount: number | null
}

export type SaveRoomOccupancyLessonInput = {
  id: number | null
  loadPoolId: number
  loadId: number
  dayOfWeek: number
  startTime: string
  endTime: string
  pairNo: number | null
  roomId: number | null
  roomText: string
  roomCapacity: number | null
  buildingId: number | null
  subjectText: string
  classTypeText: string
  teacherText: string
  groups: RoomOccupancyLessonGroup[]
  weekParity: number
  startWeek: number | null
  endWeek: number | null
  confirmConflict?: boolean
}

export type SaveRoomOccupancyRoomBindingInput = {
  loadPoolId: number
  sourceRoomText: string
  roomId: number
  confirmConflict?: boolean
}

export type RoomOccupancyLessonActionResult =
  | { success: true; id: number; message: string; lesson: RoomOccupancyLesson | null }
  | { success: false; message: string; conflict?: boolean }

export type RoomOccupancyLessonGroupsResult =
  | { success: true; groups: RoomOccupancyLessonGroup[] }
  | { success: false; message: string }

export type RoomOccupancyRoomBindingActionResult =
  | { success: true; affectedCount: number; message: string }
  | { success: false; message: string; conflict?: boolean; conflictCount?: number }

export type RoomOccupancyDataResult =
  | {
      success: true
      pools: RoomOccupancyPool[]
      selectedPool: RoomOccupancyPool | null
      bellSchemas: RoomOccupancyBellSchema[]
      buildings: RoomOccupancyBuilding[]
      rooms: RoomOccupancyRoom[]
      loads: RoomOccupancyLoad[]
      lessons: RoomOccupancyLesson[]
    }
  | { success: false; message: string }

let queryText: string | null = null

async function getQueryText(): Promise<string> {
  if (process.env.NODE_ENV !== 'production') {
    return readFile(path.join(process.cwd(), 'sql', 'fetch_room_occupancy.sql'), 'utf8')
  }
  queryText ??= await readFile(path.join(process.cwd(), 'sql', 'fetch_room_occupancy.sql'), 'utf8')
  return queryText
}

function positiveInteger(value: unknown): number | null {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

function isoDate(value: unknown): string | null {
  if (!value) return null
  const calendarDate = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})(?:$|[T\s])/)
  if (calendarDate) return calendarDate[1]
  const date = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(date.getTime())) return null
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

function mapPool(row: Record<string, unknown>): RoomOccupancyPool {
  return {
    id: Number(row.id),
    name: String(row.name ?? '').trim() || `Пул #${row.id}`,
    academicYear: Number(row.academic_year),
    period: Number(row.period),
    dateFrom: isoDate(row.date_from),
    dateTo: isoDate(row.date_to),
    status: Number(row.status),
    note: String(row.note ?? '').trim() || null,
    loadsCount: row.loads_count == null ? undefined : Number(row.loads_count)
  }
}

function mapLesson(row: Record<string, unknown>): RoomOccupancyLesson | null {
  const id = positiveInteger(row.id)
  const loadId = positiveInteger(row.load_id)
  const facultyId = positiveInteger(row.faculty_id)
  const dayOfWeek = Number(row.day_of_week)
  const roomText = String(row.room_text ?? '').trim()
  if (!id || !loadId || !facultyId || !Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7 || !roomText) return null
  return {
    id,
    loadId,
    facultyId,
    course: positiveInteger(row.course),
    bellSchemaId: positiveInteger(row.bell_schema_id),
    dayOfWeek,
    startTime: String(row.start_time ?? '').trim(),
    endTime: String(row.end_time ?? '').trim(),
    pairNo: positiveInteger(row.pair_no),
    roomId: positiveInteger(row.room_id),
    roomText,
    sourceRoomText: roomText,
    roomBindingId: null,
    roomCapacity: row.room_capacity == null ? null : Number(row.room_capacity),
    buildingId: positiveInteger(row.building_id),
    subjectId: positiveInteger(row.subject_id),
    subjectText: String(row.subject_text ?? '').trim() || 'Занятие',
    classTypeId: positiveInteger(row.class_type_id),
    classTypeText: String(row.class_type_text ?? '').trim(),
    teacherId: positiveInteger(row.teacher_id),
    teacherText: String(row.teacher_text ?? '').trim(),
    groupsText: String(row.groups_text ?? '').trim(),
    studentsCount: row.students_count == null ? null : Number(row.students_count),
    weekParity: Number(row.week_parity) || 0,
    startWeek: positiveInteger(row.start_week),
    endWeek: positiveInteger(row.end_week)
  }
}

export async function loadRoomOccupancyData(loadPoolIdValue?: number | null): Promise<RoomOccupancyDataResult> {
  try {
    await authorize({ permission: 'schedule.view', resource: { type: 'university' } })
    const requestedLoadPoolId = loadPoolIdValue == null ? null : positiveInteger(loadPoolIdValue)
    if (loadPoolIdValue != null && requestedLoadPoolId == null) {
      return { success: false, message: 'Некорректный пул загрузки.' }
    }

    const pool = await getSchedTmpDbPool()
    const [result, buildingResult, facultyResult, roomResult] = await Promise.all([
      pool.request()
        .input('requested_load_pool_id', sql.BigInt, requestedLoadPoolId)
        .query(await getQueryText()),
      mysql.execute(`
        SELECT
          b.building_id,
          b.name,
          b.name_short,
          b.address,
          c.name AS campus_name
        FROM building AS b
        LEFT JOIN campus AS c ON c.campus_id = b.campus_id
        WHERE b.is_deleted = 0
        ORDER BY c.name, b.name, b.building_id
      `),
      mysql.execute(`
        SELECT msu_faculty_id, name, abbreviation
        FROM msu_faculty
        WHERE is_deleted = 0
      `),
      mysql.execute(`
        SELECT
          r.room_id,
          r.building_id,
          COALESCE(NULLIF(TRIM(r.room_number), ''), NULLIF(TRIM(r.name), ''), CONCAT('#', r.room_id)) AS room_name,
          room_capacity.capacity_type_id,
          capacity_type.name AS capacity_type_name,
          capacity_type.name_short AS capacity_type_short_name,
          room_capacity.seats_number AS capacity,
          room_capacity.is_primary
        FROM room AS r
        INNER JOIN building AS b ON b.building_id = r.building_id AND b.is_deleted = 0
        LEFT JOIN room_capacity_type_pivot AS room_capacity
          ON room_capacity.room_id = r.room_id
         AND room_capacity.is_deleted = 0
        LEFT JOIN capacity_type
          ON capacity_type.capacity_type_id = room_capacity.capacity_type_id
        WHERE r.is_deleted = 0
        ORDER BY r.building_id, room_name, r.room_id, room_capacity.is_primary DESC, room_capacity.capacity_type_id
      `)
    ])
    const sets = result.recordsets as Array<Array<Record<string, unknown>>>
    const pools = (sets[0] ?? []).map(mapPool)
    const selectedPool = sets[1]?.[0] ? mapPool(sets[1][0]) : null
    if (!selectedPool) return { success: false, message: 'Пулы загрузки не найдены.' }
    const bellSchemasById = new Map<number, RoomOccupancyBellSchema>()
    for (const row of sets[2] ?? []) {
      const id = positiveInteger(row.id)
      if (id == null) continue
      const schema = bellSchemasById.get(id) ?? {
        id,
        name: String(row.name ?? '').trim() || `Схема #${id}`,
        description: String(row.description ?? '').trim() || null,
        buildingId: positiveInteger(row.building_id),
        slots: []
      }
      const paraNumId = positiveInteger(row.para_num_id)
      const pairNo = positiveInteger(row.para_number)
      const startTime = String(row.start_time ?? '').trim()
      const endTime = String(row.end_time ?? '').trim()
      if (paraNumId != null && pairNo != null && startTime && endTime) {
        schema.slots.push({ paraNumId, pairNo, startTime, endTime })
      }
      bellSchemasById.set(id, schema)
    }
    const bellSchemas = [...bellSchemasById.values()]
    const buildings = (buildingResult[0] as Array<Record<string, unknown>>).flatMap((row): RoomOccupancyBuilding[] => {
      const id = positiveInteger(row.building_id)
      if (id == null) return []
      return [{
        id,
        name: String(row.name ?? '').trim() || String(row.name_short ?? '').trim() || `Здание #${id}`,
        shortName: String(row.name_short ?? '').trim(),
        address: String(row.address ?? '').trim(),
        campusName: String(row.campus_name ?? '').trim()
      }]
    })
    const facultyNames = new Map<number, string>()
    for (const row of facultyResult[0] as Array<Record<string, unknown>>) {
      const id = positiveInteger(row.msu_faculty_id)
      if (id == null) continue
      facultyNames.set(id, String(row.abbreviation ?? '').trim() || String(row.name ?? '').trim())
    }
    const roomsById = new Map<number, RoomOccupancyRoom>()
    for (const row of roomResult[0] as Array<Record<string, unknown>>) {
      const id = positiveInteger(row.room_id)
      const buildingId = positiveInteger(row.building_id)
      const name = String(row.room_name ?? '').trim()
      if (id == null || buildingId == null || !name) continue
      const room = roomsById.get(id) ?? { id, buildingId, name, capacity: null, capacityTypes: [] }
      const typeId = positiveInteger(row.capacity_type_id)
      if (typeId != null) {
        const capacity = {
          typeId,
          typeName: String(row.capacity_type_name ?? '').trim() || `Тип #${typeId}`,
          typeShortName: String(row.capacity_type_short_name ?? '').trim(),
          seats: row.capacity == null ? null : Number(row.capacity),
          isPrimary: Boolean(Number(row.is_primary))
        }
        room.capacityTypes.push(capacity)
        if (capacity.isPrimary || room.capacity == null) room.capacity = capacity.seats
      }
      roomsById.set(id, room)
    }
    const rooms = [...roomsById.values()]
    const rawLessons = (sets[3] ?? []).flatMap((row): RoomOccupancyLesson[] => {
      const lesson = mapLesson(row)
      return lesson ? [lesson] : []
    })

    const bindingsByKey = new Map<string, { id: number; roomId: number }>()
    for (const row of sets[5] ?? []) {
      const id = positiveInteger(row.id)
      const roomId = positiveInteger(row.room_id)
      const key = String(row.source_room_key ?? '').trim()
      if (id == null || roomId == null || !key) continue
      bindingsByKey.set(key, { id, roomId })
    }
    const catalogRoomsById = new Map(rooms.map((room) => [room.id, room]))
    const lessons = rawLessons.map((lesson) => {
      if (lesson.roomId != null) return lesson
      const binding = bindingsByKey.get(lesson.sourceRoomText.toLocaleLowerCase('ru-RU'))
      const room = binding ? catalogRoomsById.get(binding.roomId) : null
      if (!binding || !room) return lesson
      return {
        ...lesson,
        roomId: room.id,
        roomText: room.name,
        roomCapacity: room.capacity,
        buildingId: room.buildingId,
        roomBindingId: binding.id
      }
    })

    const loads = (sets[4] ?? []).flatMap((row): RoomOccupancyLoad[] => {
      const id = positiveInteger(row.id)
      const facultyId = positiveInteger(row.faculty_id)
      const yearStart = positiveInteger(row.year_start)
      const semester = positiveInteger(row.semester)
      const bellSchemaId = positiveInteger(row.bell_schema_id)
      if (id == null || facultyId == null || yearStart == null || semester == null || bellSchemaId == null) return []
      return [{
        id,
        facultyId,
        facultyName: facultyNames.get(facultyId) || `Факультет #${facultyId}`,
        yearStart,
        semester,
        course: positiveInteger(row.course),
        level: positiveInteger(row.level),
        form: positiveInteger(row.form),
        bellSchemaId,
        loadKind: String(row.load_kind ?? '').trim()
      }]
    })

    return { success: true, pools, selectedPool, bellSchemas, buildings, rooms, loads, lessons }
  } catch (error) {
    console.error('loadRoomOccupancyData error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось загрузить расписание аудиторий.' }
  }
}

function boundedInteger(value: unknown, label: string, minimum: number, maximum: number, nullable = false): number | null {
  if (nullable && (value == null || value === '')) return null
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < minimum || number > maximum) throw new Error(`${label}: укажите число от ${minimum} до ${maximum}.`)
  return number
}

function boundedText(value: unknown, label: string, maximum: number, required = false): string {
  const text = String(value ?? '').trim()
  if (required && !text) throw new Error(`${label}: поле обязательно.`)
  if (text.length > maximum) throw new Error(`${label}: не более ${maximum} символов.`)
  return text
}

function normalizedTime(value: unknown, label: string): string {
  const text = String(value ?? '').trim()
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text)) throw new Error(`${label}: укажите время в формате ЧЧ:ММ.`)
  return text
}

export async function saveRoomOccupancyRoomBinding(input: SaveRoomOccupancyRoomBindingInput): Promise<RoomOccupancyRoomBindingActionResult> {
  try {
    const actor = await authorize({ permission: 'schedule.edit', resource: { type: 'university' } })
    const loadPoolId = boundedInteger(input.loadPoolId, 'Пул загрузки', 1, Number.MAX_SAFE_INTEGER)!
    const sourceRoomText = boundedText(input.sourceRoomText, 'Исходное обозначение аудитории', 150, true)
    const sourceRoomKey = sourceRoomText.toLocaleLowerCase('ru-RU')
    const roomId = boundedInteger(input.roomId, 'Аудитория', 1, 2147483647)!

    const [roomRows] = await mysql.execute(`
      SELECT
        r.building_id,
        COALESCE(NULLIF(TRIM(r.room_number), ''), NULLIF(TRIM(r.name), ''), CONCAT('#', r.room_id)) AS room_name,
        primary_capacity.seats_number AS capacity
      FROM room AS r
      INNER JOIN building AS b ON b.building_id = r.building_id AND b.is_deleted = 0
      LEFT JOIN (
        SELECT room_id, MAX(seats_number) AS seats_number
        FROM room_capacity_type_pivot
        WHERE is_primary = 1 AND is_deleted = 0
        GROUP BY room_id
      ) AS primary_capacity ON primary_capacity.room_id = r.room_id
      WHERE r.room_id = ? AND r.is_deleted = 0
    `, [roomId])
    const catalogRoom = (roomRows as Array<Record<string, unknown>>)[0]
    if (!catalogRoom) return { success: false, message: 'Выбранная аудитория не найдена в аудиторном фонде.' }
    const roomText = boundedText(catalogRoom.room_name, 'Аудитория', 150, true)
    const roomCapacity = boundedInteger(catalogRoom.capacity, 'Вместимость аудитории', 0, 2147483647, true)
    const buildingId = boundedInteger(catalogRoom.building_id, 'Здание', 1, 2147483647)!

    const pool = await getSchedTmpDbPool()
    const schemaResult = await pool.request().query("SELECT CASE WHEN OBJECT_ID(N'dbo.RoomOccupancyRoomBinding', N'U') IS NULL THEN 0 ELSE 1 END AS is_installed")
    if (!Number(schemaResult.recordset[0]?.is_installed)) {
      return { success: false, message: 'Сопоставления аудиторий ещё не установлены. Выполните sql/update_room_occupancy_room_bindings.sql в базе sched_tmp.' }
    }

    const poolResult = await pool.request()
      .input('load_pool_id', sql.BigInt, loadPoolId)
      .query('SELECT id FROM dbo.LoadPools WHERE id = @load_pool_id AND status = 1')
    if (!poolResult.recordset.length) return { success: false, message: 'Изменять можно только активный пул загрузки.' }

    const previewResult = await pool.request()
      .input('load_pool_id', sql.BigInt, loadPoolId)
      .input('source_room_key', sql.NVarChar(150), sourceRoomKey)
      .input('room_id', sql.Int, roomId)
      .query(`
        SELECT
          (SELECT COUNT(*)
           FROM dbo.Lessons AS affected_lesson
           INNER JOIN dbo.Loads AS affected_load ON affected_load.id = affected_lesson.load_id
           WHERE affected_load.load_pool_id = @load_pool_id
             AND affected_lesson.room_id IS NULL
             AND LOWER(LTRIM(RTRIM(affected_lesson.room_text))) = @source_room_key) AS affected_count,
          (SELECT COUNT(*)
           FROM dbo.Lessons AS left_lesson
           INNER JOIN dbo.Loads AS left_load ON left_load.id = left_lesson.load_id
           INNER JOIN dbo.Lessons AS right_lesson ON right_lesson.id > left_lesson.id
           INNER JOIN dbo.Loads AS right_load ON right_load.id = right_lesson.load_id
           WHERE left_load.load_pool_id = @load_pool_id
             AND right_load.load_pool_id = @load_pool_id
             AND (left_lesson.room_id = @room_id OR (left_lesson.room_id IS NULL AND LOWER(LTRIM(RTRIM(left_lesson.room_text))) = @source_room_key))
             AND (right_lesson.room_id = @room_id OR (right_lesson.room_id IS NULL AND LOWER(LTRIM(RTRIM(right_lesson.room_text))) = @source_room_key))
             AND (left_lesson.room_id IS NULL OR right_lesson.room_id IS NULL)
             AND left_lesson.day_of_week = right_lesson.day_of_week
             AND left_lesson.start_time < right_lesson.end_time
             AND left_lesson.end_time > right_lesson.start_time
             AND (left_lesson.week_parity = 0 OR right_lesson.week_parity = 0 OR left_lesson.week_parity = right_lesson.week_parity)
             AND ISNULL(left_lesson.start_week, 1) <= ISNULL(right_lesson.end_week, 255)
             AND ISNULL(left_lesson.end_week, 255) >= ISNULL(right_lesson.start_week, 1)) AS conflict_count;
      `)
    const affectedCount = Number(previewResult.recordset[0]?.affected_count ?? 0)
    const conflictCount = Number(previewResult.recordset[0]?.conflict_count ?? 0)
    if (conflictCount > 0 && !input.confirmConflict) {
      return { success: false, conflict: true, conflictCount, message: `После сопоставления найдено пересечений: ${conflictCount}. Всё равно связать аудиторию?` }
    }

    const transaction = new sql.Transaction(pool)
    await transaction.begin()
    try {
      await new sql.Request(transaction)
        .input('source_room_text', sql.NVarChar(150), sourceRoomText)
        .input('source_room_key', sql.NVarChar(150), sourceRoomKey)
        .input('room_id', sql.Int, roomId)
        .input('actor_app_user_id', sql.Int, actor.appUserId)
        .query(`
          IF EXISTS (SELECT 1 FROM dbo.RoomOccupancyRoomBinding WHERE source_room_key = @source_room_key)
          BEGIN
              UPDATE dbo.RoomOccupancyRoomBinding
              SET source_room_text = @source_room_text,
                  room_id = @room_id,
                  is_active = 1,
                  updated_at = SYSDATETIME(),
                  updated_by_app_user_id = @actor_app_user_id
              WHERE source_room_key = @source_room_key;
          END
          ELSE
          BEGIN
              INSERT INTO dbo.RoomOccupancyRoomBinding (
                  source_room_text, source_room_key, room_id,
                  created_by_app_user_id, updated_by_app_user_id
              )
              VALUES (
                  @source_room_text, @source_room_key, @room_id,
                  @actor_app_user_id, @actor_app_user_id
              );
          END;
        `)

      const updateResult = await new sql.Request(transaction)
        .input('load_pool_id', sql.BigInt, loadPoolId)
        .input('source_room_key', sql.NVarChar(150), sourceRoomKey)
        .input('room_id', sql.Int, roomId)
        .input('room_text', sql.NVarChar(150), roomText)
        .input('room_capacity', sql.Int, roomCapacity)
        .input('building_id', sql.Int, buildingId)
        .query(`
          UPDATE lesson
          SET room_id = @room_id,
              room_text = @room_text,
              room_capacity = @room_capacity,
              building_id = @building_id
          FROM dbo.Lessons AS lesson
          INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id
          WHERE load_item.load_pool_id = @load_pool_id
            AND lesson.room_id IS NULL
            AND LOWER(LTRIM(RTRIM(lesson.room_text))) = @source_room_key;

          SELECT @@ROWCOUNT AS affected_count;
        `)
      await transaction.commit()
      const updatedCount = Number(updateResult.recordset[0]?.affected_count ?? affectedCount)
      return { success: true, affectedCount: updatedCount, message: `Аудитория связана. Обновлено занятий: ${updatedCount}.` }
    } catch (error) {
      await transaction.rollback()
      throw error
    }
  } catch (error) {
    console.error('saveRoomOccupancyRoomBinding error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось связать аудиторию.' }
  }
}

function uniqueGroups(groups: RoomOccupancyLessonGroup[]): RoomOccupancyLessonGroup[] {
  const result: RoomOccupancyLessonGroup[] = []
  const names = new Set<string>()
  for (const rawGroup of Array.isArray(groups) ? groups : []) {
    const name = boundedText(rawGroup?.name, 'Группа', 150)
    if (!name) continue
    const key = name.toLocaleLowerCase('ru-RU')
    if (names.has(key)) continue
    names.add(key)
    result.push({
      id: positiveInteger(rawGroup.id),
      groupId: positiveInteger(rawGroup.groupId),
      name,
      studentsCount: boundedInteger(rawGroup.studentsCount, `Численность группы «${name}»`, 0, 2147483647, true)
    })
  }
  return result
}

export async function loadRoomOccupancyLessonGroups(lessonIdValue: number): Promise<RoomOccupancyLessonGroupsResult> {
  try {
    await authorize({ permission: 'schedule.view', resource: { type: 'university' } })
    const lessonId = positiveInteger(lessonIdValue)
    if (lessonId == null) return { success: false, message: 'Некорректное занятие.' }
    const pool = await getSchedTmpDbPool()
    const result = await pool.request().input('lesson_id', sql.BigInt, lessonId).query(`
      SELECT id, group_id, group_name, students_count
      FROM dbo.LessonGroups
      WHERE lesson_id = @lesson_id
      ORDER BY id
    `)
    return {
      success: true,
      groups: result.recordset.map((row: Record<string, unknown>) => ({
        id: positiveInteger(row.id),
        groupId: positiveInteger(row.group_id),
        name: String(row.group_name ?? '').trim(),
        studentsCount: row.students_count == null ? null : Number(row.students_count)
      })).filter((group: RoomOccupancyLessonGroup) => Boolean(group.name))
    }
  } catch (error) {
    console.error('loadRoomOccupancyLessonGroups error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось загрузить группы занятия.' }
  }
}

export async function saveRoomOccupancyLesson(input: SaveRoomOccupancyLessonInput): Promise<RoomOccupancyLessonActionResult> {
  try {
    await authorize({ permission: 'schedule.edit', resource: { type: 'university' } })
    const id = input.id == null ? null : positiveInteger(input.id)
    if (input.id != null && id == null) return { success: false, message: 'Некорректное занятие.' }
    const loadPoolId = boundedInteger(input.loadPoolId, 'Пул загрузки', 1, Number.MAX_SAFE_INTEGER)!
    const loadId = boundedInteger(input.loadId, 'Загрузка', 1, Number.MAX_SAFE_INTEGER)!
    const dayOfWeek = boundedInteger(input.dayOfWeek, 'День недели', 1, 7)!
    const startTime = normalizedTime(input.startTime, 'Начало')
    const endTime = normalizedTime(input.endTime, 'Окончание')
    if (startTime >= endTime) return { success: false, message: 'Окончание должно быть позже начала.' }
    const pairNo = boundedInteger(input.pairNo, 'Номер пары', 1, 30, true)
    const roomId = boundedInteger(input.roomId, 'Аудитория', 1, 2147483647, true)
    let roomText = boundedText(input.roomText, 'Аудитория', 150, true)
    let roomCapacity = boundedInteger(input.roomCapacity, 'Вместимость аудитории', 0, 2147483647, true)
    let buildingId = boundedInteger(input.buildingId, 'Здание', 1, 2147483647, true)
    if (roomId != null) {
      const [roomRows] = await mysql.execute(`
        SELECT
          r.building_id,
          COALESCE(NULLIF(TRIM(r.room_number), ''), NULLIF(TRIM(r.name), ''), CONCAT('#', r.room_id)) AS room_name,
          primary_capacity.seats_number AS capacity
        FROM room AS r
        INNER JOIN building AS b ON b.building_id = r.building_id AND b.is_deleted = 0
        LEFT JOIN (
          SELECT room_id, MAX(seats_number) AS seats_number
          FROM room_capacity_type_pivot
          WHERE is_primary = 1 AND is_deleted = 0
          GROUP BY room_id
        ) AS primary_capacity ON primary_capacity.room_id = r.room_id
        WHERE r.room_id = ? AND r.is_deleted = 0
      `, [roomId])
      const catalogRoom = (roomRows as Array<Record<string, unknown>>)[0]
      if (!catalogRoom) return { success: false, message: 'Выбранная аудитория не найдена в аудиторном фонде.' }
      roomText = boundedText(catalogRoom.room_name, 'Аудитория', 150, true)
      roomCapacity = boundedInteger(catalogRoom.capacity, 'Вместимость аудитории', 0, 2147483647, true)
      buildingId = boundedInteger(catalogRoom.building_id, 'Здание', 1, 2147483647, true)
    }
    const subjectText = boundedText(input.subjectText, 'Дисциплина', 500, true)
    const classTypeText = boundedText(input.classTypeText, 'Тип занятия', 200)
    const teacherText = boundedText(input.teacherText, 'Преподаватель', 500)
    const weekParity = boundedInteger(input.weekParity, 'Периодичность', 0, 2)!
    const startWeek = boundedInteger(input.startWeek, 'Начальная неделя', 1, 255, true)
    const endWeek = boundedInteger(input.endWeek, 'Конечная неделя', 1, 255, true)
    if (startWeek != null && endWeek != null && startWeek > endWeek) return { success: false, message: 'Конечная неделя должна быть не раньше начальной.' }
    const groups = uniqueGroups(input.groups)
    const groupsText = groups.map((group) => group.name).join(', ')

    const pool = await getSchedTmpDbPool()
    const loadResult = await pool.request()
      .input('load_id', sql.BigInt, loadId)
      .input('load_pool_id', sql.BigInt, loadPoolId)
      .query(`
        SELECT load_item.id
        FROM dbo.Loads AS load_item
        INNER JOIN dbo.LoadPools AS load_pool ON load_pool.id = load_item.load_pool_id
        WHERE load_item.id = @load_id
          AND load_item.load_pool_id = @load_pool_id
          AND load_pool.status = 1
          AND ISNULL(load_item.load_kind, N'') NOT LIKE N'АИС ·%'
      `)
    if (!loadResult.recordset.length) return { success: false, message: 'Изменять можно только занятие активного пула.' }

    if (id != null) {
      const lessonResult = await pool.request()
        .input('lesson_id', sql.BigInt, id)
        .input('load_pool_id', sql.BigInt, loadPoolId)
        .query(`SELECT lesson.id FROM dbo.Lessons AS lesson INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id WHERE lesson.id = @lesson_id AND load_item.load_pool_id = @load_pool_id AND ISNULL(load_item.load_kind, N'') NOT LIKE N'АИС ·%'`)
      if (!lessonResult.recordset.length) return { success: false, message: 'Занятие не найдено в выбранном пуле.' }
    }

    const bindingSchemaResult = await pool.request().query("SELECT CASE WHEN OBJECT_ID(N'dbo.RoomOccupancyRoomBinding', N'U') IS NULL THEN 0 ELSE 1 END AS is_installed")
    const bindingInstalled = Boolean(Number(bindingSchemaResult.recordset[0]?.is_installed))
    const bindingJoin = bindingInstalled
      ? 'LEFT JOIN dbo.RoomOccupancyRoomBinding AS other_binding ON other_binding.is_active = 1 AND other_lesson.room_id IS NULL AND other_binding.source_room_key = LOWER(LTRIM(RTRIM(other_lesson.room_text)))'
      : ''
    const effectiveOtherRoomId = bindingInstalled ? 'COALESCE(other_lesson.room_id, other_binding.room_id)' : 'other_lesson.room_id'

    const conflictResult = await pool.request()
      .input('lesson_id', sql.BigInt, id)
      .input('load_pool_id', sql.BigInt, loadPoolId)
      .input('day_of_week', sql.TinyInt, dayOfWeek)
      .input('start_time', sql.NVarChar(5), startTime)
      .input('end_time', sql.NVarChar(5), endTime)
      .input('room_id', sql.Int, roomId)
      .input('room_text', sql.NVarChar(150), roomText)
      .input('week_parity', sql.TinyInt, weekParity)
      .input('start_week', sql.TinyInt, startWeek)
      .input('end_week', sql.TinyInt, endWeek)
      .query(`
        SELECT COUNT(*) AS conflict_count
        FROM dbo.Lessons AS other_lesson
        INNER JOIN dbo.Loads AS other_load ON other_load.id = other_lesson.load_id
        ${bindingJoin}
        WHERE other_load.load_pool_id = @load_pool_id
          AND (@lesson_id IS NULL OR other_lesson.id <> @lesson_id)
          AND other_lesson.day_of_week = @day_of_week
          AND other_lesson.start_time < CONVERT(time(0), @end_time)
          AND other_lesson.end_time > CONVERT(time(0), @start_time)
          AND (
            (@room_id IS NOT NULL AND ${effectiveOtherRoomId} = @room_id)
            OR (@room_id IS NULL AND other_lesson.room_id IS NULL AND LOWER(LTRIM(RTRIM(other_lesson.room_text))) = LOWER(@room_text))
          )
          AND (other_lesson.week_parity = 0 OR @week_parity = 0 OR other_lesson.week_parity = @week_parity)
          AND ISNULL(other_lesson.start_week, 1) <= ISNULL(@end_week, 255)
          AND ISNULL(other_lesson.end_week, 255) >= ISNULL(@start_week, 1)
      `)
    const conflictCount = Number(conflictResult.recordset[0]?.conflict_count ?? 0)
    if (conflictCount > 0 && !input.confirmConflict) {
      return { success: false, conflict: true, message: `В этой аудитории найдено пересечений: ${conflictCount}. Всё равно сохранить?` }
    }

    const transaction = new sql.Transaction(pool)
    await transaction.begin()
    try {
      const request = new sql.Request(transaction)
        .input('lesson_id', sql.BigInt, id)
        .input('load_id', sql.BigInt, loadId)
        .input('day_of_week', sql.TinyInt, dayOfWeek)
        .input('start_time', sql.NVarChar(5), startTime)
        .input('end_time', sql.NVarChar(5), endTime)
        .input('pair_no', sql.TinyInt, pairNo)
        .input('room_id', sql.Int, roomId)
        .input('room_text', sql.NVarChar(150), roomText)
        .input('room_capacity', sql.Int, roomCapacity)
        .input('building_id', sql.Int, buildingId)
        .input('subject_text', sql.NVarChar(500), subjectText)
        .input('class_type_text', sql.NVarChar(200), classTypeText || null)
        .input('teacher_text', sql.NVarChar(500), teacherText || null)
        .input('groups_text', sql.NVarChar(1000), groupsText || null)
        .input('week_parity', sql.TinyInt, weekParity)
        .input('start_week', sql.TinyInt, startWeek)
        .input('end_week', sql.TinyInt, endWeek)
      const savedResult = id == null
        ? await request.query(`
            INSERT INTO dbo.Lessons (
              load_id, day_of_week, start_time, end_time, pair_no,
              room_id, room_text, room_capacity, building_id,
              subject_id, subject_text, class_type_id, class_type_text,
              teacher_id, teacher_text, groups_text, week_parity, start_week, end_week
            )
            OUTPUT INSERTED.id
            VALUES (
              @load_id, @day_of_week, CONVERT(time(0), @start_time), CONVERT(time(0), @end_time), @pair_no,
              @room_id, @room_text, @room_capacity, @building_id,
              NULL, @subject_text, NULL, @class_type_text,
              NULL, @teacher_text, @groups_text, @week_parity, @start_week, @end_week
            )
          `)
        : await request.query(`
            UPDATE dbo.Lessons
            SET load_id = @load_id,
                day_of_week = @day_of_week,
                start_time = CONVERT(time(0), @start_time),
                end_time = CONVERT(time(0), @end_time),
                pair_no = @pair_no,
                room_id = @room_id,
                room_text = @room_text,
                room_capacity = @room_capacity,
                building_id = @building_id,
                subject_id = CASE WHEN subject_text = @subject_text THEN subject_id ELSE NULL END,
                subject_text = @subject_text,
                class_type_id = CASE WHEN ISNULL(class_type_text, N'') = ISNULL(@class_type_text, N'') THEN class_type_id ELSE NULL END,
                class_type_text = @class_type_text,
                teacher_id = CASE WHEN ISNULL(teacher_text, N'') = ISNULL(@teacher_text, N'') THEN teacher_id ELSE NULL END,
                teacher_text = @teacher_text,
                groups_text = @groups_text,
                week_parity = @week_parity,
                start_week = @start_week,
                end_week = @end_week
            OUTPUT INSERTED.id
            WHERE id = @lesson_id
          `)
      const savedId = Number(savedResult.recordset[0]?.id)
      if (!Number.isSafeInteger(savedId) || savedId <= 0) throw new Error('Не удалось сохранить занятие.')

      const groupRequest = new sql.Request(transaction).input('lesson_id', sql.BigInt, savedId)
      await groupRequest.query('DELETE FROM dbo.LessonGroups WHERE lesson_id = @lesson_id')
      for (const group of groups) {
        await new sql.Request(transaction)
          .input('lesson_id', sql.BigInt, savedId)
          .input('group_id', sql.Int, group.groupId)
          .input('group_name', sql.NVarChar(150), group.name)
          .input('students_count', sql.Int, group.studentsCount)
          .query('INSERT INTO dbo.LessonGroups (lesson_id, group_id, group_name, students_count) VALUES (@lesson_id, @group_id, @group_name, @students_count)')
      }
      const lessonResult = await new sql.Request(transaction)
        .input('lesson_id', sql.BigInt, savedId)
        .query(`
          SELECT
            lesson.id,
            lesson.load_id,
            load_item.faculty_id,
            load_item.kurs AS course,
            load_item.bell_schema_id,
            lesson.day_of_week,
            CONVERT(CHAR(5), lesson.start_time, 108) AS start_time,
            CONVERT(CHAR(5), lesson.end_time, 108) AS end_time,
            lesson.pair_no,
            lesson.room_id,
            NULLIF(LTRIM(RTRIM(lesson.room_text)), N'') AS room_text,
            lesson.room_capacity,
            lesson.building_id,
            lesson.subject_id,
            NULLIF(LTRIM(RTRIM(lesson.subject_text)), N'') AS subject_text,
            lesson.class_type_id,
            NULLIF(LTRIM(RTRIM(lesson.class_type_text)), N'') AS class_type_text,
            lesson.teacher_id,
            NULLIF(LTRIM(RTRIM(lesson.teacher_text)), N'') AS teacher_text,
            NULLIF(LTRIM(RTRIM(lesson.groups_text)), N'') AS groups_text,
            lesson.week_parity,
            lesson.start_week,
            lesson.end_week,
            (
              SELECT SUM(group_item.students_count)
              FROM dbo.LessonGroups AS group_item
              WHERE group_item.lesson_id = lesson.id
            ) AS students_count
          FROM dbo.Lessons AS lesson
          INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id
          WHERE lesson.id = @lesson_id
        `)
      const savedLesson = lessonResult.recordset[0] ? mapLesson(lessonResult.recordset[0]) : null
      if (!savedLesson) throw new Error('Не удалось получить сохранённое занятие.')
      await transaction.commit()
      return { success: true, id: savedId, lesson: savedLesson, message: id == null ? 'Занятие создано.' : 'Занятие сохранено.' }
    } catch (error) {
      await transaction.rollback()
      throw error
    }
  } catch (error) {
    console.error('saveRoomOccupancyLesson error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось сохранить занятие.' }
  }
}

export async function deleteRoomOccupancyLesson(lessonIdValue: number, loadPoolIdValue: number): Promise<RoomOccupancyLessonActionResult> {
  try {
    await authorize({ permission: 'schedule.edit', resource: { type: 'university' } })
    const lessonId = positiveInteger(lessonIdValue)
    const loadPoolId = positiveInteger(loadPoolIdValue)
    if (lessonId == null || loadPoolId == null) return { success: false, message: 'Некорректное занятие.' }
    const pool = await getSchedTmpDbPool()
    const result = await pool.request()
      .input('lesson_id', sql.BigInt, lessonId)
      .input('load_pool_id', sql.BigInt, loadPoolId)
      .query(`
        DELETE lesson
        OUTPUT DELETED.id
        FROM dbo.Lessons AS lesson
        INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id
        INNER JOIN dbo.LoadPools AS load_pool ON load_pool.id = load_item.load_pool_id
        WHERE lesson.id = @lesson_id
          AND load_item.load_pool_id = @load_pool_id
          AND load_pool.status = 1
          AND ISNULL(load_item.load_kind, N'') NOT LIKE N'АИС ·%'
      `)
    if (!result.recordset.length) return { success: false, message: 'Занятие не найдено.' }
    return { success: true, id: lessonId, lesson: null, message: 'Занятие удалено.' }
  } catch (error) {
    console.error('deleteRoomOccupancyLesson error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось удалить занятие.' }
  }
}
