import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateGroupLoadCoverage } from './group-load-coverage'
import { resolveGroupCoverageInput } from './group-coverage-resolver'

const baseLoad = { loadId: 1, facultyId: 2, educPlanId: 10, subPlanId: 20, requiredHours: 72 }

test('resolver uses local plan/subplan groups even when no series exists', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [
      { audienceId: 1, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 101 }
    ],
    seriesAudiences: [],
    schedules: []
  })
  const result = calculateGroupLoadCoverage({
    targets: resolved.targets,
    contributions: resolved.contributions,
    targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics }
  })
  assert.deepEqual(resolved.targets.map((item) => item.groupId), [101])
  assert.equal(result.completionPercent, 0)
  assert.equal(result.completeness, 'complete')
})

test('resolver expands a stream and deduplicates a schedule reached through two audiences', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [
      { audienceId: 1, audienceType: 'stream', planId: 10, subPlanId: 20 },
      { audienceId: 2, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 101 },
      { audienceId: 3, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 102 },
      { audienceId: 4, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 101 }
    ].map((row) => row.audienceId === 2 || row.audienceId === 3
      ? { ...row, parentAudienceId: 1 }
      : row),
    seriesAudiences: [
      { seriesId: 11, audienceId: 1 },
      { seriesId: 11, audienceId: 2 },
      { seriesId: 11, audienceId: 4 }
    ],
    schedules: [{ scheduleId: 100, seriesId: 11, academicHours: 72 }]
  })
  const result = calculateGroupLoadCoverage({
    targets: resolved.targets,
    contributions: resolved.contributions,
    targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics }
  })
  assert.deepEqual(resolved.targets.map((item) => item.groupId).sort(), [101, 102])
  assert.equal(resolved.contributions.length, 2)
  assert.deepEqual(resolved.contributions[0]?.audienceIds, [1, 2, 4])
  assert.equal(result.completionPercent, 100)
})

test('resolver uses groupIds consistently for targets and schedule contributions', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [
      { audienceId: 1, audienceType: 'group', planId: 10, subPlanId: 20, groupIds: [398] },
      { audienceId: 2, audienceType: 'stream', planId: 10, subPlanId: 20, parentAudienceId: null },
      { audienceId: 3, audienceType: 'group', planId: 10, subPlanId: 20, groupIds: [399], partParentAudienceId: 2 }
    ],
    seriesAudiences: [{ seriesId: 11, audienceId: 2 }],
    schedules: [{ scheduleId: 100, seriesId: 11, academicHours: 72, audienceIds: [2] }]
  })

  assert.deepEqual(resolved.targets.map((item) => item.groupId).sort((a, b) => a - b), [398, 399])
  assert.deepEqual(resolved.contributions.map((item) => item.groupId).sort((a, b) => a - b), [399])
  assert.deepEqual(resolved.audienceGroups.find((item) => item.audienceId === 2)?.groupIds, [399])
  assert.equal(resolved.contributions[0]?.seriesId, 11)
  assert.equal(resolved.contributions[0]?.audienceId, 2)
})

test('resolver reports invalid subgroup parent instead of silently falling back', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [
      { audienceId: 1, audienceType: 'stream', planId: 10, subPlanId: 20 },
      { audienceId: 2, audienceType: 'subgroup', parentAudienceId: 1, planId: 10, subPlanId: 20, groupId: 201 }
    ],
    seriesAudiences: [],
    schedules: []
  })
  assert.equal(resolved.completeness, 'invalid')
  assert.equal(resolved.diagnostics[0]?.code, 'invalid-subgroup-parent')
})

test('resolver ignores virtual audiences and cancelled schedules', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [
      { audienceId: 1, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 101 },
      { audienceId: 2, audienceType: 'virtual', planId: 10, subPlanId: 20, groupId: 101 }
    ],
    seriesAudiences: [{ seriesId: 11, audienceId: 1 }, { seriesId: 11, audienceId: 2 }],
    schedules: [
      { scheduleId: 100, seriesId: 11, academicHours: 72, cancelled: true },
      { scheduleId: 101, seriesId: 11, academicHours: 72 }
    ]
  })
  assert.equal(resolved.contributions.length, 1)
  assert.equal(resolved.contributions[0]?.lessonId, 101)
})

test('ten target groups with six completed groups produce sixty percent', () => {
  const audiences = Array.from({ length: 10 }, (_, index) => ({
    audienceId: index + 1,
    audienceType: 'group',
    planId: 10,
    subPlanId: 20,
    groupId: 100 + index
  }))
  const seriesAudiences = audiences.slice(0, 6).map((audience) => ({ seriesId: audience.audienceId, audienceId: audience.audienceId }))
  const schedules = audiences.slice(0, 6).map((audience) => ({
    scheduleId: audience.audienceId + 1000,
    seriesId: audience.audienceId,
    academicHours: 72
  }))
  const resolved = resolveGroupCoverageInput({ load: baseLoad, audiences, seriesAudiences, schedules })
  const result = calculateGroupLoadCoverage({
    targets: resolved.targets,
    contributions: resolved.contributions,
    targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics }
  })
  assert.equal(result.completionPercent, 60)
})

test('coverage is zero when target groups exist but there are no series', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [
      { audienceId: 1, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 101 },
      { audienceId: 2, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 102 }
    ],
    seriesAudiences: [],
    schedules: []
  })
  const result = calculateGroupLoadCoverage({ targets: resolved.targets, contributions: resolved.contributions, targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics } })
  assert.equal(result.completionPercent, 0)
  assert.equal(result.plannedHours, 144)
})

test('headcount changes do not affect group coverage', () => {
  const input = {
    load: baseLoad,
    audiences: [{ audienceId: 1, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 101 }],
    seriesAudiences: [{ seriesId: 11, audienceId: 1 }],
    schedules: [{ scheduleId: 100, seriesId: 11, academicHours: 36 }]
  }
  const first = resolveGroupCoverageInput(input)
  const second = resolveGroupCoverageInput({ ...input, audiences: [{ ...input.audiences[0], expectedCount: 9999 }] })
  const calculate = (resolved: ReturnType<typeof resolveGroupCoverageInput>) => calculateGroupLoadCoverage({ targets: resolved.targets, contributions: resolved.contributions, targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics } }).completionPercent
  assert.equal(calculate(first), calculate(second))
})

test('schedule-level audience overrides series audience without using students', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [
      { audienceId: 1, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 101 },
      { audienceId: 2, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 102 }
    ],
    seriesAudiences: [{ seriesId: 11, audienceId: 1 }],
    schedules: [{ scheduleId: 100, seriesId: 11, audienceIds: [2], academicHours: 72 }]
  })
  assert.deepEqual(resolved.contributions.map((item) => item.groupId), [102])
  const result = calculateGroupLoadCoverage({ targets: resolved.targets, contributions: resolved.contributions, targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics } })
  assert.equal(result.completionPercent, 50)
})

test('an explicitly compositionless schedule contributes no student-hour fallback', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [{ audienceId: 1, audienceType: 'group', planId: 10, subPlanId: 20, groupId: 101 }],
    seriesAudiences: [{ seriesId: 11, audienceId: 1 }],
    schedules: [{ scheduleId: 100, seriesId: 11, audienceIds: [], academicHours: 72 }]
  })
  assert.equal(resolved.contributions.length, 0)
  const result = calculateGroupLoadCoverage({ targets: resolved.targets, contributions: resolved.contributions, targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics } })
  assert.equal(result.completionPercent, 0)
})

test('known study-plan groups make an unscheduled load determinate at zero percent', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [],
    externalTargets: [101, 102, 102].map((groupId) => ({ facultyId: 2, groupOwner: 'A', groupId })),
    seriesAudiences: [],
    schedules: []
  })

  const coverage = calculateGroupLoadCoverage({
    targets: resolved.targets,
    contributions: resolved.contributions,
    targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics }
  })

  assert.deepEqual(resolved.targets.map((target) => target.groupId), [101, 102])
  assert.equal(resolved.completeness, 'complete')
  assert.equal(coverage.completionPercent, 0)
})

test('resolver preserves a group shared by several streams', () => {
  const resolved = resolveGroupCoverageInput({
    load: { ...baseLoad, subjectId: 218 },
    audiences: [
      { audienceId: 370, audienceType: 'stream', subjectId: 218, planId: 10, subPlanId: 20, audienceName: '101+102' },
      { audienceId: 371, audienceType: 'stream', subjectId: 218, planId: 10, subPlanId: 20, audienceName: '103+104' },
      { audienceId: 325, audienceType: 'group', subjectId: 218, planId: 10, subPlanId: 20, groupIds: [101], audienceName: '101' },
      { audienceId: 328, audienceType: 'group', subjectId: 218, planId: 10, subPlanId: 20, groupIds: [102], audienceName: '102' },
      { audienceId: 351, audienceType: 'group', subjectId: 218, planId: 10, subPlanId: 20, groupIds: [103], audienceName: '103' },
      { audienceId: 352, audienceType: 'group', subjectId: 218, planId: 10, subPlanId: 20, groupIds: [104], audienceName: '104' }
    ],
    audienceRelations: [
      { parentAudienceId: 370, childAudienceId: 325 },
      { parentAudienceId: 370, childAudienceId: 328 },
      { parentAudienceId: 371, childAudienceId: 325 },
      { parentAudienceId: 371, childAudienceId: 351 },
      { parentAudienceId: 371, childAudienceId: 352 }
    ],
    seriesAudiences: [],
    schedules: []
  })

  assert.deepEqual(resolved.audienceGroups.find((item) => item.audienceId === 370)?.groupIds, [101, 102])
  assert.deepEqual(resolved.audienceGroups.find((item) => item.audienceId === 371)?.groupIds, [101, 103, 104])
  assert.deepEqual(resolved.targets.map((item) => item.groupId).sort((a, b) => a - b), [101, 102, 103, 104])
  assert.equal(resolved.diagnostics.length, 0)
})

test('stream group ids remain usable when a shared child row is not repeated in the scoped result', () => {
  const resolved = resolveGroupCoverageInput({
    load: { ...baseLoad, subjectId: 218 },
    audiences: [
      { audienceId: 370, audienceType: 'stream', subjectId: 218, planId: 10, subPlanId: 20, groupIds: [325, 328], audienceName: '101+102' },
      { audienceId: 325, audienceType: 'group', subjectId: 3042, planId: 10, subPlanId: 20, groupIds: [325], audienceName: '101' }
    ],
    audienceRelations: [
      { parentAudienceId: 370, childAudienceId: 325 },
      { parentAudienceId: 370, childAudienceId: 328 }
    ],
    seriesAudiences: [],
    schedules: []
  })

  assert.deepEqual(resolved.audienceGroups.find((item) => item.audienceId === 370)?.groupIds, [325, 328])
  assert.deepEqual(resolved.targets.map((item) => item.groupId), [325, 328])
  assert.equal(resolved.diagnostics.length, 0)
})

test('overlapping streams do not double count one schedule for a group', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [
      { audienceId: 1, audienceType: 'stream', planId: 10, subPlanId: 20, audienceName: 'Поток A' },
      { audienceId: 2, audienceType: 'stream', planId: 10, subPlanId: 20, audienceName: 'Поток B' },
      { audienceId: 3, audienceType: 'group', planId: 10, subPlanId: 20, groupIds: [101], audienceName: '101' }
    ],
    audienceRelations: [
      { parentAudienceId: 1, childAudienceId: 3 },
      { parentAudienceId: 2, childAudienceId: 3 }
    ],
    seriesAudiences: [{ seriesId: 11, audienceId: 1 }, { seriesId: 11, audienceId: 2 }],
    schedules: [{ scheduleId: 100, seriesId: 11, audienceIds: [1, 2], academicHours: 72 }]
  })
  const result = calculateGroupLoadCoverage({
    targets: resolved.targets,
    contributions: resolved.contributions,
    targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics }
  })

  assert.equal(resolved.contributions.length, 1)
  assert.deepEqual(resolved.contributions[0]?.audienceIds, [1, 2])
  assert.equal(result.coveredHours, 72)
  assert.equal(result.completionPercent, 100)
})

test('diagnostics use audience names and distinguish empty composition from load failure', () => {
  const empty = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [{ audienceId: 370, audienceType: 'stream', planId: 10, subPlanId: 20, audienceName: '101+102' }],
    audienceRelations: [],
    audienceRelationsLoaded: true,
    seriesAudiences: [],
    schedules: []
  })
  assert.equal(empty.diagnostics[0]?.code, 'stream-empty')
  assert.equal(empty.diagnostics[0]?.audienceId, 370)
  assert.equal(empty.diagnostics[0]?.audienceName, '101+102')
  assert.match(empty.diagnostics[0]?.message ?? '', /101\+102/)

  const failed = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [{ audienceId: 370, audienceType: 'stream', planId: 10, subPlanId: 20, audienceName: '101+102' }],
    audienceRelations: [],
    audienceRelationsLoaded: false,
    seriesAudiences: [],
    schedules: []
  })
  assert.equal(failed.diagnostics[0]?.code, 'audience-relations-not-loaded')
  assert.match(failed.diagnostics[0]?.message ?? '', /Не удалось сопоставить/)
})

test('an unrelated subject stream does not invalidate current load', () => {
  const resolved = resolveGroupCoverageInput({
    load: { ...baseLoad, subjectId: 218 },
    audiences: [
      { audienceId: 900, audienceType: 'stream', subjectId: 999, planId: 10, subPlanId: 20, audienceName: 'Другая нагрузка' },
      { audienceId: 901, audienceType: 'group', subjectId: 218, planId: 10, subPlanId: 20, groupIds: [101], audienceName: '101' }
    ],
    audienceRelations: [],
    seriesAudiences: [],
    schedules: []
  })

  assert.deepEqual(resolved.targets.map((item) => item.groupId), [101])
  assert.equal(resolved.diagnostics.length, 0)
})

test('a stream with stale subject metadata contributes to independently defined targets', () => {
  const resolved = resolveGroupCoverageInput({
    load: { ...baseLoad, subjectId: 411908 },
    audiences: [
      { audienceId: 365, audienceType: 'stream', subjectId: 3042, planId: 10, subPlanId: 20, audienceName: '101-116' },
      { audienceId: 325, audienceType: 'group', planId: 10, subPlanId: 20, groupIds: [101], audienceName: '101' },
      { audienceId: 350, audienceType: 'group', planId: 10, subPlanId: 20, groupIds: [102], audienceName: '102' }
    ],
    audienceRelations: [
      { parentAudienceId: 365, childAudienceId: 325 },
      { parentAudienceId: 365, childAudienceId: 350 }
    ],
    seriesAudiences: [{ seriesId: 1579, audienceId: 365 }],
    schedules: [{ scheduleId: 17610, seriesId: 1579, audienceIds: [365], academicHours: 72 }]
  })

  assert.deepEqual(resolved.targets.map((target) => target.groupId), [101, 102])
  assert.equal(resolved.completeness, 'complete')
  assert.equal(resolved.diagnostics.length, 0)
  assert.deepEqual(resolved.contributions.map((item) => item.groupId), [101, 102])
  const coverage = calculateGroupLoadCoverage({
    targets: resolved.targets,
    contributions: resolved.contributions,
    targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics }
  })
  assert.equal(coverage.completionPercent, 100)
})

test('listener ids are only a fallback and are not merged with resolved Audience ids', () => {
  const resolved = resolveGroupCoverageInput({
    load: baseLoad,
    audiences: [{ audienceId: 325, audienceType: 'group', planId: 10, subPlanId: 20, groupIds: [325], audienceName: '101' }],
    externalTargets: [{ facultyId: 2, groupOwner: 'A', groupId: 32834 }],
    seriesAudiences: [],
    schedules: []
  })

  assert.deepEqual(resolved.targets.map((target) => target.groupId), [325])
})
