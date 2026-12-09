const fs = require('node:fs')
const path = require('node:path')
const sql = require('mssql')

function loadDotEnv() {
  const file = path.join(process.cwd(), '.env')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (!match || process.env[match[1]]) continue
    process.env[match[1]] = match[2].replace(/^"|"$/g, '')
  }
}

loadDotEnv()

const timetableIds = (process.argv.find((arg) => arg.startsWith('--timetable='))?.split('=')[1] || '2211,2216')
  .split(',').map(Number).filter((value) => Number.isInteger(value) && value > 0)
const reportPath = process.argv.find((arg) => arg.startsWith('--report='))?.split('=')[1]
  || path.join(process.cwd(), 'docs', 'reports', 'group-coverage-c1-real-data.md')
const idList = timetableIds.length ? timetableIds.join(',') : '2211,2216'

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  server: process.env.DB_SERVER,
  database: process.env.MSU_SCHED_DB_NAME || 'msu_sched',
  connectionTimeout: 30000,
  requestTimeout: 180000,
  options: { encrypt: false, trustServerCertificate: true, useUTC: false }
}

const query = `
SET NOCOUNT ON;

SELECT t.id AS timetable_id, t.[name] AS timetable_name, t.facultet_id AS faculty_id,
       t.educplan_id, t.start_date, t.end_date, t.created_at
FROM dbo.Timetable AS t
WHERE t.id IN (${idList})
   OR (t.facultet_id = 3 AND t.created_at >= CONVERT(datetime, '2026-12-01', 120));

SELECT DISTINCT pl.id AS load_id, pl.series_id, pl.nfirm AS faculty_id,
       s.timetable_id, pl.educ_plan_id, pl.sub_plan_id, pl.comp_term_id,
       pl.subject_id, pl.class_type_id, pl.hours_per_week, pl.weeks_count,
       s.[Name] AS series_name, COALESCE(localSubject.[Name], sn.Full_Subject_Name) AS discipline
FROM dbo.x_Series_PlanLoad AS pl
INNER JOIN dbo.Series AS s ON s.id = pl.series_id
LEFT JOIN dbo.Subject AS localSubject ON localSubject.id = pl.subject_id
LEFT JOIN NewStud.dbo.Subject_Name AS sn
  ON sn.NFirm = pl.nfirm AND sn.PrK_Subject_Name = pl.subject_id
WHERE s.timetable_id IN (${idList})
   OR (s.timetable_id IN (SELECT id FROM dbo.Timetable WHERE facultet_id = 3 AND created_at >= CONVERT(datetime, '2026-12-01', 120)));

SELECT DISTINCT a.id AS audience_id, a.AudienceType AS audience_type,
       a.parent_audience_id, part.parent_audience_id AS part_parent_audience_id,
       ap.plan_id, asp.subplan_id,
       ag.group_id, ag.group_owner, a.timetable_id, a.faculty_id
FROM dbo.Audience AS a
LEFT JOIN dbo.AudiencePlan AS ap ON ap.audience_id = a.id
LEFT JOIN dbo.AudienceSubplan AS asp ON asp.audience_id = a.id
LEFT JOIN dbo.AudienceGroup AS ag ON ag.audience_id = a.id
LEFT JOIN dbo.AudiencePart AS part ON part.child_audience_id = a.id
WHERE ISNULL(a.is_active, 1) = 1
  AND (a.timetable_id IN (${idList})
    OR a.timetable_id IN (SELECT id FROM dbo.Timetable WHERE facultet_id = 3 AND created_at >= CONVERT(datetime, '2026-12-01', 120)));

SELECT DISTINCT pl.id AS load_id, sa.series_id, sa.audience_id
FROM dbo.x_Series_PlanLoad AS pl
INNER JOIN dbo.Series AS s ON s.id = pl.series_id
INNER JOIN dbo.x_Series_Audience AS sa ON sa.series_id = pl.series_id
WHERE s.timetable_id IN (${idList})
   OR s.timetable_id IN (SELECT id FROM dbo.Timetable WHERE facultet_id = 3 AND created_at >= CONVERT(datetime, '2026-12-01', 120))
UNION
SELECT pl.id, pl.series_id, pl.audience_id
FROM dbo.x_Series_PlanLoad AS pl
INNER JOIN dbo.Series AS s ON s.id = pl.series_id
WHERE pl.audience_id IS NOT NULL
  AND (s.timetable_id IN (${idList})
    OR s.timetable_id IN (SELECT id FROM dbo.Timetable WHERE facultet_id = 3 AND created_at >= CONVERT(datetime, '2026-12-01', 120)));

SELECT DISTINCT pl.id AS load_id, sch.id AS schedule_id, sch.series_id,
       xsa.audience_id, sch.is_cancelled,
       CAST(COALESCE(slot.academic_hours,
         CASE WHEN ABS(DATEDIFF(MINUTE, sch.startDt, sch.endDt)
                   - ROUND(DATEDIFF(MINUTE, sch.startDt, sch.endDt) / 45.0, 0) * 45) <= 5
              THEN ROUND(DATEDIFF(MINUTE, sch.startDt, sch.endDt) / 45.0, 0)
              ELSE DATEDIFF(MINUTE, sch.startDt, sch.endDt) / 45.0 END) AS decimal(10,2)) AS academic_hours,
       sch.startDt, sch.endDt
FROM dbo.x_Series_PlanLoad AS pl
INNER JOIN dbo.Series AS s ON s.id = pl.series_id
INNER JOIN dbo.Schedule AS sch ON sch.series_id = pl.series_id
LEFT JOIN dbo.SeriesSlot AS slot ON slot.id = sch.series_slot_id
LEFT JOIN dbo.x_Schedule_Audience AS xsa ON xsa.schedule_id = sch.id
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
WHERE (s.timetable_id IN (${idList})
    OR s.timetable_id IN (SELECT id FROM dbo.Timetable WHERE facultet_id = 3 AND created_at >= CONVERT(datetime, '2026-12-01', 120)))
  AND sch.startDt >= t.start_date
  AND sch.startDt < DATEADD(day, 1, t.end_date);
`

function groupBy(rows, key) {
  const result = new Map()
  for (const row of rows) {
    const value = row[key]
    const items = result.get(value) || []
    items.push(row)
    result.set(value, items)
  }
  return result
}

function format(value) {
  return value == null ? '—' : String(value).replaceAll('|', '\\|').replaceAll('\n', ' ')
}

function classTypeName(value) {
  return ({ 1: 'Лекция', 2: 'Семинар', 3: 'Лабораторная', 4: 'Практика' })[Number(value)] || `Вид ${value}`
}

async function main() {
  const pool = await sql.connect(config)
  try {
    const result = await pool.request().query(query)
    const [timetableRows, loadRows, audienceRows, seriesAudienceRows, scheduleRows] = result.recordsets
    const resolver = (await import('../lib/group-coverage-resolver.ts')).resolveGroupCoverageInput
    const calculator = (await import('../lib/group-load-coverage.ts')).calculateGroupLoadCoverage
    const audiencesByTimetable = groupBy(audienceRows, 'timetable_id')
    const seriesAudiencesByLoad = groupBy(seriesAudienceRows, 'load_id')
    const schedulesByLoad = groupBy(scheduleRows, 'load_id')
    const lines = [
      '# Диагностика группового покрытия — C1', '',
      `Дата запуска: ${new Date().toISOString()}`, '',
      'Режим: read-only; рабочий план и данные БД не изменялись.', '',
      '## Методика', '',
      'Целевые группы разрешаются по локальным AudiencePlan/AudienceSubplan/AudiencePart/AudienceGroup. Численность студентов не участвует в формуле. Фактические часы берутся из Schedule, с приоритетом SeriesSlot.academic_hours и исключением отменённых занятий.', '',
      '| Расписание | Нагрузка | Дисциплина | Вид | Целевые группы | Группы с занятиями | Нормативные группо-часы | Фактические группо-часы | Покрытые группо-часы | Недостающие | Избыточные | Покрытие | Полнота | Причины |',
      '|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|'
    ]
    for (const row of loadRows) {
      const timetable = timetableRows.find((item) => Number(item.timetable_id) === Number(row.timetable_id))
      const audiences = (audiencesByTimetable.get(row.timetable_id) || []).map((item) => ({
        audienceId: item.audience_id, audienceType: item.audience_type,
        parentAudienceId: item.parent_audience_id, partParentAudienceId: item.part_parent_audience_id,
        planId: item.plan_id,
        subPlanId: item.subplan_id, groupId: item.group_id,
        localGroupId: item.audience_id
      }))
      const seriesAudiences = (seriesAudiencesByLoad.get(row.load_id) || []).map((item) => ({
        loadId: item.load_id, seriesId: item.series_id, audienceId: item.audience_id
      }))
      const schedulesById = new Map()
      for (const item of schedulesByLoad.get(row.load_id) || []) {
        const current = schedulesById.get(item.schedule_id) || {
          scheduleId: item.schedule_id, seriesId: item.series_id,
          audienceIds: [], academicHours: Number(item.academic_hours) || 0,
          cancelled: Boolean(item.is_cancelled)
        }
        if (item.audience_id != null && !current.audienceIds.includes(item.audience_id)) current.audienceIds.push(item.audience_id)
        schedulesById.set(item.schedule_id, current)
      }
      const resolved = resolver({
        load: { loadId: row.load_id, facultyId: row.faculty_id, educPlanId: row.educ_plan_id, subPlanId: row.sub_plan_id,
          requiredHours: Number(row.hours_per_week || 0) * Number(row.weeks_count || 0) },
        audiences, seriesAudiences, schedules: Array.from(schedulesById.values())
      })
      const coverage = calculator({ targets: resolved.targets, contributions: resolved.contributions,
        targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics } })
      const groupsWithLessons = new Set(resolved.contributions.map((item) => item.groupId)).size
      const reasons = coverage.diagnostics.map((item) => `${item.code}: ${item.message}`).join('; ')
      if (Number(process.argv.find((arg) => arg.startsWith('--debug-load='))?.split('=')[1]) === Number(row.load_id)) {
        process.stdout.write(JSON.stringify({ debugLoad: row.load_id, targetIds: resolved.targets.map((item) => item.groupId), contributionCount: resolved.contributions.length, contributions: resolved.contributions.slice(0, 5), seriesAudiences, scheduleCount: schedulesById.size, stream: audiences.find((item) => item.audienceId === 432), streamChildren: audiences.filter((item) => item.partParentAudienceId === 432).slice(0, 5) }, null, 2) + '\n')
      }
      const discipline = row.discipline ? `${row.discipline} (#${row.subject_id})` : `Не определена (#${row.subject_id})`
      lines.push(`| ${format(timetable?.timetable_name || row.timetable_id)} | ${format(row.load_id)} | ${format(discipline)} | ${format(classTypeName(row.class_type_id))} | ${resolved.targets.length} | ${groupsWithLessons} | ${coverage.plannedHours} | ${coverage.actualHours ?? '—'} | ${coverage.coveredHours ?? '—'} | ${coverage.missingHours ?? '—'} | ${coverage.excessHours ?? '—'} | ${coverage.completionPercent == null ? '—' : `${coverage.completionPercent}%`} | ${coverage.completeness} | ${format(reasons)} |`)
    }
    if (loadRows.length === 0) lines.push('| — | — | Нет доступных связей нагрузок | — | — | — | — | — | — | — | — | — | incomplete | Нормативные нагрузки без Series не представлены в локальной x_Series_PlanLoad; требуется источник Comp_Term/NewStud для полного аудита. |')
    lines.push('', '## Ограничения интерпретации', '', '- В текущей схеме `x_Series_PlanLoad` содержит только нагрузки, связанные с сериями. Поэтому этот отчёт проверяет реальные размещённые нагрузки, но не может перечислить полностью не начатые компоненты учебного плана без отдельной выборки нормативов из NewStud.', '- Связь серии с несколькими нагрузками допускает разные аудитории на уровне `x_Series_PlanLoad`, однако `x_Series_Audience` является связью серии в целом. При расхождении этих наборов отчёт классифицирует случай как ограничение/ошибку исходных связей, а не угадывает соответствие.', '- Календарные причины недопокрытия требуют отдельного сопоставления нормативных недель с датами Schedule; C1 фиксирует границы timetable и фактические даты, но не вводит новую модель вариантов деления.')
    fs.mkdirSync(path.dirname(reportPath), { recursive: true })
    fs.writeFileSync(reportPath, `${lines.join('\n')}\n`, 'utf8')
    process.stdout.write(JSON.stringify({ reportPath, timetables: timetableRows.length, loads: loadRows.length }, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  process.stderr.write(`real group coverage diagnostic failed: ${error.message}\n`)
  process.exitCode = 1
})
