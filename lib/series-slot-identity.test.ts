import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { normalizeSeriesSlotIdForSave } from './series-slot-identity'

const actionsSource = readFileSync(
  'app/schedule/series/new/actions.ts',
  'utf8'
)

test('series slot identity normalization preserves an existing positive id', () => {
  assert.equal(normalizeSeriesSlotIdForSave(1786), 1786)
  assert.equal(normalizeSeriesSlotIdForSave(null), null)
  assert.equal(normalizeSeriesSlotIdForSave(undefined), null)
})

test('series slot identity normalization rejects malformed supplied ids', () => {
  assert.throws(() => normalizeSeriesSlotIdForSave(0), /Некорректный идентификатор/)
  assert.throws(() => normalizeSeriesSlotIdForSave(1786.5), /Некорректный идентификатор/)
  assert.throws(() => normalizeSeriesSlotIdForSave('not-an-id'), /Некорректный идентификатор/)
})

test('template normalization keeps SeriesSlot.id in the synchronized payload', () => {
  assert.match(actionsSource, /id: normalizeSeriesSlotIdForSave\(slot\?\.id\)/)
  assert.match(actionsSource, /input\('requested_slot_id', sql\.Int, slot\.id \?\? null\)/)
})

test('existing SeriesSlot is updated only by id scoped to its series', () => {
  assert.match(
    actionsSource,
    /WHERE id = @requested_slot_id\s+AND series_id = @series_id;[\s\S]*?UPDATE msu_sched\.dbo\.SeriesSlot[\s\S]*?WHERE id = @existing_slot_id;/
  )
  assert.doesNotMatch(
    actionsSource,
    /SELECT @existing_slot_id = id[\s\S]{0,300}?WHERE series_id = @series_id\s+AND day_of_week = @day_of_week\s+AND slot_index = @slot_index;/
  )
})

test('unknown or foreign supplied SeriesSlot.id aborts instead of inserting', () => {
  assert.match(
    actionsSource,
    /IF @requested_slot_id IS NOT NULL[\s\S]*?IF @existing_slot_id IS NULL[\s\S]*?RAISERROR\([\s\S]*?@requested_slot_id[\s\S]*?RETURN;/
  )
  assert.match(
    actionsSource,
    /IF @existing_slot_id IS NOT NULL[\s\S]*?UPDATE msu_sched\.dbo\.SeriesSlot[\s\S]*?RETURN;[\s\S]*?INSERT INTO msu_sched\.dbo\.SeriesSlot/
  )
})
