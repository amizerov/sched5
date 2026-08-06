import assert from 'node:assert/strict'
import test from 'node:test'
import { loadEnvConfig } from '@next/env'

const runDatabaseRegression = process.env.SCHED5_AUDIENCE_PREVIEW_INTEGRATION === '1'

test('план 583 определяется как бакалавриат и состав успешно сохраняется', {
  skip: runDatabaseRegression ? false : 'set SCHED5_AUDIENCE_PREVIEW_INTEGRATION=1 to run the database regression'
}, async () => {
  loadEnvConfig(process.cwd())
  const {
    deleteAudience,
    getAvailableGroupsForAudience,
    getSourceGroupsStudents,
    previewAudienceStructure,
    saveAudience
  } = await import('./audiences')
  const { sql } = await import('./db')

  let savedAudienceId: number | null = null
  try {
    const groups = await getAvailableGroupsForAudience({
      facultyId: 5,
      planId: 583,
      subPlanId: 1794,
      yearEnter: 2025,
      numTerm: 1
    })
    const groupIds = groups.map((group) => group.groupId)
    assert.equal(groupIds.length, 2)

    const students = await getSourceGroupsStudents({ facultyId: 5, groupIds })
    const memberIds = students.map((student) => student.studentId)
    assert.equal(memberIds.length, 14)

    const preview = await previewAudienceStructure({
      facultyId: 5,
      timetableId: 2204,
      educPlanId: 583,
      // Намеренно неверные входные подсказки: источник истины — recordsets[0][0].
      educationLevelId: 1,
      educationLevelName: 'Специалитет',
      educationFormId: 2,
      educationFormName: 'Очно-заочная',
      memberIds,
      partAudienceIds: []
    })

    assert.equal(preview.planCount, 1)
    assert.equal(preview.subplanCount, 1)
    assert.equal(preview.memberCount, 14)
    assert.equal(preview.educationContext.educationLevelId, 2)
    assert.equal(preview.educationContext.levels[0]?.name, 'Бакалавриат')
    assert.equal(preview.educationContext.educationFormId, 1)
    assert.equal(preview.educationContext.forms[0]?.name, 'Очная')
    assert.equal(preview.educationContext.plans[0]?.subplanId, 1794)
    assert.equal(preview.isCompatible, true)
    assert.equal(preview.incompatibilityReason, null)

    const saved = await saveAudience({
      name: `__regression_plan_583_${Date.now()}`,
      shortName: 'Регрессия плана 583',
      type: 'stream',
      facultyId: 5,
      timetableId: 2204,
      scopeType: 'timetable',
      educPlanId: 583,
      subPlanId: 1794,
      educationLevelId: 2,
      educationLevelName: 'Бакалавриат',
      educationFormId: 1,
      educationFormName: 'Очная',
      lockEducationToPlan: true,
      sourceGroupIds: groupIds,
      sourceGroupMemberIds: memberIds,
      memberIds,
      partAudienceIds: []
    })
    savedAudienceId = saved.id

    assert.equal(saved.educPlanId, 583)
    assert.ok(saved.subPlanIds.includes(1794))
    assert.equal(saved.educationLevelId, 2)
    assert.equal(saved.educationFormId, 1)
    assert.equal(saved.actualMemberCount, 14)
  } finally {
    try {
      if (savedAudienceId) await deleteAudience(savedAudienceId)
    } finally {
      await (sql as typeof sql & { close(): Promise<void> }).close()
    }
  }
})
