import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const read = (relativePath: string) =>
  readFileSync(path.join(process.cwd(), relativePath), 'utf8')

test('audience relations contract passes timetableId from card to SQL', () => {
  const card = read('app/schedule/audiences/components/EducationContextCard.tsx')
  const manager = read('app/schedule/audiences/components/AudienceManager.tsx')
  const actions = read('app/schedule/audiences/actions.ts')
  const audiences = read('lib/audiences.ts')

  assert.match(manager, /<EducationContextCard[\s\S]*timetableId=\{loadedDetail\?\.timetableId \?\? createContext\?\.timetableId\}/)
  assert.match(card, /timetableId\?: number \| null/)
  assert.match(card, /getAudienceRelationsAction\(Math\.trunc\(normalizedAudienceId\), Math\.trunc\(normalizedTimetableId\)\)/)
  assert.match(actions, /getAudienceRelationsAction\(audienceId: number, timetableId: number\)/)
  assert.match(actions, /return getAudienceRelations\(audienceId, timetableId\)/)
  assert.match(audiences, /export async function getAudienceRelations\(audienceId: number, timetableId: number\)/)
  assert.match(audiences, /\.input\('timetable_id', sql\.Int, safeTimetableId\)/)
})

test('overlap SQL ignores inactive, unused and other-timetable audiences', () => {
  const source = read('sql/fetch_audience_relations.sql')

  assert.match(source, /@timetable_id IS NULL OR @timetable_id <= 0/i)
  assert.match(source, /series\.timetable_id = @timetable_id/i)
  assert.match(source, /#EligibleAudience/i)
  assert.match(source, /audience\.is_active = 1/i)
  assert.match(source, /FROM msu_sched\.dbo\.x_Series_Audience AS xsa/i)
  assert.match(source, /INNER JOIN msu_sched\.dbo\.Series AS s/i)
  assert.match(source, /xsa\.audience_id = audience\.id/i)
  assert.match(source, /s\.timetable_id = @timetable_id/i)
  assert.match(source, /INNER JOIN #EligibleAudience AS eligible\s+ON eligible\.audience_id = candidate\.audience_id/i)
})

