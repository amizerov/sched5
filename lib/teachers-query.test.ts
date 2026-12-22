import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const source = readFileSync(
  path.join(process.cwd(), 'sql', 'fetch_teachers_for_discipline.sql'),
  'utf8',
)

const applicationQuery = source.slice(
  source.indexOf('-- APP_QUERY_BEGIN') + '-- APP_QUERY_BEGIN'.length,
)

test('нагрузка дисциплины читается из Teacher_Activity один раз', () => {
  const reads = applicationQuery.match(
    /FROM\s+nagruzka\.dbo\.Teacher_Activity\s+AS\s+activity/gi,
  ) ?? []

  assert.equal(reads.length, 1)
  assert.match(applicationQuery, /CREATE TABLE #Activity/)
})

test('во всех разделах нагрузка адресована выбранному факультету', () => {
  assert.match(
    applicationQuery,
    /WHERE activity\.Plan_Fact IN \(1, 2\)\s+AND activity\.Target_Dept_Num = @faculty_nfirm/,
  )
  assert.doesNotMatch(applicationQuery, /activity\.target_faculty <> @faculty_nfirm/)
})

test('план и факт распределяются по году и факультету записи преподавателя', () => {
  assert.match(
    applicationQuery,
    /CASE WHEN educ_year\.Start_Year = @academic_year_start THEN 0 ELSE 2 END\s+\+ CASE WHEN activity\.Dept_Num = @faculty_nfirm THEN 1 ELSE 2 END/,
  )
  assert.match(
    applicationQuery,
    /educ_year\.Start_Year = @academic_year_start\s+OR \(\s*@include_history = 1\s+AND educ_year\.Start_Year < @academic_year_start/,
  )
  assert.doesNotMatch(applicationQuery, /AND activity\.Plan_Fact\s*=/i)
})

test('кандидаты сохраняются при любом виде работы, а план и факт помечаются отдельно', () => {
  assert.doesNotMatch(applicationQuery, /AND activity\.activity_match_level\s*=/)
  assert.match(
    applicationQuery,
    /MAX\(CASE WHEN plan_fact = 1 THEN source_year END\) AS last_plan_year/,
  )
  assert.match(
    applicationQuery,
    /MAX\(CASE WHEN plan_fact = 2 THEN source_year END\) AS last_fact_year/,
  )
})

test('история загружается по запросу, а одинаковые ФИО разделяются по teacher_id', () => {
  assert.match(applicationQuery, /@include_history = 1\s+AND educ_year\.Start_Year < @academic_year_start/)
  assert.match(applicationQuery, /PARTITION BY activity\.section_code, activity\.teacher_id, activity\.provider_department/)
  assert.match(applicationQuery, /teacher\.Prk_Teacher AS teacher_id/)
  assert.doesNotMatch(applicationQuery, /teacher\.Prk_Teacher AS prepod_id/)
  assert.match(applicationQuery, /teacher\.Dept_Num = chosen\.provider_department/)
})

test('кафедра берётся из конкретной записи нагрузки, а не из должности преподавателя', () => {
  assert.match(
    applicationQuery,
    /activity\.Chair_id/,
  )
  assert.match(
    applicationQuery,
    /LEFT JOIN nagruzka\.dbo\.Chair AS chair\s+ON chair\.Prk_Chair_Id = chosen\.chair_id\s+AND chair\.Dept_Num = chosen\.provider_department/,
  )
  assert.match(applicationQuery, /LTRIM\(RTRIM\(chair\.Name_Chair\)\) AS Chair_Name/)
  assert.doesNotMatch(applicationQuery, /position\.Fk_Chair_Id/)
})

test('отсутствие текущей должности не исключает преподавателя из истории', () => {
  assert.match(
    applicationQuery,
    /LEFT JOIN #CurrentPosition AS position\s+ON position\.teacher_id = chosen\.teacher_id/,
  )
  assert.match(applicationQuery, /chosen\.provider_department AS Current_Faculty_Id/)
  assert.match(applicationQuery, /department\.Dept_Num = chosen\.provider_department/)
  assert.match(applicationQuery, /firm\.NFirm = chosen\.provider_department/)
  assert.doesNotMatch(applicationQuery, /INNER JOIN #CurrentPosition AS position/)
})

test('каноническое сопоставление возвращает найденные пары дисциплины для повторного использования', () => {
  assert.match(
    applicationQuery,
    /candidate\.subject_id AS Subject_Id,\s+candidate\.subject_owner_nfirm AS Subject_Owner_NFirm\s+FROM #SubjectCandidates AS candidate/,
  )
  assert.match(
    applicationQuery,
    /IF @resolve_subject_only = 1[\s\S]*?FROM #SubjectCandidates AS candidate[\s\S]*?RETURN;/,
  )
})

test('диалог показывает и ищет кафедру и факультет преподавателя', () => {
  const picker = readFileSync(
    path.join(process.cwd(), 'components', 'modals', 'PrepodPicker.tsx'),
    'utf8',
  )

  assert.match(picker, /Факультет:\s*<\/span>/)
  assert.match(picker, /teacher\.chairName \?\? ''/)
  assert.match(picker, /teacher\.currentFacultyName \?\? ''/)
})
