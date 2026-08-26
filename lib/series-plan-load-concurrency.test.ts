import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const lockSql = readFileSync('sql/lock_series_plan_load.sql', 'utf8')
const claimSql = readFileSync('sql/upsert_series_plan_load_link.sql', 'utf8')
const helperSource = readFileSync('lib/seriesPlanLoads.ts', 'utf8')
const createSource = readFileSync('app/schedule/series/new/actions.ts', 'utf8')
const editSource = readFileSync('app/schedule/series/[id]/actions.ts', 'utf8')
const autoschedulerSource = readFileSync('lib/autosched/v1.ts', 'utf8')
const audienceResolutionSource = readFileSync('lib/plan-load-audience-resolution.ts', 'utf8')

test('plan load link serializes concurrent claims inside the saving transaction', () => {
  assert.match(lockSql, /sys\.sp_getapplock/)
  assert.match(lockSql, /@LockMode = N'Exclusive'/)
  assert.match(lockSql, /@LockOwner = N'Transaction'/)
  assert.match(lockSql, /@claim_result < 0/)
  assert.match(helperSource, /await lockSeriesPlanLoadAssignments\(transaction, \[input\]\)/)
})

test('the same plan load and audience cannot belong to two series of one timetable', () => {
  assert.match(claimSql, /seriesRow\.timetable_id = @timetable_id/)
  assert.match(claimSql, /link\.series_id <> @series_id/)
  assert.match(claimSql, /link\.comp_term_id = @comp_term_id/)
  assert.match(claimSql, /link\.class_type_id = @class_type_id/)
  assert.match(claimSql, /link\.audience_id = @audience_id/)
  assert.match(claimSql, /seriesAudience\.audience_id = @audience_id/)
  assert.match(claimSql, /THROW 51061, @conflict_message, 1/)
  assert.match(audienceResolutionSource, /\.sort\(\(left, right\) => left - right\)/)
})

test('every plan load writer supplies timetable identity to the database claim', () => {
  assert.match(helperSource, /timetableId: number/)
  assert.match(helperSource, /\.input\('timetable_id', sql\.Int, input\.timetableId\)/)
  assert.equal((createSource.match(/timetableId: Number\(timetableId\)/g) ?? []).length, 2)
  assert.match(createSource, /sql\.lockSeriesPlanLoadAssignments/)
  assert.match(editSource, /SELECT timetable_id, educplan_id[\s\S]*?FROM \$\{MSU_SCHED\}\.Series WITH \(UPDLOCK, HOLDLOCK\)/)
  assert.match(editSource, /timetableId: authoritativeTimetableId/)
  assert.match(editSource, /educPlanId: authoritativeEducPlanId/)
  assert.doesNotMatch(editSource, /timetableId: Number\(data\.series\.timetableId\)/)
  assert.match(editSource, /await lockSeriesPlanLoadAssignments\(tx, planLoadsForSave\.map/)
  assert.match(autoschedulerSource, /timetableId: args\.input\.timetableId/)
})
