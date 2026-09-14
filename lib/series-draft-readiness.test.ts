import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  hasAssignedPlanLoadComposition,
  isUnplacedSeriesDraft,
  requiresCompositionForNewSeriesPlacement
} from './series-draft-readiness'

test('an unplaced series draft can be saved without a composition', () => {
  assert.equal(isUnplacedSeriesDraft({ lessonCount: 0, templateSlotCount: 0 }), true)
  assert.equal(requiresCompositionForNewSeriesPlacement({
    hasActivePlanFlow: true,
    isEditMode: false,
    hasComposition: false,
    lessonCount: 0,
    templateSlotCount: 0
  }), false)
})

test('a new placed series still requires a composition', () => {
  assert.equal(requiresCompositionForNewSeriesPlacement({
    hasActivePlanFlow: true,
    isEditMode: false,
    hasComposition: false,
    lessonCount: 0,
    templateSlotCount: 1
  }), true)
  assert.equal(requiresCompositionForNewSeriesPlacement({
    hasActivePlanFlow: true,
    isEditMode: false,
    hasComposition: false,
    lessonCount: 1,
    templateSlotCount: 0
  }), true)
})

test('a direct or source plan-load composition satisfies placement readiness', () => {
  assert.equal(hasAssignedPlanLoadComposition([{ audienceId: 17 }]), true)
  assert.equal(hasAssignedPlanLoadComposition([{ audienceId: null, sourceAudienceIds: [17] }]), true)
  assert.equal(hasAssignedPlanLoadComposition([{ audienceId: null, sourceAudienceIds: [] }]), false)
})

test('the editor and create action apply the draft exception before requiring a composition', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const createAction = readFileSync('app/schedule/series/new/actions.ts', 'utf8')

  assert.match(editor, /requiresCompositionForNewSeriesPlacement\(\{[\s\S]*?templateSlotCount: templatePayload\.slots\.length/)
  assert.match(createAction, /if \(!isUnplacedDraft && !hasAssignedPlanLoadComposition\(planLoadsForSave\)\)/)
})
