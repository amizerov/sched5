import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const source = readFileSync(
  path.join(process.cwd(), 'sql', 'fetch_teaching_chairs.sql'),
  'utf8',
)

const applicationQuery = source.slice(
  source.indexOf('-- APP_QUERY_BEGIN') + '-- APP_QUERY_BEGIN'.length,
)
const teachersSource = readFileSync(
  path.join(process.cwd(), 'lib', 'teachers.ts'),
  'utf8',
)

test('кафедры используют готовое сопоставление дисциплины из PrepodPicker', () => {
  assert.match(applicationQuery, /DECLARE @subject_document xml = CONVERT\(xml, @subject_ids_xml\)/)
  assert.match(applicationQuery, /FROM @subject_document\.nodes\('\/subjects\/subject'\)/)
  assert.doesNotMatch(applicationQuery, /Subject_New|Subject_Name|Full_Subject_Name/)
})

test('кафедра берётся из Teacher_Activity, а не из должности преподавателя', () => {
  assert.match(
    applicationQuery,
    /chair\.Dept_Num = activity\.Dept_Num\s+AND chair\.Prk_Chair_Id = activity\.Chair_id/,
  )
  assert.doesNotMatch(applicationQuery, /Teacher_Position|Fk_Chair_Id/)
})

test('сначала выбирается DISTINCT план текущего года для текущего факультета', () => {
  assert.match(applicationQuery, /SELECT DISTINCT[\s\S]*?'plan'[\s\S]*?activity\.Plan_Fact = 1/)
  assert.match(applicationQuery, /WHERE educ_year\.Start_Year = @academic_year_start/)
  assert.match(applicationQuery, /activity\.Target_Dept_Num = @faculty_nfirm/)
  assert.match(applicationQuery, /OPTION \(FORCE ORDER, LOOP JOIN, RECOMPILE\)/)
})

test('история используется только при отсутствии кафедр в плане', () => {
  assert.match(applicationQuery, /IF NOT EXISTS \(SELECT 1 FROM #TeachingChair\)/)
  assert.match(applicationQuery, /activity\.Plan_Fact = 2/)
  assert.match(applicationQuery, /WHERE educ_year\.Start_Year < @academic_year_start/)
})

test('вместе с кафедрой возвращается факультет записи нагрузки', () => {
  assert.match(applicationQuery, /activity\.Dept_Num,\s+CAST\(NULL AS nvarchar\(500\)\)/)
  assert.match(applicationQuery, /UPDATE teaching_chair[\s\S]*?firm\.NFirm = teaching_chair\.faculty_id/)
  assert.match(applicationQuery, /faculty_name AS Faculty_Name/)
  assert.doesNotMatch(applicationQuery, /firm\.NFirm = activity\.Dept_Num/)
})

test('текущий факультет не дублируется в шапке контекста серии', () => {
  assert.match(teachersSource, /Faculty_Id\?: number \| null/)
  assert.match(teachersSource, /rowFacultyId !== normalizedFacultyId/)
})
