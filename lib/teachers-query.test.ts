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

test('история дисциплины читается из Teacher_Activity один раз', () => {
  const reads = applicationQuery.match(
    /FROM\s+nagruzka\.dbo\.Teacher_Activity\s+AS\s+activity/gi,
  ) ?? []

  assert.equal(reads.length, 1)
  assert.match(applicationQuery, /CREATE TABLE #SubjectActivityAll/)
  assert.match(applicationQuery, /FROM #SubjectActivityAll AS activity/)
})

test('scope=2 рассчитывает должности только найденных преподавателей', () => {
  assert.match(applicationQuery, /CREATE TABLE #CandidateTeachers/)
  assert.match(
    applicationQuery,
    /ELSE IF @teacher_scope = 2[\s\S]*INSERT INTO #CandidateTeachers[\s\S]*FROM #SubjectActivity AS activity[\s\S]*activity\.Target_Dept_Num = @faculty_nfirm/,
  )
  assert.match(
    applicationQuery,
    /FROM nagruzka\.dbo\.Teacher_Position AS position[\s\S]*INNER JOIN #CandidateTeachers AS candidate_teacher[\s\S]*candidate_teacher\.Fk_Teacher = position\.Fk_Teacher/,
  )
  assert.doesNotMatch(applicationQuery, /WHERE @teacher_scope = 1\s+OR/)
})

test('поиск по факультету имеет целевой индекс и не размножает Teacher', () => {
  assert.match(
    applicationQuery,
    /IX_SubjectActivityAll_TargetTeacher[\s\S]*Target_Dept_Num,\s*Fk_Teacher/,
  )
  assert.match(
    applicationQuery,
    /INNER JOIN nagruzka\.dbo\.Teacher AS teacher[\s\S]*teacher\.Prk_Teacher = stats\.Fk_Teacher[\s\S]*teacher\.Dept_Num = position\.Dept_Num/,
  )
})
