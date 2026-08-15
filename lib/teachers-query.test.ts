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

test('план рабочего года разделяется по факультету записи преподавателя', () => {
  assert.match(
    applicationQuery,
    /SELECT @plan_faculty_match_level = MIN\(activity\.activity_match_level\)/,
  )
  assert.match(
    applicationQuery,
    /activity\.plan_fact = 1\s+AND activity\.source_year = @academic_year_start\s+AND activity\.provider_department = @faculty_nfirm/,
  )
  assert.match(
    applicationQuery,
    /SELECT @plan_other_match_level = MIN\(activity\.activity_match_level\)[\s\S]*?activity\.provider_department <> @faculty_nfirm/,
  )
})

test('история разделяется по факультету записи преподавателя и не включает текущий год', () => {
  assert.match(
    applicationQuery,
    /SELECT @history_faculty_match_level[\s\S]*?activity\.provider_department = @faculty_nfirm[\s\S]*?activity\.source_year < @academic_year_start/,
  )
  assert.match(
    applicationQuery,
    /SELECT @history_other_match_level[\s\S]*?activity\.provider_department <> @faculty_nfirm[\s\S]*?activity\.source_year < @academic_year_start/,
  )
})

test('история загружается по запросу, а одинаковые ФИО разделяются по teacher_id', () => {
  assert.match(applicationQuery, /IF @include_history = 1/)
  assert.match(applicationQuery, /PARTITION BY activity\.section_code, activity\.teacher_id, activity\.provider_department/)
  assert.match(applicationQuery, /teacher\.Prk_Teacher AS teacher_id/)
  assert.match(applicationQuery, /teacher\.Dept_Num = chosen\.provider_department/)
})

test('единый результат помечает четыре раздела стабильными кодами', () => {
  assert.match(applicationQuery, /chosen\.section_code AS Section_Code/)
  for (const sectionCode of [1, 2, 3, 4]) {
    assert.match(
      applicationQuery,
      new RegExp(`SELECT\\s+${sectionCode},\\s+activity\\.teacher_id,\\s+activity\\.provider_department`),
    )
  }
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
