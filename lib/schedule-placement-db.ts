import sql from 'mssql'
import { getDbPool } from '@/lib/db'
import { getRoomOptions } from '@/lib/rooms'
import {
  buildPlacementCheck,
  parseRoomCapacity,
  positivePlacementCount,
  resolveListenerCount,
  type PlacementCheck,
  type PlacementConflictRow
} from '@/lib/schedule-placement'

interface RequestProvider {
  request(): sql.Request
}

export interface CheckPlacementInput {
  scheduleId?: number | null
  seriesId?: number | null
  startDt: Date
  endDt: Date
  roomId?: number | null
  roomName?: string | null
  teacherIds: number[]
  audienceIds: number[]
  facultyId?: number | null
  listenerCountFallback?: number | null
  roomCapacityFallback?: number | null
}

function positiveIds(values: Array<number | string | null | undefined>): number[] {
  return Array.from(new Set(values
    .map((value) => Number(value))
    .filter((value) => Number.isSafeInteger(value) && value > 0)))
}

function idsXml(values: number[], elementName: string): string {
  return `<ids>${values.map((value) => `<${elementName} id="${value}" />`).join('')}</ids>`
}

async function getRoomCapacity(
  roomId: number | null,
  facultyId?: number | null,
  roomName?: string | null,
  fallback?: number | null
): Promise<number | null> {
  const suppliedCapacity = positivePlacementCount(fallback)
  const labelCapacity = parseRoomCapacity(roomName)
  if (roomId == null) return suppliedCapacity ?? labelCapacity

  try {
    const rooms = await getRoomOptions(facultyId == null ? undefined : facultyId)
    const room = rooms.find((candidate) => Number(candidate.id) === roomId)
    return positivePlacementCount(room?.capacity) ?? suppliedCapacity ?? labelCapacity
  } catch (error) {
    console.warn('Room capacity check skipped because the room catalog is unavailable', error)
    return suppliedCapacity ?? labelCapacity
  }
}

export async function checkPlacement(
  input: CheckPlacementInput,
  provider?: RequestProvider
): Promise<PlacementCheck> {
  const db = provider ?? await getDbPool()
  const teacherIds = positiveIds(input.teacherIds)
  const audienceIds = positiveIds(input.audienceIds)
  const scheduleId = Number.isSafeInteger(Number(input.scheduleId)) && Number(input.scheduleId) > 0
    ? Number(input.scheduleId)
    : null
  const roomId = Number.isSafeInteger(Number(input.roomId)) && Number(input.roomId) > 0
    ? Number(input.roomId)
    : null

  const request = db.request()
    .input('schedule_id', sql.Int, scheduleId)
    .input('start_dt', sql.DateTime2, input.startDt)
    .input('end_dt', sql.DateTime2, input.endDt)
    .input('room_id', sql.Int, roomId)
    .input('teacher_ids_xml', sql.NVarChar(sql.MAX), idsXml(teacherIds, 'teacher'))
    .input('audience_ids_xml', sql.NVarChar(sql.MAX), idsXml(audienceIds, 'audience'))

  const result = await request.query(`
    SET NOCOUNT ON;

    DECLARE @TeacherIds TABLE (id INT NOT NULL PRIMARY KEY);
    DECLARE @AudienceIds TABLE (id INT NOT NULL PRIMARY KEY);
    DECLARE @CandidateStudents TABLE (student_id INT NOT NULL PRIMARY KEY);
    DECLARE @teacher_document XML = CONVERT(XML, @teacher_ids_xml);
    DECLARE @audience_document XML = CONVERT(XML, @audience_ids_xml);

    INSERT INTO @TeacherIds (id)
    SELECT DISTINCT CONVERT(INT, teacher.node.value('(@id)[1]', 'NVARCHAR(20)'))
    FROM @teacher_document.nodes('/ids/teacher') AS teacher(node)
    WHERE CONVERT(INT, teacher.node.value('(@id)[1]', 'NVARCHAR(20)')) > 0;

    INSERT INTO @AudienceIds (id)
    SELECT DISTINCT CONVERT(INT, audience.node.value('(@id)[1]', 'NVARCHAR(20)'))
    FROM @audience_document.nodes('/ids/audience') AS audience(node)
    WHERE CONVERT(INT, audience.node.value('(@id)[1]', 'NVARCHAR(20)')) > 0;

    INSERT INTO @CandidateStudents (student_id)
    SELECT member.student_id
    FROM (
      SELECT directMember.student_id
      FROM @AudienceIds AS selected
      INNER JOIN msu_sched.dbo.AudienceMember AS directMember
        ON directMember.audience_id = selected.id

      UNION

      SELECT childMember.student_id
      FROM @AudienceIds AS selected
      INNER JOIN msu_sched.dbo.AudiencePart AS part
        ON part.parent_audience_id = selected.id
      INNER JOIN msu_sched.dbo.AudienceMember AS childMember
        ON childMember.audience_id = part.child_audience_id
    ) AS member;

    SELECT
      COUNT(*) AS actual_listener_count,
      COALESCE((
        SELECT SUM(CASE WHEN audience.expected_count > 0 THEN audience.expected_count ELSE 0 END)
        FROM @AudienceIds AS selected
        INNER JOIN msu_sched.dbo.Audience AS audience ON audience.id = selected.id
      ), 0) AS expected_listener_count
    FROM @CandidateStudents;

    ;WITH OtherTeachers AS (
      SELECT link.schedule_id, link.prepod_id
      FROM msu_sched.dbo.x_Schedule_Prepod AS link

      UNION

      SELECT schedule.id, schedule.prepod_id
      FROM msu_sched.dbo.Schedule AS schedule
      WHERE schedule.prepod_id IS NOT NULL
    ),
    OtherAudiences AS (
      SELECT link.schedule_id, link.audience_id
      FROM msu_sched.dbo.x_Schedule_Audience AS link
    ),
    OtherStudents AS (
      SELECT link.schedule_id, member.student_id
      FROM msu_sched.dbo.x_Schedule_Audience AS link
      INNER JOIN msu_sched.dbo.AudienceMember AS member
        ON member.audience_id = link.audience_id

      UNION

      SELECT link.schedule_id, member.student_id
      FROM msu_sched.dbo.x_Schedule_Audience AS link
      INNER JOIN msu_sched.dbo.AudiencePart AS part
        ON part.parent_audience_id = link.audience_id
      INNER JOIN msu_sched.dbo.AudienceMember AS member
        ON member.audience_id = part.child_audience_id
    )
    SELECT
      schedule.id AS schedule_id,
      COALESCE(NULLIF(LTRIM(RTRIM(series.[Name])), N''), CONCAT(N'Серия #', schedule.series_id)) AS series_name,
      schedule.startDt AS start_dt,
      schedule.endDt AS end_dt,
      CASE WHEN @room_id IS NOT NULL AND schedule.room_id = @room_id THEN 1 ELSE 0 END AS room_conflict,
      teacherConflict.overlap_count AS teacher_overlap_count,
      studentConflict.overlap_count AS student_overlap_count,
      audienceConflict.overlap_count AS audience_overlap_count
    FROM msu_sched.dbo.Schedule AS schedule
    LEFT JOIN msu_sched.dbo.Series AS series ON series.id = schedule.series_id
    OUTER APPLY (
      SELECT COUNT(*) AS overlap_count
      FROM OtherTeachers AS other
      INNER JOIN @TeacherIds AS selected ON selected.id = other.prepod_id
      WHERE other.schedule_id = schedule.id
    ) AS teacherConflict
    OUTER APPLY (
      SELECT COUNT(*) AS overlap_count
      FROM OtherStudents AS other
      INNER JOIN @CandidateStudents AS selected ON selected.student_id = other.student_id
      WHERE other.schedule_id = schedule.id
    ) AS studentConflict
    OUTER APPLY (
      SELECT COUNT(*) AS overlap_count
      FROM OtherAudiences AS other
      INNER JOIN @AudienceIds AS selected ON selected.id = other.audience_id
      WHERE other.schedule_id = schedule.id
    ) AS audienceConflict
    WHERE schedule.startDt < @end_dt
      AND schedule.endDt > @start_dt
      AND (@schedule_id IS NULL OR schedule.id <> @schedule_id)
      AND (
        (@room_id IS NOT NULL AND schedule.room_id = @room_id)
        OR teacherConflict.overlap_count > 0
        OR studentConflict.overlap_count > 0
        OR audienceConflict.overlap_count > 0
      )
    ORDER BY schedule.startDt, schedule.id;
  `)

  const recordsets = result.recordsets as unknown as any[][]
  const countRow = recordsets[0]?.[0] as {
    actual_listener_count?: number
    expected_listener_count?: number
  } | undefined
  const actualListenerCount = Number(countRow?.actual_listener_count) || 0
  const expectedListenerCount = Number(countRow?.expected_listener_count) || 0
  const listenerCount = resolveListenerCount(
    actualListenerCount,
    expectedListenerCount,
    input.listenerCountFallback
  )

  const conflicts: PlacementConflictRow[] = (recordsets[1] ?? []).map((row: any) => ({
    scheduleId: Number(row.schedule_id),
    seriesName: String(row.series_name ?? ''),
    startDt: row.start_dt,
    endDt: row.end_dt,
    roomConflict: Boolean(row.room_conflict),
    teacherOverlapCount: Number(row.teacher_overlap_count) || 0,
    studentOverlapCount: Number(row.student_overlap_count) || 0,
    audienceOverlapCount: Number(row.audience_overlap_count) || 0
  }))

  const roomCapacity = await getRoomCapacity(
    roomId,
    input.facultyId,
    input.roomName,
    input.roomCapacityFallback
  )

  return buildPlacementCheck({
    startDt: input.startDt,
    endDt: input.endDt,
    roomId,
    roomName: input.roomName,
    teacherIds,
    audienceIds,
    listenerCount,
    roomCapacity,
    conflicts
  })
}
