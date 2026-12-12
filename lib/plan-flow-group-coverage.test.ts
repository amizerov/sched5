import assert from 'node:assert/strict'
import test from 'node:test'
import { preparePlanFlowGroupCoverage } from './plan-flow-group-coverage'

const load = { loadId: 7, facultyId: 2, educPlanId: 10, subPlanId: 20, subjectId: 30, requiredHours: 72 }
const local = { audience_id: 42, audience_type: 'group', subplan_id: 20, audience_name: 'Локальная' }

// The legacy result sets differ by screen. The shared SQL adds the same final
// two result sets to the summary and the full working-plan query.
for (const [loader, leadingSets] of [['summary', 2], ['working plan', 7]] as const) {
  const prepare = (
    audiences: Record<string, unknown>[],
    normativeGroupRows: Record<string, unknown>[] = [],
    relations: Record<string, unknown>[] = []
  ) => preparePlanFlowGroupCoverage({
    facultyId: load.facultyId,
    educPlanId: load.educPlanId,
    recordsets: [...Array.from({ length: leadingSets }, () => []), audiences, relations],
    normativeGroupRows
  })

  test(`${loader}: empty local groups remain in the denominator before any series`, () => {
    const data = prepare([
      { ...local, expected_count: 0 },
      { ...local, audience_id: 43 }
    ])
    const empty = data.calculate(load, [], []).coverage
    assert.equal(empty.completeness, 'complete')
    assert.equal(empty.plannedHours, 144)
    assert.equal(empty.completionPercent, 0)
    const schedules = [{ scheduleId: 10, seriesId: 11, academicHours: 72, audienceIds: [42] }]
    const placed = data.calculate(load, [], schedules).coverage
    const changedHeadcount = prepare([{ ...local, expected_count: 30, student_id: 1 }, { ...local, audience_id: 43 }])
    assert.deepEqual(changedHeadcount.calculate(load, [], schedules).coverage, placed)
    assert.equal(placed.completionPercent, 50)
  })

  test(`${loader}: specialized subgroup uses its parent outside the subplan`, () => {
    const subgroup = { audience_id: 44, audience_type: 'subgroup', parent_audience_id: 42, subplan_id: 20 }
    const data = prepare([{ ...local, subplan_id: 19 }, subgroup])
    const empty = data.calculate(load, [], [])
    assert.deepEqual(empty.resolved.targets.map(({ groupId, subgroupIds }) => ({ groupId, subgroupIds })), [
      { groupId: 42, subgroupIds: [44] }
    ])
    assert.equal(empty.coverage.completionPercent, 0)
    const invalid = prepare([subgroup], [{ sub_plan_id: 20, group_id: 42, group_owner: 'A' }])
    assert.equal(invalid.calculate(load, [], []).coverage.diagnostics[0]?.code, 'invalid-subgroup-parent')
  })

  test(`${loader}: joint stream contributes only to this component's targets`, () => {
    const data = prepare([
      local,
      { ...local, audience_id: 43, scope_type: 'subject', subject_id: 31 },
      { audience_id: 45, audience_type: 'group' },
      { audience_id: 50, audience_type: 'stream', subject_id: 31 }
    ], [], [42, 43, 45].map((child_audience_id) => ({ parent_audience_id: 50, child_audience_id })))
    const assignment = [{ seriesId: 11, audienceId: 50 }]
    const empty = data.calculate(load, [], [])
    const planned = data.calculate(load, assignment, [])
    assert.deepEqual(planned.resolved.targets, empty.resolved.targets)
    assert.equal(planned.coverage.plannedHours, 72)
    const placed = data.calculate(load, assignment, [{ scheduleId: 10, seriesId: 11, academicHours: 72, audienceIds: [50] }])
    assert.deepEqual(placed.resolved.contributions.map((item) => item.groupId), [42])
    assert.equal(placed.coverage.completionPercent, 100)
  })

  test(`${loader}: timetable groups stay normative for other subjects despite stored subject metadata`, () => {
    const data = prepare([
      { ...local, scope_type: 'timetable', subject_id: 31 },
      { ...local, audience_id: 43, scope_type: 'timetable', subject_id: 31 },
      { ...local, audience_id: 44, scope_type: 'subject ', subject_id: 31 }
    ], [{ sub_plan_id: 20, group_id: 100, group_owner: 0 }])
    const assignment = [{ seriesId: 11, audienceId: 42 }, { seriesId: 11, audienceId: 43 }]
    const { coverage } = data.calculate(load, assignment, [
      { scheduleId: 10, seriesId: 11, academicHours: 72, audienceIds: [42, 43] }
    ])
    assert.deepEqual(coverage.groups.map((group) => group.groupId), [42, 43])
    assert.equal(coverage.plannedHours, 144)
    assert.equal(coverage.coveredHours, 144)
    assert.equal(coverage.completionPercent, 100)
  })

  test(`${loader}: NewStud owners do not collide with each other or a local ID`, () => {
    const fallback = ['A', 'B', 'B'].map((group_owner) => ({ sub_plan_id: 20, group_id: 42, group_owner }))
    const otherScope = { ...local, subplan_id: null }
    const external = { ...otherScope, audience_id: 43, group_nfirm: 2, group_id: 42, group_owner: 'A' }
    const data = prepare([otherScope, external], fallback)
    const assignment = [{ seriesId: 11, audienceId: 43 }]
    const empty = data.calculate(load, [], [])
    assert.equal(empty.coverage.plannedHours, 144)
    assert.equal(empty.coverage.completionPercent, 0)
    assert.equal(new Set(empty.coverage.groups.map((group) => group.groupKey)).size, 2)
    assert.deepEqual(data.calculate(load, assignment, []).resolved.targets, empty.resolved.targets)
    const schedule = { scheduleId: 10, seriesId: 11, academicHours: 72 }
    assert.equal(data.calculate(load, assignment, [{ ...schedule, audienceIds: [42] }]).coverage.completionPercent, 0)
    assert.equal(data.calculate(load, assignment, [{ ...schedule, audienceIds: [43] }]).coverage.completionPercent, 50)
  })

  test(`${loader}: legacy stream resolves only an unambiguous owner-qualified binding`, () => {
    const binding = { group_nfirm: 2, group_id: 7, group_owner: 'A' }
    const stream = { ...binding, audience_id: 50, audience_type: 'stream' }
    const schedules = [{ scheduleId: 10, seriesId: 11, academicHours: 72, audienceIds: [50] }]
    const matched = prepare([{ ...local, ...binding }, { ...local, ...binding, audience_id: 43, group_owner: 'B' }, stream])
    assert.deepEqual(matched.calculate(load, [], schedules).resolved.contributions.map((item) => item.groupId), [42])
    const ambiguous = prepare([
      { ...local, ...binding },
      { ...local, ...binding, audience_id: 43, subplan_id: null, group_owner: ' A ' },
      stream
    ])
    assert.equal(ambiguous.calculate(load, [], schedules).coverage.completionPercent, 0)
    const direct = [{ ...schedules[0], audienceIds: [43] }]
    assert.equal(ambiguous.calculate(load, [], direct).coverage.completionPercent, 0)
  })

  test(`${loader}: historical stream without an owner explains missing contribution`, () => {
    const data = prepare([
      local,
      { audience_id: 50, audience_type: 'stream', group_nfirm: 2, group_id: 42, group_owner: null }
    ])
    const { coverage } = data.calculate(load, [{ seriesId: 11, audienceId: 50 }], [
      { scheduleId: 10, seriesId: 11, academicHours: 72, audienceIds: [50] }
    ])
    assert.equal(coverage.completeness, 'complete')
    assert.equal(coverage.plannedHours, 72)
    assert.equal(coverage.completionPercent, 0)
    assert.equal(coverage.diagnostics[0]?.code, 'stream-external-group-owner-missing')
  })

  test(`${loader}: count both external groups with the same numeric ID in a series composition`, () => {
    const external = ['A', 'B'].map((group_owner) => ({ sub_plan_id: 20, group_id: 42, group_owner }))
    const data = prepare(external.map((row) => ({
      ...row, audience_id: 50, audience_type: 'stream', group_nfirm: 2
    })), external)
    const { resolved, coverage } = data.calculate(load, [{ seriesId: 11, audienceId: 50 }], [
      { scheduleId: 10, seriesId: 11, academicHours: 72, audienceIds: [50] }
    ])
    assert.equal(resolved.audienceGroups.find((group) => group.audienceId === 50)?.groupKeys.length, 2)
    assert.equal(coverage.plannedHours, 144)
    assert.equal(coverage.completionPercent, 100)
  })
}
