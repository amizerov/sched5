const { readFile } = require('node:fs/promises')
const path = require('node:path')
const { loadEnvConfig } = require('@next/env')
const sql = require('mssql')

loadEnvConfig(process.cwd())

const seriesId = Number(process.argv[2] || 1186)
const pairTimes = [
  ['08:30', '10:00'],
  ['10:15', '11:45'],
  ['12:00', '13:30'],
  ['14:15', '15:45'],
  ['16:00', '17:30'],
  ['17:45', '19:15']
]

function idsXml(values, elementName) {
  return `<ids>${values.map((value) => `<${elementName} id="${value}" />`).join('')}</ids>`
}

function atTime(source, value) {
  const [hours, minutes] = value.split(':').map(Number)
  const result = new Date(source)
  result.setHours(hours, minutes, 0, 0)
  return result
}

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
    const data = await pool.request()
      .input('series_id', sql.Int, seriesId)
      .query(`
        SELECT
          schedule.id,
          schedule.series_id,
          series.timetable_id,
          schedule.startDt,
          schedule.endDt,
          schedule.room_id,
          schedule.room_name
        FROM dbo.Schedule AS schedule
        INNER JOIN dbo.Series AS series ON series.id = schedule.series_id
        WHERE schedule.series_id = @series_id
        ORDER BY schedule.startDt, schedule.id;

        SELECT DISTINCT
          schedule.id AS schedule_id,
          COALESCE(link.prepod_id, schedule.prepod_id) AS prepod_id
        FROM dbo.Schedule AS schedule
        LEFT JOIN dbo.x_Schedule_Prepod AS link ON link.schedule_id = schedule.id
        WHERE schedule.series_id = @series_id
          AND COALESCE(link.prepod_id, schedule.prepod_id) IS NOT NULL;

        SELECT DISTINCT
          schedule.id AS schedule_id,
          COALESCE(schedule_link.audience_id, series_link.audience_id) AS audience_id
        FROM dbo.Schedule AS schedule
        LEFT JOIN dbo.x_Schedule_Audience AS schedule_link
          ON schedule_link.schedule_id = schedule.id
        LEFT JOIN dbo.x_Series_Audience AS series_link
          ON series_link.series_id = schedule.series_id
        WHERE schedule.series_id = @series_id
          AND COALESCE(schedule_link.audience_id, series_link.audience_id) IS NOT NULL;
      `)

    const rows = data.recordsets[0] || []
    if (rows.length === 0) throw new Error(`Серия ${seriesId} не содержит занятий.`)

    const teachersBySchedule = new Map()
    for (const row of data.recordsets[1] || []) {
      const values = teachersBySchedule.get(Number(row.schedule_id)) || []
      values.push(Number(row.prepod_id))
      teachersBySchedule.set(Number(row.schedule_id), values)
    }
    const audiencesBySchedule = new Map()
    for (const row of data.recordsets[2] || []) {
      const values = audiencesBySchedule.get(Number(row.schedule_id)) || []
      values.push(Number(row.audience_id))
      audiencesBySchedule.set(Number(row.schedule_id), values)
    }

    const sqlFile = await readFile(
      path.join(process.cwd(), 'sql', 'check_schedule_placement.sql'),
      'utf8'
    )
    const marker = '-- APP_QUERY_BEGIN'
    const query = sqlFile.slice(sqlFile.indexOf(marker) + marker.length).trim()
    const results = []

    for (let pairIndex = 0; pairIndex < pairTimes.length; pairIndex += 1) {
      const conflicts = []
      for (const row of rows) {
        const sourceDate = new Date(row.startDt)
        const startDt = atTime(sourceDate, pairTimes[pairIndex][0])
        const endDt = atTime(sourceDate, pairTimes[pairIndex][1])
        const result = await pool.request()
          .input('schedule_id', sql.Int, Number(row.id))
          .input('series_id', sql.Int, Number(row.series_id))
          .input('timetable_id', sql.Int, Number(row.timetable_id))
          .input('start_dt', sql.DateTime2, startDt)
          .input('end_dt', sql.DateTime2, endDt)
          .input('room_id', sql.Int, Number(row.room_id))
          .input(
            'teacher_ids_xml',
            sql.NVarChar(sql.MAX),
            idsXml(teachersBySchedule.get(Number(row.id)) || [], 'teacher')
          )
          .input(
            'audience_ids_xml',
            sql.NVarChar(sql.MAX),
            idsXml(audiencesBySchedule.get(Number(row.id)) || [], 'audience')
          )
          .query(query)

        for (const conflict of result.recordsets[1] || []) {
          conflicts.push({
            moved_schedule_id: Number(row.id),
            date: startDt.toISOString().slice(0, 10),
            conflicting_schedule_id: Number(conflict.schedule_id),
            conflicting_series: conflict.series_name,
            room: Boolean(conflict.room_conflict),
            teachers: Number(conflict.teacher_overlap_count) || 0,
            students: Number(conflict.student_overlap_count) || 0,
            audiences: Number(conflict.audience_overlap_count) || 0
          })
        }
      }

      results.push({
        pair: pairIndex + 1,
        time: pairTimes[pairIndex].join('–'),
        allowed: conflicts.length === 0,
        conflict_count: conflicts.length,
        first_conflicts: conflicts.slice(0, 5)
      })
    }

    console.dir(results, { depth: null })
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
