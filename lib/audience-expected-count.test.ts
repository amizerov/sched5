import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const managerSource = readFileSync('app/schedule/audiences/components/AudienceManager.tsx', 'utf8')
const groupsTableSource = readFileSync('app/groups/TableGroups.tsx', 'utf8')
const audiencesSource = readFileSync('lib/audiences.ts', 'utf8')

test('пустая учебная группа принимает ручную численность без изменения участников', () => {
  assert.match(managerSource, /\(editor\.type === 'group' \|\| editor\.type === 'subgroup'\) && actualCount === 0/)
  assert.match(managerSource, /aria-label="Плановая численность"/)
  assert.match(managerSource, /<span>плановая численность<\/span>/)
  assert.match(managerSource, /Number\.isInteger\(parsedExpectedCount\) \|\| parsedExpectedCount < 0/)
})

test('ручная численность валидируется сервером и отображается как эффективная', () => {
  assert.match(audiencesSource, /Number\.isInteger\(normalized\) && normalized >= 0/)
  assert.match(audiencesSource, /Количество студентов должно быть целым неотрицательным числом/)
  assert.match(audiencesSource, /input\.expectedCount == null \? null : Number\(input\.expectedCount\)/)
  assert.match(groupsTableSource, /audience\.effectiveMemberCount/)
})

test('a planned subgroup is saved with a parent while a mixed seminar switches to individual composition', () => {
  assert.match(managerSource, /parentAudienceId: isSubgroup/)
  assert.match(managerSource, /type: 'virtual', parentAudienceId: null, baseGroup: null/)
  assert.match(audiencesSource, /type === 'subgroup' && !parentAudienceId/)
  assert.match(audiencesSource, /parent\.AudienceType = N'group'/)
  assert.match(audiencesSource, /parent\.timetable_id = @timetable_id/)
  assert.match(audiencesSource, /member\.valid_to IS NULL OR member\.valid_to >= @validation_time/)
  assert.match(audiencesSource, /memberIds\.some\(\(id\) => !parentMembers\.has\(id\)\)/)
  assert.match(managerSource, /unavailableSubgroupStudents\.map/)
})

test('the description button and parent group appear before education context in the editor', () => {
  assert.match(managerSource, /Тип состава[\s\S]*?Курс[\s\S]*?value=\{editor\.courseNo \?\? ''\}[\s\S]*?setDescriptionOpen\(true\)[\s\S]*?Родительская учебная группа[\s\S]*?<EducationContextCard/)
  assert.match(managerSource, /<DescriptionDialog[\s\S]*?value=\{editor\.comment\}[\s\S]*?setEditor\(\(current\) => \(\{ \.\.\.current, comment \}\)\)/)
  assert.doesNotMatch(managerSource, /<textarea/)
})

test('changing the course filters parent groups and saves the selected course', () => {
  assert.match(managerSource, /item\.courseNo == null \|\| contextCourseNo == null \|\| item\.courseNo === contextCourseNo/)
  assert.match(managerSource, /parentCourseNo !== courseNo[\s\S]*?\? null/)
  assert.match(managerSource, /courseNo: contextCourseNo \?\?/)
  assert.match(audiencesSource, /courseNo = normalizeOptionalId\(input\.courseNo\)/)
})

test('registry filters a subgroup without study links using the context of its parent group', () => {
  const registry = audiencesSource.slice(
    audiencesSource.indexOf('export async function listAudienceRegistry('),
    audiencesSource.indexOf('export async function listAudienceRegistryYears(')
  )

  assert.match(registry, /AS parent_context\s+ON a\.AudienceType = N'subgroup'\s+AND gc\.audience_id IS NULL AND pc\.audience_id IS NULL AND spc\.audience_id IS NULL/)
  assert.match(registry, /parent_context\.id = a\.parent_audience_id\s+AND parent_context\.AudienceType = N'group'\s+AND parent_context\.is_active = 1/)
  assert.match(registry, /parent_context\.faculty_id = a\.faculty_id\s+AND \(parent_context\.timetable_id = a\.timetable_id/)
  for (const field of ['education_level_id', 'education_form_id']) {
    assert.ok(registry.includes(`COALESCE(a.${field}, parent_context.${field})`))
    assert.ok(registry.includes(`AND effective_context.${field} = @${field}`))
    assert.ok(registry.includes(`effective_context.${field},`))
  }
  assert.match(registry, /WHERE planLink\.audience_id = COALESCE\(parent_context\.id, a\.id\)/)
  assert.match(registry, /WHERE subplanLink\.audience_id = a\.id/)
})
