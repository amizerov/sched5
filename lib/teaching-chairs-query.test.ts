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
const seriesEditorSource = readFileSync(
  path.join(process.cwd(), 'app', 'schedule', 'series', 'components', 'seriesEditor.tsx'),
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

test('сначала выбирается план текущего года для текущего факультета', () => {
  assert.match(applicationQuery, /SELECT[\s\S]*?'plan'[\s\S]*?COUNT\(\*\)[\s\S]*?activity\.Plan_Fact = 1/)
  assert.match(applicationQuery, /WHERE educ_year\.Start_Year = @academic_year_start/)
  assert.match(applicationQuery, /activity\.Target_Dept_Num = @faculty_nfirm/)
  assert.match(applicationQuery, /OPTION \(FORCE ORDER, LOOP JOIN, RECOMPILE\)/)
})

test('история используется только при отсутствии кафедр в плане', () => {
  assert.match(applicationQuery, /IF NOT EXISTS \(SELECT 1 FROM #TeachingChair\)/)
  assert.match(applicationQuery, /activity\.Plan_Fact = 2/)
  assert.match(applicationQuery, /WHERE educ_year\.Start_Year < @academic_year_start/)
})

test('кафедры упорядочиваются по числу записей нагрузки', () => {
  assert.match(applicationQuery, /teaching_count int NOT NULL/)
  assert.match(applicationQuery, /teaching_count AS Teaching_Count/)
  assert.match(applicationQuery, /ORDER BY teaching_count DESC, chair_name, faculty_name/)
  assert.match(teachersSource, /rightCount - leftCount \|\| leftName\.localeCompare\(rightName, 'ru'\)/)
})

test('для истории редактор показывает лидирующую кафедру, а остальные оставляет в подсказке', () => {
  assert.match(seriesEditorSource, /teachingChairs\.source === 'history'[\s\S]*?teachingChairs\.chairNames\.slice\(1\)/)
  assert.match(seriesEditorSource, /`\$\{teachingChairs\.chairNames\[0\]\} и др\.`/)
  assert.match(seriesEditorSource, /title=\{historicalOtherChairs\.length > 0 \? `Другие кафедры:/)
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
