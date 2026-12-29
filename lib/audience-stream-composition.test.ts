import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { validateAudiencePartSelection } from './audience-composition-policy'

const audiencesSource = readFileSync(path.join(process.cwd(), 'lib', 'audiences.ts'), 'utf8')
const managerSource = readFileSync(
  path.join(process.cwd(), 'app', 'schedule', 'audiences', 'components', 'AudienceManager.tsx'),
  'utf8'
)
const compatibilitySql = readFileSync(path.join(process.cwd(), 'sql', 'fetch_series_audience_compatibility.sql'), 'utf8')
const validationSql = readFileSync(path.join(process.cwd(), 'sql', 'validate_plan_load_audience_assignments.sql'), 'utf8')
const planLoadValidationSource = readFileSync(path.join(process.cwd(), 'lib', 'plan-load-validation.ts'), 'utf8')
const pickerSource = readFileSync(path.join(process.cwd(), 'components', 'modals', 'AudiencePicker.tsx'), 'utf8')
const placementSql = readFileSync(path.join(process.cwd(), 'sql', 'check_schedule_placement.sql'), 'utf8')
const reportSql = readFileSync(path.join(process.cwd(), 'sql', 'fetch_printable_course_schedule.sql'), 'utf8')

const validateMixedContext = (left: Record<string, number>, right: Record<string, number>) =>
  validateAudiencePartSelection({
    parentAudienceId: 900,
    requestedChildIds: [201, 202],
    children: [
      { id: 201, type: 'group', isActive: true, ...left },
      { id: 202, type: 'group', isActive: true, ...right }
    ]
  } as Parameters<typeof validateAudiencePartSelection>[0])

test('stream accepts active local groups from different plans', () => {
  assert.equal(validateMixedContext({ planId: 10 }, { planId: 20 }), null)
})

test('stream accepts active local groups from different subplans', () => {
  assert.equal(validateMixedContext({ subplanId: 11 }, { subplanId: 21 }), null)
})

test('stream accepts active local groups from different education levels', () => {
  assert.equal(validateMixedContext({ educationLevelId: 1 }, { educationLevelId: 2 }), null)
})

test('stream rejects duplicate, self, inactive, missing and non-group children', () => {
  const activeGroup = { id: 201, type: 'group', isActive: true }
  assert.match(validateAudiencePartSelection({ parentAudienceId: 900, requestedChildIds: [201, 201], children: [activeGroup] }) ?? '', /дважды/)
  assert.match(validateAudiencePartSelection({ parentAudienceId: 201, requestedChildIds: [201], children: [activeGroup] }) ?? '', /сам себя/)
  assert.match(validateAudiencePartSelection({ parentAudienceId: 900, requestedChildIds: [201], children: [{ ...activeGroup, isActive: false }] }) ?? '', /неактивен/)
  assert.match(validateAudiencePartSelection({ parentAudienceId: 900, requestedChildIds: [202], children: [activeGroup] }) ?? '', /не найден/)
  assert.match(validateAudiencePartSelection({ parentAudienceId: 900, requestedChildIds: [201], children: [{ ...activeGroup, type: 'stream' }] }) ?? '', /только учебные группы/)
})

test('effective members use recursive AudiencePart and DISTINCT student ids', () => {
  assert.match(audiencesSource, /resolveEffectiveAudienceMemberIds/)
  assert.match(audiencesSource, /WITH roots\(audience_id\)[\s\S]*?AudienceTree AS/)
  assert.match(audiencesSource, /SELECT DISTINCT member\.student_id/)
  assert.match(audiencesSource, /OPTION \(MAXRECURSION 50\)/)
})

test('stream cards fall back to the summed expected counts of active child groups', () => {
  assert.match(compatibilitySql, /COUNT\(\*\) AS group_count,\s*SUM\(ISNULL\(child\.expected_count, 0\)\)[\s\S]*?INTO #ChildGroupCounts/)
  assert.match(compatibilitySql, /child\.AudienceType = N'group'/)
  assert.match(compatibilitySql, /ISNULL\(child\.is_active, 1\) = 1/)
  assert.match(compatibilitySql, /PRIMARY KEY CLUSTERED \(root_audience_id, audience_id\)/)
  assert.match(audiencesSource, /readAudienceComposition\(executor, \[id\]\)/)
  assert.match(audiencesSource, /readAudienceComposition\(pool, audienceIds/)
  assert.match(audiencesSource, /childGroupCountByAudienceId\.set\(row\.audience_id, row\.child_group_count\)/)
  assert.match(pickerSource, /plannedCount: audience\.plannedMemberCount,\s*actualCount: audience\.actualMemberCount/)
})

test('audience registry uses child group counts and expected students for streams', () => {
  assert.match(audiencesSource, /child_group_summaries AS \([\s\S]*?COUNT\(DISTINCT child\.id\) AS group_count[\s\S]*?SUM\(ISNULL\(child\.expected_count, 0\)\)/)
  assert.match(audiencesSource, /a\.AudienceType = N'stream'[\s\S]*?THEN childSummary\.group_count/)
  assert.match(audiencesSource, /Number\(row\.child_expected_count\) \|\| 0/)
  assert.match(audiencesSource, /COALESCE\(childSummary\.expected_count, 0\) = 0/)
})

test('stream save uses AudiencePart without NewStud identity or direct source-group members', () => {
  assert.match(managerSource, /sourceGroupIds: editor\.type === 'stream' \|\| isSubgroup \? \[\]/)
  assert.match(managerSource, /partAudienceIds: editor\.type === 'stream' \? editor\.partIds : \[\]/)
  assert.match(managerSource, /memberIds: editor\.type === 'stream' \? individualMemberIds/)
  assert.match(audiencesSource, /const relationInput = type === 'stream'[\s\S]*?sourceGroupIds: \[\]/)
  assert.match(audiencesSource, /INSERT INTO \$\{MSU_SCHED\}\.AudiencePlan[\s\S]*?childPlan\.plan_id/)
  assert.match(audiencesSource, /INSERT INTO \$\{MSU_SCHED\}\.AudienceSubplan[\s\S]*?childSubplan\.subplan_id/)
  assert.match(audiencesSource, /Этот поток хранит прямые группы NewStud по старой модели/)
})

test('modal stream selector lists manual local groups instead of NewStud groups', () => {
  assert.match(managerSource, /item\.type === 'group'[\s\S]*?item\.sourceSystem == null \|\| item\.sourceSystem === 'manual'/)
  assert.match(managerSource, /Поиск локальной учебной группы/)
  assert.match(managerSource, /NewStud:.*group\.groupName.*group\.groupId/s)
})

test('Series compatibility permits a mixed stream when it intersects the target load', () => {
  assert.match(compatibilitySql, /AudienceType = N'stream' AND compatibility\.eligible_count > 0 THEN 1/)
  assert.match(validationSql, /audience\.AudienceType <> N'stream'/)
  assert.match(validationSql, /intersection_count/)
})

test('Series compatibility permits an empty planned group or a stream made from groups in the exact plan scope', () => {
  assert.match(compatibilitySql, /audience_count <= 0 AND plannedComposition\.is_planned_composition = 1 THEN 1/)
  assert.match(compatibilitySql, /AudienceType = N'group'/)
  assert.match(compatibilitySql, /AudienceType = N'stream' AND ISNULL\(children\.group_count, 0\) > 0/)
  assert.match(compatibilitySql, /ISNULL\(children\.group_count, 0\) = 0 THEN N'в поток не добавлены группы'/)
  assert.match(compatibilitySql, /plannedContext\.has_current_plan = 0 THEN N'другой учебный план'/)
  assert.match(compatibilitySql, /audience\.year_enter = @year_enter/)
  assert.match(compatibilitySql, /audience\.num_term = @num_term/)
  assert.match(compatibilitySql, /planLink\.plan_id = @educ_plan_id/)
  assert.match(compatibilitySql, /Контингент не распределён/)
  assert.match(compatibilitySql, /в поток не добавлены группы/)
  assert.match(validationSql, /audience\.AudienceType AS audience_type/)
  assert.match(validationSql, /END AS has_group_parts/)
  assert.match(planLoadValidationSource, /const isEmptyPlannedGroup = row\.audience_type === 'group'/)
  assert.match(planLoadValidationSource, /const isEmptyPlannedStream = row\.audience_type === 'stream'/)
  assert.match(planLoadValidationSource, /if \(isEmptyPlannedGroup \|\| isEmptyPlannedSubgroup \|\| isEmptyPlannedStream\) continue/)
  assert.match(planLoadValidationSource, /не добавлены группы/)
})

test('picker and save both allow a planned subgroup via an active parent and its main subplan', () => {
  for (const source of [compatibilitySql, validationSql]) {
    assert.match(source, /parent_group\.id = audience\.parent_audience_id\s+AND parent_group\.AudienceType = N'group'\s+AND parent_group\.is_active = 1/)
    assert.match(source, /parent_group\.faculty_id = audience\.faculty_id\s+AND \(parent_group\.timetable_id = audience\.timetable_id/)
    assert.match(source, /NOT EXISTS \(SELECT 1 FROM msu_sched\.dbo\.AudiencePlan WHERE audience_id = audience\.id\)[\s\S]*?NOT EXISTS \(SELECT 1 FROM msu_sched\.dbo\.AudienceSubplan WHERE audience_id = audience\.id\)/)
    assert.match(source, /subplanLink\.audience_id = studyContext\.audience_id[\s\S]*?Sub_Plan_Num = 0/i)
  }
  assert.match(compatibilitySql, /subgroupContext\.is_eligible = 1 AND audience\.expected_count > 0/)
  assert.match(compatibilitySql, /WHEN audience\.AudienceType = N'subgroup' AND subgroupContext\.is_eligible = 0 THEN 0/)
  assert.match(planLoadValidationSource, /isEmptyPlannedSubgroup = row\.audience_type === 'subgroup'\s+&& isEmptyAudience\s+&& Number\(row\.expected_count\) > 0/)
})

test('empty compatible audiences are warnings rather than disabled choices', () => {
  assert.match(pickerSource, /warning = audience\.seriesCompatibilityReason === 'Контингент не распределён'/)
  assert.match(pickerSource, /compatibility\.warning[\s\S]*?border-\[#f59e0b\]/)
  assert.match(pickerSource, /group\.studentCount[\s\S]*?Контингент не распределён/)
  assert.match(audiencesSource, /checkType: 'audience_empty'[\s\S]*?severity: 'warning'/)
})

test('conflict checker and print recursively expand the same AudiencePart structure', () => {
  assert.match(placementSql, /SelectedAudienceTree/)
  assert.match(placementSql, /OtherAudienceTree/)
  assert.match(placementSql, /OtherAudienceTree AS other[\s\S]*?@SelectedAudienceScopes AS selected/)
  assert.equal(Array.from(placementSql.matchAll(/OPTION \(MAXRECURSION 0\)/g)).length, 2)
  assert.match(reportSql, /ScheduleAudienceTree/)
  assert.match(reportSql, /MatchingScheduleGroup/)
})
