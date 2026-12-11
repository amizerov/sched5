import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const managerSource = readFileSync('app/schedule/audiences/components/AudienceManager.tsx', 'utf8')
const groupsTableSource = readFileSync('app/groups/TableGroups.tsx', 'utf8')
const audiencesSource = readFileSync('lib/audiences.ts', 'utf8')

test('пустая учебная группа принимает ручную численность без изменения участников', () => {
  assert.match(managerSource, /editor\.type === 'group' && actualCount === 0/)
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
