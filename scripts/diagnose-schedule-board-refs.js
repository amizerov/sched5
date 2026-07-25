const { readFile } = require('node:fs/promises')
const path = require('node:path')
const { loadEnvConfig } = require('@next/env')
const sql = require('mssql')

loadEnvConfig(process.cwd())

const seriesId = Number(process.argv[2] || 1186)
const conflictingScheduleId = Number(process.argv[3] || 0)

async function main() {
  const pool = await new sql.ConnectionPool({
    server: process.env.DB_SERVER,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.MSU_SCHED_DB_NAME || 'msu_sched',
    connectionTimeout: 30_000,
    requestTimeout: 60_000,
    options: {
      encrypt: false,
      trustServerCertificate: true
    }
  }).connect()

  try {
    const contextResult = await pool.request()
      .input('series_id', sql.Int, seriesId)
      .query(`
        SELECT TOP (1)
          series.id AS series_id,
          series.timetable_id,
          faculty.NFirm AS faculty_id,
          timetable.academic_year,
          CASE WHEN LOWER(timetable.period_name) LIKE N'%весен%' THEN 2 ELSE 1 END AS semester
        FROM dbo.Series AS series
        INNER JOIN dbo.Timetable AS timetable ON timetable.id = series.timetable_id
        INNER JOIN dbo.Facultet AS faculty ON faculty.id = timetable.facultet_id
        WHERE series.id = @series_id;

        SELECT
          schedule.id,
          schedule.startDt,
          schedule.endDt,
          schedule.paraNum,
          CONVERT(varchar(16), CONVERT(varbinary(8), schedule.row_version), 2) AS row_version,
          DATALENGTH(schedule.row_version) AS version_bytes
        FROM dbo.Schedule AS schedule
        WHERE schedule.series_id = @series_id
        ORDER BY schedule.startDt, schedule.id;
      `)

    const context = contextResult.recordsets[0][0]
    console.log('Series context:', context || null)
    console.table(contextResult.recordsets[1])

    if (Number.isSafeInteger(conflictingScheduleId) && conflictingScheduleId > 0) {
      const conflictResult = await pool.request()
        .input('schedule_id', sql.Int, conflictingScheduleId)
        .query(`
          SELECT
            schedule.id AS schedule_id,
            schedule.series_id,
            series.[Name] AS series_name,
            series.timetable_id,
            schedule.startDt,
            schedule.endDt,
            schedule.paraNum,
            schedule.room_id,
            COALESCE(NULLIF(LTRIM(RTRIM(schedule.room_name)), N''), room.[Number]) AS room_name,
            COALESCE(link.prepod_id, schedule.prepod_id) AS prepod_id,
            prepod.[Name] AS prepod_name,
            audience_link.audience_id,
            audience.[Name] AS audience_name
          FROM dbo.Schedule AS schedule
          INNER JOIN dbo.Series AS series
            ON series.id = schedule.series_id
          LEFT JOIN dbo.Room AS room
            ON room.id = schedule.room_id
          LEFT JOIN dbo.x_Schedule_Prepod AS link
            ON link.schedule_id = schedule.id
          LEFT JOIN dbo.Prepod AS prepod
            ON prepod.id = COALESCE(link.prepod_id, schedule.prepod_id)
          LEFT JOIN dbo.x_Schedule_Audience AS audience_link
            ON audience_link.schedule_id = schedule.id
          LEFT JOIN dbo.Audience AS audience
            ON audience.id = audience_link.audience_id
          WHERE schedule.id = @schedule_id;
        `)
      console.log(`Conflicting Schedule ${conflictingScheduleId}:`)
      console.table(conflictResult.recordset)
    }

    if (!context) return

    const boardSql = await readFile(
      path.join(process.cwd(), 'sql', 'fetch_schedule_board.sql'),
      'utf8'
    )
    const boardResult = await pool.request()
      .input('faculty_id', sql.Int, context.faculty_id)
      .input('timetable_id', sql.Int, context.timetable_id)
      .input('academic_year', sql.NVarChar(20), context.academic_year)
      .input('semester', sql.Int, context.semester)
      .input('week', sql.Int, null)
      .query(boardSql)

    const eventRows = boardResult.recordsets[3] || []
    console.table(eventRows
      .filter((row) => Number(row.series_id) === seriesId)
      .map((row) => ({
        schedule_id: row.schedule_id,
        series_id: row.series_id,
        audience_id: row.audience_id,
        teacher_id: row.teacher_id,
        day_of_week: row.day_of_week,
        pair_number: row.pair_number,
        schedule_refs: row.schedule_refs,
        schedule_refs_type: Buffer.isBuffer(row.schedule_refs)
          ? 'Buffer'
          : typeof row.schedule_refs
      })))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
