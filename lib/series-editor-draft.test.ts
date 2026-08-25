import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  buildSeriesEditorDraftStorageKey,
  parseSeriesEditorDraft,
  SERIES_EDITOR_DRAFT_VERSION
} from './series-editor-draft.ts'

test('draft key is stable for the same plan-load context and isolated between loads', () => {
  const first = buildSeriesEditorDraftStorageKey({
    timetableId: 8,
    educPlanId: 12,
    planFlowClusterKey: 'subject:34|lesson:2'
  })
  const same = buildSeriesEditorDraftStorageKey({
    timetableId: 8,
    educPlanId: 12,
    planFlowClusterKey: 'subject:34|lesson:2'
  })
  const another = buildSeriesEditorDraftStorageKey({
    timetableId: 8,
    educPlanId: 12,
    planFlowClusterKey: 'subject:35|lesson:2'
  })

  assert.equal(first, same)
  assert.notEqual(first, another)
})

test('draft parser restores selected resources, bell scheme and placements', () => {
  const parsed = parseSeriesEditorDraft(JSON.stringify({
    version: SERIES_EDITOR_DRAFT_VERSION,
    savedAt: '2026-08-23T10:00:00.000Z',
    selectedBellSchedule: 4,
    showBellGuides: true,
    prepods: ['Иванов И.И.'],
    prepodIds: [15],
    audiences: [{ id: 21, name: 'Группа 1' }],
    groups: ['Группа 1'],
    groupIds: [31],
    groupStudentCounts: [18],
    auditoriya: 'Ауд. 121',
    auditoriyaRoomId: 44,
    startWeek: 2,
    skipWeeks: 1,
    placements: [{
      clientId: 'placement-X', day: 0, placementMode: 'pair', canonicalPairIndex: 2,
      paraNumId: 33, paraNum: 3, timeOverride: true, startTime: '11:50', endTime: '13:45'
    }],
    planLoadAssignments: { load: { audienceId: 21 } }
  }))

  assert.equal(parsed?.selectedBellSchedule, 4)
  assert.equal(parsed?.showBellGuides, true)
  assert.deepEqual(parsed?.prepodIds, [15])
  assert.equal(parsed?.auditoriyaRoomId, 44)
  assert.equal(parsed?.placements.length, 1)
  assert.deepEqual(parsed?.placements[0], {
    clientId: 'placement-X', day: 0, placementMode: 'pair', canonicalPairIndex: 2,
    paraNumId: 33, paraNum: 3, timeOverride: true, startTime: '11:50', endTime: '13:45'
  })
  assert.equal(parsed?.legacyWeekTemplate, null)
})

test('draft parser accepts legacy weekTemplate for one-time migration', () => {
  const parsed = parseSeriesEditorDraft(JSON.stringify({
    version: SERIES_EDITOR_DRAFT_VERSION,
    selectedBellSchedule: 1,
    isFreeTimeGrid: true,
    prepods: [], prepodIds: [], audiences: [], groups: [], groupIds: [], groupStudentCounts: [],
    auditoriya: '', auditoriyaRoomId: null, startWeek: 1, skipWeeks: 0,
    weekTemplate: [[{ day: 0, slot: 0, isSelected: true }]],
    planLoadAssignments: {}
  }))
  assert.deepEqual(parsed?.placements, [])
  assert.equal(parsed?.legacyWeekTemplate?.[0]?.length, 1)
  assert.equal(parsed?.showBellGuides, false)
})

test('draft parser ignores malformed or obsolete data', () => {
  assert.equal(parseSeriesEditorDraft('{bad json'), null)
  assert.equal(parseSeriesEditorDraft(JSON.stringify({ version: 0 })), null)
})

test('creation editor restores, persists and clears its contextual draft', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')

  assert.match(editor, /sessionStorage\.getItem\(creationDraftStorageKey\)/)
  assert.match(editor, /sessionStorage\.setItem\(creationDraftStorageKey/)
  assert.match(editor, /sessionStorage\.removeItem\(creationDraftStorageKey\)/)
  assert.match(editor, /if \(isEditMode \|\| !isContextApplied \|\| !creationDraftStorageKey\) return/)
})
