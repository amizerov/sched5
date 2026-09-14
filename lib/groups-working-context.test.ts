import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const groupsPageSource = readFileSync(
  new URL('../app/groups/page.tsx', import.meta.url),
  'utf8'
)

test('groups page automatically uses the selected faculty working timetable', () => {
  assert.match(groupsPageSource, /listTimetablesByFaculty\(selectedFaculty\.id\)/)
  assert.match(groupsPageSource, /resolveReportWorkingTimetable\(result\.rows\)/)
  assert.match(groupsPageSource, /setTimetableId\(resolution\.timetable\?\.id \?\? 'all'\)/)
  assert.doesNotMatch(groupsPageSource, /positiveNumber\(parsed\.(?:scheduleId|timetableId)/)
  assert.doesNotMatch(groupsPageSource, /Сначала выберите расписание/)
})
