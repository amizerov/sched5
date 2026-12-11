import 'server-only'

import { readFileSync } from 'fs'
import path from 'path'
import sql from 'mssql'
import { cacheLife, cacheTag } from 'next/cache'
import { getMsuSchedDbPool } from './db'
import { calculateGroupLoadCoverage, type GroupCoverageSummary } from './group-load-coverage'
import { resolveGroupCoverageInput } from './group-coverage-resolver'
import { buildExactFlowCompatibilityKey, buildPlanFlowClusters } from './plan-flows'
import { classifyPlanLoadResolution, resolutionStateToReplacementKind } from './plan-load-resolution'
import { getPlanLoadAvailability } from './plan-load-availability'
import { fetchPlanDisciplineRows } from './fetch-plan-disciplines'
import { fetchPlanFlowListeners } from './fetch-plan-flow-listeners'
export { buildEducPlanCoverageExplanation } from './plan-flow-coverage-explanation'
import type {
  PlanFlowExistingSeries,
  PlanFlowCoverageAudienceDetail,
  PlanFlowCoverageExplanation,
  PlanFlowCoverageGroupDetail,
  PlanFlowLoadCandidate,
  PlanFlowsPageData,
  PlanLoadKind
} from './plan-flow-types'

export type LoadPlanFlowsInput = {
  timetableId: number
  timetableCreatedAt?: string | null
  timetableName: string
  facultyId: number
  facultyName: string | null
  educPlanId: number
  academicYearStart: number
  kurs: number
  semestr: number
}

type AudienceBucket = {
  id: number
  name: string
  planId: number
  subPlanId: number
  subjectId: number | null
  audienceType: string
  parentAudienceId: number | null
  partParentAudienceId: number | null
  studentIds: Set<number>
  groupIds: number[]
  groupNames: string[]
}

function groupCoverageDetails(
  summary: GroupCoverageSummary,
  listenerGroupsById: Map<number, { groupName: string; groupOwner: string }>,
  audienceGroupNamesById: Map<number, string>
): PlanFlowCoverageGroupDetail[] {
  return summary.groups.map((group) => {
    const listenerGroup = listenerGroupsById.get(group.groupId)
    const audienceGroupName = audienceGroupNamesById.get(group.groupId)
    const listenerGroupName = listenerGroup?.groupName?.trim() ?? ''
    const hasTechnicalListenerName = !listenerGroupName
      || listenerGroupName === String(group.groupId)
      || new RegExp(`^(Группа|Состав)\\s*#?\\s*${group.groupId}$`, 'i').test(listenerGroupName)
    return {
      groupId: group.groupId,
      groupName: audienceGroupName || (!hasTechnicalListenerName ? listenerGroupName : '') || 'Учебная группа без названия',
      groupOwner: listenerGroup?.groupOwner ?? '',
      requiredHours: group.requiredHours,
      actualHours: group.actualHours,
      coveredHours: group.coveredHours,
      excessHours: group.excessHours,
      missingHours: group.missingHours,
      coveragePercent: group.completionPercent,
      status: group.status
    }
  })
}

function parseAudienceGroupNames(value: unknown): string[] {
  return String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function coverageRecommendations(summary: GroupCoverageSummary, groups: PlanFlowCoverageGroupDetail[], lessonCount: number): string[] {
  const recommendations: string[] = []
  const uncoveredCount = groups.filter((group) => group.status === 'uncovered').length
  const partialCount = groups.filter((group) => group.status === 'partial').length
  const indeterminateCount = groups.filter((group) => group.status === 'indeterminate').length

  if (uncoveredCount > 0 && lessonCount > 0) {
    recommendations.push(`Для ${uncoveredCount} ${uncoveredCount === 1 ? 'группы' : 'групп'} занятия не найдены.`)
  }
  if (partialCount > 0) {
    recommendations.push(`Для ${partialCount} ${partialCount === 1 ? 'группы' : 'групп'} размещено меньше нормативного количества часов.`)
  }
  if (indeterminateCount > 0) {
    recommendations.push('Для части групп невозможно достоверно определить целевой состав или принадлежность подгруппы.')
  }
  if (summary.excessHours != null && summary.excessHours > 0) {
    recommendations.push(`Фактическая нагрузка превышает норматив на ${summary.excessHours} группо-ч.`)
  }
  for (const diagnostic of summary.diagnostics) {
    if (!recommendations.includes(diagnostic.message)) recommendations.push(diagnostic.message)
  }
  return recommendations
}

type NewStudPlanFlowData = {
  rawLoadRows: Record<string, unknown>[]
  listenerRows: Record<string, unknown>[]
  educPlanName: string | null
}

const fetchRuntimeSqlPath = path.join(process.cwd(), 'sql', 'fetch_plan_flow_runtime.sql')
const fetchCoverageSqlPath = path.join(process.cwd(), 'sql', 'fetch_plan_flow_coverage.sql')
const productionFetchRuntimeSql = process.env.NODE_ENV === 'production'
  ? readFileSync(fetchRuntimeSqlPath, 'utf8')
  : null
const productionFetchCoverageSql = process.env.NODE_ENV === 'production'
  ? readFileSync(fetchCoverageSqlPath, 'utf8')
  : null

function getApplicationSql(sqlPath: string, productionSql: string | null): string {
  const sqlFile = productionSql ?? readFileSync(sqlPath, 'utf8')

  const markerPattern = /^-- APP_QUERY_BEGIN\s*$/m
  const markerMatch = markerPattern.exec(sqlFile)

  if (!markerMatch || markerMatch.index == null) {
    throw new Error(
      `В ${path.basename(sqlPath)} отсутствует отдельная строка -- APP_QUERY_BEGIN`
    )
  }

  return sqlFile
    .slice(markerMatch.index + markerMatch[0].length)
    .trim()
}

function getFetchRuntimeSql(): string {
  return getApplicationSql(fetchRuntimeSqlPath, productionFetchRuntimeSql)
}

function getFetchCoverageSql(): string {
  return getApplicationSql(fetchCoverageSqlPath, productionFetchCoverageSql)
}

function positiveInt(value: unknown): number | null {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : null
}

function valueNumber(value: unknown): number {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : 0
}

function formatGroupCount(value: number): string {
  const count = Math.max(0, Math.trunc(value))
  const mod100 = count % 100
  const mod10 = count % 10
  const word = mod100 >= 11 && mod100 <= 14
    ? 'групп'
    : mod10 === 1
      ? 'группа'
      : mod10 >= 2 && mod10 <= 4
        ? 'группы'
        : 'групп'
  return `${count} ${word}`
}

function chooseAudience(
  buckets: AudienceBucket[],
  subPlanId: number,
  subjectId: number
): { audience: AudienceBucket | null; ambiguous: boolean } {
  const scoped = buckets.filter((bucket) => bucket.subPlanId === subPlanId)
  const exact = scoped.filter((bucket) => bucket.subjectId === subjectId)
  if (exact.length === 1) return { audience: exact[0], ambiguous: false }
  if (exact.length > 1) return { audience: null, ambiguous: true }

  const generic = scoped.filter((bucket) => bucket.subjectId == null)
  if (generic.length === 1) return { audience: generic[0], ambiguous: false }
  if (generic.length > 1) return { audience: null, ambiguous: true }
  if (scoped.length === 1) return { audience: scoped[0], ambiguous: false }
  return { audience: null, ambiguous: scoped.length > 1 }
}

function makeLoadKey(compTermId: number, classTypeId: number): string {
  return `${compTermId}|${classTypeId}`
}

function planLoadActivity(activityType: unknown): {
  classTypeId: number
  classTypeName: string
  kind: PlanLoadKind
} {
  const classTypeName = String(activityType ?? '').trim()
  const normalized = classTypeName.toLowerCase()
  if (normalized.includes('\u043b\u0435\u043a')) return { classTypeId: 1, classTypeName, kind: 'lecture' }
  if (normalized.includes('\u0441\u0435\u043c')) return { classTypeId: 2, classTypeName, kind: 'seminar' }
  if (normalized.includes('\u043b\u0430\u0431')) return { classTypeId: 3, classTypeName, kind: 'laboratory' }
  if (normalized.includes('\u043f\u0440\u0430\u043a')) return { classTypeId: 4, classTypeName, kind: 'practice' }
  throw new Error(`Unsupported plan-load activity type: ${classTypeName || '(empty)'}`)
}

function mapPlanDisciplineRow(row: Record<string, unknown>, educPlanName: string | null): Record<string, unknown> {
  const activity = planLoadActivity(row.Activity_Type)
  return {
    comp_term_id: row.Component_ID ?? row.PrK_Comp_Term,
    educ_plan_name: educPlanName,
    cod_order_id: row.Subject_Order_ID ?? row.PrK_Subject_Order,
    sub_plan_id: row.Sub_Plan_ID ?? row.PrK_Sub_Plan,
    sub_plan_num: row.Sub_Plan_Num,
    sub_plan_name: row.Sub_Plan_Name,
    subject_id: row.Subject_ID,
    subject_name: row.Subject_Name ?? row.Discipline_Name,
    num_term: row.Num_Term,
    weeks_count: row.Weeks_Count ?? row.weeksCount,
    class_type_id: activity.classTypeId,
    class_type_name: activity.classTypeName,
    load_kind: activity.kind,
    hours_per_week: row.Hours_Per_Week ?? row.hoursPerWeek,
    total_hours: row.Total_Hours ?? row.totalHours,
    substitute: row.Substitute,
    subject_order_subst: row.SubjectOrderSubst,
    sup_property: row.SupProperty,
    special_treatment_id: row.SpecialTreatmentId,
    target_group_count: row.Group_Count,
    target_student_count: row.Student_Count,
    replacement_kind: row.ReplacementKind
  }
}

async function loadNewStudPlanFlowData(
  nfirm: number,
  educPlanId: number,
  academicYear: number,
  course: number,
  semesterInCourse: number
): Promise<NewStudPlanFlowData> {
  'use cache'

  cacheLife('max')
  cacheTag(`plan-flows-newstud:${nfirm}:${educPlanId}:${academicYear}:${course}:${semesterInCourse}`)

  const yearEnter = academicYear - course + 1
  const [disciplineRows, listenerData] = await Promise.all([
    fetchPlanDisciplineRows({
      nFirm: nfirm,
      planId: educPlanId,
      subPlanId: null,
      academicYear,
      course,
      semesterInCourse
    }),
    fetchPlanFlowListeners({ nFirm: nfirm, planId: educPlanId, yearEnter })
  ])

  return {
    rawLoadRows: disciplineRows.map((row) => mapPlanDisciplineRow(row, listenerData.educPlanName)),
    listenerRows: listenerData.rows,
    educPlanName: listenerData.educPlanName
  }
}

export type PlanFlowCoverageSummary = {
  plannedStudentHours: number
  coveredStudentHours: number
  plannedGroupHours: number
  coveredGroupHours: number
  coveragePercent: number | null
  coverageReason: string | null
}

/**
 * Рассчитывает только сводное покрытие плана. Для карточек планов не нужен
 * тяжёлый runtime-набор редактора: преподаватели, названия составов, группы,
 * серии и слоты не загружаются.
 */
export async function loadPlanFlowCoverageSummary(
  input: LoadPlanFlowsInput
): Promise<PlanFlowCoverageSummary> {
  const totalStartedAt = performance.now()
  const yearEnter = input.academicYearStart - input.kurs + 1
  const { rawLoadRows, listenerRows } = await loadNewStudPlanFlowData(
    input.facultyId,
    input.educPlanId,
    input.academicYearStart,
    input.kurs,
    input.semestr
  )
  const numTerm = positiveInt(rawLoadRows[0]?.num_term) ?? 0
  const targetGroupIdsBySubPlanId = new Map<number, Set<number>>()
  for (const row of listenerRows) {
    const subPlanId = positiveInt(row.sub_plan_id)
    const groupId = positiveInt(row.group_id)
    if (!subPlanId || !groupId) continue
    const groupIds = targetGroupIdsBySubPlanId.get(subPlanId) ?? new Set<number>()
    groupIds.add(groupId)
    targetGroupIdsBySubPlanId.set(subPlanId, groupIds)
  }

  const runtimeStartedAt = performance.now()
  const pool = await getMsuSchedDbPool()
  const runtime = await pool.request()
    .input('nfirm', sql.Int, input.facultyId)
    .input('timetable_id', sql.Int, input.timetableId)
    .input('educ_plan_id', sql.Int, input.educPlanId)
    .input('year_enter', sql.Int, yearEnter)
    .input('num_term', sql.Int, numTerm)
    .query(getFetchCoverageSql())
  if (process.env.NODE_ENV === 'development') {
    const coverageRecordsets = (runtime.recordsets ?? []) as any[]
    console.log(`[plan-flow-coverage] runtime: ${(performance.now() - runtimeStartedAt).toFixed(1)} ms`, {
      educPlanId: input.educPlanId,
      rowCount: coverageRecordsets[0]?.length ?? 0
    })
  }

  const recordsets = (runtime.recordsets ?? []) as any[]
  const linkRows = (recordsets[0] ?? []) as Record<string, unknown>[]
  const audienceRows = (recordsets[1] ?? []) as Record<string, unknown>[]
  const scheduleRows = (recordsets[2] ?? []) as Record<string, unknown>[]
  const audienceRelationRows = (recordsets[3] ?? []) as Record<string, unknown>[]
  const audienceRelations = audienceRelationRows.map((row) => ({
    parentAudienceId: Number(row.parent_audience_id),
    childAudienceId: Number(row.child_audience_id)
  })).filter((row) => row.parentAudienceId > 0 && row.childAudienceId > 0)
  const coverageAudiences = audienceRows.flatMap((row) => {
    const audienceId = positiveInt(row.audience_id)
    return audienceId ? [{
      audienceId,
      audienceType: String(row.audience_type ?? 'group'),
      audienceName: String(row.audience_name ?? '').trim() || null,
      subjectId: positiveInt(row.subject_id),
      parentAudienceId: positiveInt(row.parent_audience_id),
      partParentAudienceId: positiveInt(row.part_parent_audience_id),
      planId: input.educPlanId,
      subPlanId: positiveInt(row.subplan_id),
      groupId: positiveInt(row.group_id)
    }] : []
  })
  const schedulesById = new Map<number, any>()
  for (const row of scheduleRows) {
    const scheduleId = positiveInt(row.schedule_id)
    const seriesId = positiveInt(row.series_id)
    if (!scheduleId || !seriesId) continue
    const schedule = schedulesById.get(scheduleId) ?? {
      scheduleId,
      seriesId,
      academicHours: Math.max(0, valueNumber(row.academic_hours)),
      cancelled: row.is_cancelled === true || Number(row.is_cancelled) === 1,
      audienceIds: [] as number[]
    }
    const audienceId = positiveInt(row.audience_id)
    if (audienceId && !schedule.audienceIds.includes(audienceId)) schedule.audienceIds.push(audienceId)
    schedulesById.set(scheduleId, schedule)
  }

  let plannedStudentHours = 0
  let coveredStudentHours = 0
  let coverageReason: string | null = null
  for (const row of rawLoadRows) {
    const subjectId = Number(row.subject_id)
    const resolution = classifyPlanLoadResolution({
      substitute: row.substitute == null ? null : Number(row.substitute),
      specialTreatmentId: row.special_treatment_id == null ? null : Number(row.special_treatment_id),
      subjectOrderSubst: row.subject_order_subst == null ? null : Number(row.subject_order_subst),
      supProperty: row.sup_property == null ? null : Number(row.sup_property),
      subjectId
    })
    if (!resolution.isSchedulable) continue

    const compTermId = Number(row.comp_term_id)
    const classTypeId = Number(row.class_type_id)
    const requiredHours = Math.max(0, valueNumber(row.hours_per_week))
      * Math.max(0, Math.trunc(valueNumber(row.weeks_count)))
    const seriesIds = new Set(linkRows
      .filter((link) => Number(link.comp_term_id) === compTermId && Number(link.class_type_id) === classTypeId)
      .map((link) => positiveInt(link.series_id))
      .filter((seriesId): seriesId is number => seriesId != null))
    const seriesAudienceRows = linkRows
      .filter((link) => seriesIds.has(Number(link.series_id)))
      .map((link) => ({ seriesId: Number(link.series_id), audienceId: Number(link.audience_id) }))
      .filter((item) => item.seriesId > 0 && item.audienceId > 0)
    const loadSchedules = Array.from(schedulesById.values()).filter((schedule) => seriesIds.has(schedule.seriesId))
    const resolved = resolveGroupCoverageInput({
      load: { loadId: compTermId, facultyId: input.facultyId, educPlanId: input.educPlanId, subPlanId: Number(row.sub_plan_id), subjectId, requiredHours },
      audiences: seriesIds.size === 0 && loadSchedules.length === 0 ? [] : coverageAudiences,
      audienceRelations,
      audienceRelationsLoaded: recordsets.length > 3,
      targetGroupIds: Array.from(targetGroupIdsBySubPlanId.get(Number(row.sub_plan_id)) ?? []),
      seriesAudiences: seriesAudienceRows,
      schedules: loadSchedules
    })
    const coverage = calculateGroupLoadCoverage({
      targets: resolved.targets,
      contributions: resolved.contributions,
      targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics }
    })
    if (coverage.completeness !== 'complete') {
      coverageReason ??= coverage.diagnostics[0]?.code ?? 'coverage-indeterminate'
      continue
    }
    plannedStudentHours += coverage.plannedHours
    coveredStudentHours += coverage.coveredHours ?? 0
  }

  const summary = {
    plannedStudentHours,
    coveredStudentHours,
    plannedGroupHours: plannedStudentHours,
    coveredGroupHours: coveredStudentHours,
    coveragePercent: plannedStudentHours > 0
      ? Math.round((coveredStudentHours / plannedStudentHours) * 10000) / 100
      : null,
    coverageReason
  }
  if (process.env.NODE_ENV === 'development') {
    console.log(`[plan-flow-coverage] total: ${(performance.now() - totalStartedAt).toFixed(1)} ms`, {
      educPlanId: input.educPlanId,
      loadCount: rawLoadRows.length
    })
  }
  return summary
}

export async function loadPlanFlows(input: LoadPlanFlowsInput): Promise<PlanFlowsPageData> {
  const totalStartedAt = performance.now()
  const yearEnter = input.academicYearStart - input.kurs + 1

  const loadsStartedAt = performance.now()
  const { rawLoadRows, listenerRows, educPlanName } = await loadNewStudPlanFlowData(
    input.facultyId,
    input.educPlanId,
    input.academicYearStart,
    input.kurs,
    input.semestr
  )
  const numTerm = positiveInt(rawLoadRows[0]?.num_term) ?? 0
  const groupKeysBySubPlanId = new Map<number, Set<string>>()
  const studentIdsBySubPlanGroupKey = new Map<string, Set<number>>()
  const listenerGroupsBySubPlanId = new Map<number, Map<string, {
    groupId: number
    groupOwner: string
    groupName: string
    studentIds: Set<number>
  }>>()
  for (const row of listenerRows) {
    const subPlanId = positiveInt(row.sub_plan_id)
    const groupId = positiveInt(row.group_id)
    if (!subPlanId || !groupId) continue
    const groupKey = `${String(row.group_owner ?? '')}|${groupId}`
    const groupOwner = String(row.group_owner ?? '')
    const groupsByKey = listenerGroupsBySubPlanId.get(subPlanId) ?? new Map()
    const listenerGroup = groupsByKey.get(groupKey) ?? {
      groupId,
      groupOwner,
      groupName: String(row.group_name ?? '').trim() || `Группа ${groupId}`,
      studentIds: new Set<number>()
    }
    groupsByKey.set(groupKey, listenerGroup)
    listenerGroupsBySubPlanId.set(subPlanId, groupsByKey)
    const groupKeys = groupKeysBySubPlanId.get(subPlanId) ?? new Set<string>()
    groupKeys.add(groupKey)
    groupKeysBySubPlanId.set(subPlanId, groupKeys)

    const studentId = positiveInt(row.student_id)
    if (studentId) {
      listenerGroup.studentIds.add(studentId)
      const subPlanGroupKey = `${subPlanId}|${groupKey}`
      const studentIds = studentIdsBySubPlanGroupKey.get(subPlanGroupKey) ?? new Set<number>()
      studentIds.add(studentId)
      studentIdsBySubPlanGroupKey.set(subPlanGroupKey, studentIds)
    }
  }
  if (process.env.NODE_ENV === 'development') {
    console.log(`[plan-flows] load loads: ${(performance.now() - loadsStartedAt).toFixed(1)} ms`)
  }

  const runtimeStartedAt = performance.now()
  const detailsPool = await getMsuSchedDbPool()
  const runtime = await detailsPool.request()
    .input('nfirm', sql.Int, input.facultyId)
    .input('timetable_id', sql.Int, input.timetableId)
    .input('educ_plan_id', sql.Int, input.educPlanId)
    .input('year_enter', sql.Int, yearEnter)
    .input('num_term', sql.Int, numTerm)
    .input('academic_year_start', sql.Int, input.academicYearStart)
    .input('kurs', sql.Int, input.kurs)
    .query(getFetchRuntimeSql())

  const recordsets = (runtime.recordsets ?? []) as any[]
  const audienceRows = (recordsets[0] ?? []) as any[]
  const linkRows = (recordsets[1] ?? []) as any[]
  const prepodRows = (recordsets[2] ?? []) as any[]
  const existingSeriesRows = (recordsets[3] ?? []) as any[]
  const existingSeriesAudienceRows = (recordsets[4] ?? []) as any[]
  const existingSeriesSlotRows = (recordsets[5] ?? []) as any[]
  const scheduleRows = (recordsets[6] ?? []) as any[]
  const audienceRelationRows = (recordsets[7] ?? []) as any[]
  const audienceRelations = audienceRelationRows.map((relation) => ({
    parentAudienceId: Number(relation.parent_audience_id),
    childAudienceId: Number(relation.child_audience_id)
  })).filter((relation) => relation.parentAudienceId > 0 && relation.childAudienceId > 0)
  if (process.env.NODE_ENV === 'development') {
    console.log(`[plan-flows] load audiences: ${(performance.now() - runtimeStartedAt).toFixed(1)} ms`)
  }

  const audiencesByScope = new Map<string, AudienceBucket>()
  for (const row of audienceRows) {
    const audienceId = positiveInt(row.audience_id)
    const subPlanId = positiveInt(row.subplan_id)
    if (!audienceId || !subPlanId) continue
    const subjectId = positiveInt(row.subject_id)
    const scopeKey = `${audienceId}|${subPlanId}|${subjectId ?? 0}`
    const bucket = audiencesByScope.get(scopeKey) ?? {
      id: audienceId,
      name: String(row.audience_name ?? '').trim() || `Состав #${audienceId}`,
      planId: input.educPlanId,
      subPlanId,
      subjectId,
      audienceType: String(row.audience_type ?? '').trim() || 'group',
      parentAudienceId: positiveInt(row.parent_audience_id),
      partParentAudienceId: positiveInt(row.part_parent_audience_id),
      studentIds: new Set<number>(),
      groupIds: String(row.group_ids ?? '').split(',').map(Number).filter((id) => Number.isInteger(id) && id > 0),
      groupNames: parseAudienceGroupNames(row.group_names)
    }
    const studentId = positiveInt(row.student_id)
    if (studentId) bucket.studentIds.add(studentId)
    audiencesByScope.set(scopeKey, bucket)
  }
  const audienceBuckets = Array.from(audiencesByScope.values())
  const schedulesById = new Map<number, { scheduleId: number; seriesId: number; academicHours: number; cancelled: boolean; audienceIds: number[] }>()
  for (const row of scheduleRows) {
    const scheduleId = positiveInt(row.schedule_id)
    const seriesId = positiveInt(row.series_id)
    if (!scheduleId || !seriesId) continue
    const schedule = schedulesById.get(scheduleId) ?? {
      scheduleId,
      seriesId,
      academicHours: Math.max(0, valueNumber(row.academic_hours)),
      cancelled: Boolean(row.is_cancelled),
      audienceIds: []
    }
    const audienceId = positiveInt(row.audience_id)
    if (audienceId && !schedule.audienceIds.includes(audienceId)) schedule.audienceIds.push(audienceId)
    schedulesById.set(scheduleId, schedule)
  }

  const linksByLoadKey = new Map<string, any[]>()
  for (const row of linkRows) {
    const key = makeLoadKey(Number(row.comp_term_id), Number(row.class_type_id))
    const rows = linksByLoadKey.get(key) ?? []
    rows.push(row)
    linksByLoadKey.set(key, rows)
  }
  const prepodsByLoadKey = new Map<string, any>()
  for (const row of prepodRows) {
    prepodsByLoadKey.set(makeLoadKey(Number(row.comp_term_id), Number(row.class_type_id)), row)
  }

  const listenerGroupDetailsById = new Map<number, { groupName: string; groupOwner: string }>()
  for (const groups of listenerGroupsBySubPlanId.values()) {
    for (const group of groups.values()) {
      if (!listenerGroupDetailsById.has(group.groupId)) {
        listenerGroupDetailsById.set(group.groupId, {
          groupName: group.groupName,
          groupOwner: group.groupOwner
        })
      }
    }
  }
  const audienceById = new Map<number, AudienceBucket>()
  for (const audience of audienceBuckets) {
    if (!audienceById.has(audience.id)) audienceById.set(audience.id, audience)
  }
  const audienceGroupNamesById = new Map<number, string>()
  for (const audience of audienceBuckets) {
    const directAudienceName = audience.name.trim()
    if (audience.audienceType.toLowerCase() === 'group'
      && directAudienceName
      && !/^Состав\s*#?\d+$/i.test(directAudienceName)) {
      audienceGroupNamesById.set(audience.id, directAudienceName)
    }
    for (const [index, groupId] of audience.groupIds.entries()) {
      const groupName = audience.groupNames[index]?.trim() || (audience.groupIds.length === 1 ? directAudienceName : '')
      if (!groupName || /^Состав\s*#?\d+$/i.test(groupName)) continue
      const currentName = audienceGroupNamesById.get(groupId)
      if (!currentName || /^Состав\s*#?\d+$/i.test(currentName)) {
        audienceGroupNamesById.set(groupId, groupName)
      }
    }
  }

  const coverageStartedAt = performance.now()
  const loads: PlanFlowLoadCandidate[] = rawLoadRows.map((row: any) => {
    const compTermId = Number(row.comp_term_id)
    const classTypeId = Number(row.class_type_id)
    const subPlanId = Number(row.sub_plan_id)
    const subjectId = Number(row.subject_id)
    const hoursPerWeek = valueNumber(row.hours_per_week)
    const weeksCount = Math.trunc(valueNumber(row.weeks_count))
    const requiredHours = hoursPerWeek * weeksCount
    const targetStudentCount = Math.max(0, Math.trunc(valueNumber(row.target_student_count)))
    const existingLinks = linksByLoadKey.get(makeLoadKey(compTermId, classTypeId)) ?? []
    const linkedSeriesIds = new Set<number>()
    const seriesAudienceAssignments = new Map<number, number | null>()
    for (const link of existingLinks) {
      const seriesId = positiveInt(link.series_id)
      if (!seriesId) continue
      linkedSeriesIds.add(seriesId)
      if (!seriesAudienceAssignments.has(seriesId) || positiveInt(link.audience_id) != null) {
        seriesAudienceAssignments.set(seriesId, positiveInt(link.audience_id))
      }
    }
    const resolution = classifyPlanLoadResolution({
      substitute: row.substitute == null ? null : Number(row.substitute),
      specialTreatmentId: row.special_treatment_id == null ? null : Number(row.special_treatment_id),
      subjectOrderSubst: row.subject_order_subst == null ? null : Number(row.subject_order_subst),
      supProperty: row.sup_property == null ? null : Number(row.sup_property),
      subjectId
    })
    const linkedAudienceIds = Array.from(new Set(
      existingLinks
        .map((link) => positiveInt(link.audience_id))
        .filter((audienceId): audienceId is number => audienceId != null)
    ))
    const linkedAudienceId = linkedAudienceIds.length === 1 ? linkedAudienceIds[0] : null
    const linkedAudience = linkedAudienceId
      ? audienceBuckets.find((bucket) =>
          bucket.id === linkedAudienceId
          && bucket.subPlanId === subPlanId
          && (bucket.subjectId == null || bucket.subjectId === subjectId)
        ) ?? null
      : null
    const selected = linkedAudienceIds.length > 1
      ? { audience: null, ambiguous: true }
      : linkedAudience
      ? { audience: linkedAudience, ambiguous: false }
      : chooseAudience(audienceBuckets, subPlanId, subjectId)
    const prepod = prepodsByLoadKey.get(makeLoadKey(compTermId, classTypeId))
    const replacementKind = Number(row.substitute) === 1 && Number(row.special_treatment_id) === 9
      ? 'MFK_CHOICE'
      : resolutionStateToReplacementKind(resolution.state)
    const subPlanNum = row.sub_plan_num == null ? null : Number(row.sub_plan_num)
    const groupKeys = Array.from(groupKeysBySubPlanId.get(subPlanId) ?? [])
    const groupStudentIds = Array.from(new Set(
      groupKeys.flatMap((groupKey) => (
        Array.from(studentIdsBySubPlanGroupKey.get(`${subPlanId}|${groupKey}`) ?? [])
      ))
    ))
    const targetStudentIds = groupStudentIds
    const targetStudentIdSet = new Set(targetStudentIds)
    const selectedStudentIds = selected.audience
      ? Array.from(selected.audience.studentIds).filter((studentId) => targetStudentIdSet.has(studentId))
      : []
    if (process.env.NODE_ENV === 'development' && targetStudentIds.length !== targetStudentCount) {
      console.error('[plan-flows] target student ids/count mismatch', {
        compTermId,
        classTypeId,
        subPlanId,
        targetStudentCount,
        targetStudentIdsCount: targetStudentIds.length
      })
    }
    const listenerGroups = Array.from(listenerGroupsBySubPlanId.get(subPlanId)?.values() ?? []).map((group) => ({
      groupId: group.groupId,
      groupOwner: group.groupOwner,
      groupName: group.groupName,
      studentIds: Array.from(group.studentIds),
      subPlanId
    }))
    const coverageAudiences = audienceBuckets.map((bucket) => ({
      audienceId: bucket.id,
      audienceType: bucket.audienceType,
      audienceName: bucket.name,
      subjectId: bucket.subjectId,
      planId: bucket.planId,
      parentAudienceId: bucket.parentAudienceId,
      partParentAudienceId: bucket.partParentAudienceId,
      subPlanId: bucket.subPlanId,
      groupIds: bucket.groupIds
    }))
    const coverageSeriesAudiences = existingLinks
      .map((link) => ({ seriesId: positiveInt(link.series_id), audienceId: positiveInt(link.audience_id) }))
      .filter((item): item is { seriesId: number; audienceId: number } => item.seriesId != null && item.audienceId != null)
    const coverageSchedules = Array.from(schedulesById.values()).filter((schedule) => linkedSeriesIds.has(schedule.seriesId))
    const resolvedCoverage = resolveGroupCoverageInput({
      load: { loadId: compTermId, facultyId: input.facultyId, educPlanId: input.educPlanId, subPlanId, subjectId, requiredHours },
      audiences: linkedSeriesIds.size === 0 && coverageSchedules.length === 0 ? [] : coverageAudiences,
      audienceRelations,
      audienceRelationsLoaded: recordsets.length > 7,
      targetGroupIds: listenerGroups.map((group) => group.groupId),
      seriesAudiences: coverageSeriesAudiences,
      schedules: coverageSchedules
    })
    const groupCoverage = calculateGroupLoadCoverage({
      targets: resolvedCoverage.targets,
      contributions: resolvedCoverage.contributions,
      targetResolution: { completeness: resolvedCoverage.completeness, diagnostics: resolvedCoverage.diagnostics }
    })
    const groups = groupCoverageDetails(groupCoverage, listenerGroupDetailsById, audienceGroupNamesById)
    const audienceGroupsById = new Map(
      resolvedCoverage.audienceGroups.map((item) => [item.audienceId, item.groupIds])
    )
    const audienceDetails: PlanFlowCoverageAudienceDetail[] = Array.from(linkedSeriesIds).flatMap((seriesId) => {
      const audienceIds = coverageSeriesAudiences
        .filter((item) => item.seriesId === seriesId)
        .map((item) => item.audienceId)
      const groupIds = Array.from(new Set(audienceIds.flatMap((audienceId) => audienceGroupsById.get(audienceId) ?? [])))
      const targetIds = new Set(groupIds)
      const flowCoverage = calculateGroupLoadCoverage({
        targets: resolvedCoverage.targets.filter((target) => targetIds.has(target.groupId)),
        contributions: resolvedCoverage.contributions.filter((contribution) => (
          contribution.seriesId === seriesId
          && targetIds.has(contribution.groupId)
          && (contribution.audienceIds?.some((audienceId) => audienceIds.includes(audienceId)) ?? true)
        )),
        targetResolution: { completeness: resolvedCoverage.completeness, diagnostics: resolvedCoverage.diagnostics }
      })
      const flowGroups = groupCoverageDetails(flowCoverage, listenerGroupDetailsById, audienceGroupNamesById)
      const names = audienceIds
        .map((audienceId) => audienceById.get(audienceId)?.name)
        .filter((name): name is string => Boolean(name))
      return [{
        seriesId,
        audienceIds,
        audienceNames: Array.from(new Set(names)),
        groupIds,
        requiredHours: flowCoverage.requiredHours,
        actualHours: flowCoverage.actualHours,
        coveredHours: flowCoverage.coveredHours,
        coveragePercent: flowCoverage.completionPercent,
        status: flowCoverage.status,
        groups: flowGroups
      }]
    })
    const coverageExplanation: PlanFlowCoverageExplanation = {
      subjectName: String(row.subject_name ?? '').trim(),
      classTypeName: String(row.class_type_name ?? '').trim(),
      subPlanId,
      subPlanName: String(row.sub_plan_name ?? '').trim(),
      course: input.kurs,
      requiredHours,
      requiredGroupHours: groupCoverage.requiredHours,
      actualGroupHours: groupCoverage.actualHours,
      coveredGroupHours: groupCoverage.coveredHours,
      missingGroupHours: groupCoverage.missingHours,
      excessGroupHours: groupCoverage.excessHours,
      coveragePercent: groupCoverage.completionPercent,
      targetGroupCount: groups.length,
      fullyCoveredGroupCount: groups.filter((group) => group.status === 'covered').length,
      partiallyCoveredGroupCount: groups.filter((group) => group.status === 'partial').length,
      uncoveredGroupCount: groups.filter((group) => group.status === 'uncovered').length,
      indeterminateGroupCount: groups.filter((group) => group.status === 'indeterminate').length,
      completeness: groupCoverage.completeness,
      diagnostics: groupCoverage.diagnostics,
      lessonCount: coverageSchedules.length,
      recommendations: coverageRecommendations(groupCoverage, groups, coverageSchedules.length),
      groups,
      audiences: audienceDetails
    }
    const legacyReason = groupCoverage.status === 'indeterminate'
      ? (groupCoverage.diagnostics[0]?.code ?? 'coverage-indeterminate')
      : null
    const coverageDataError = groupCoverage.completeness !== 'complete'
    const coveredHours = (groupCoverage.coveredHours ?? 0) / Math.max(1, resolvedCoverage.targets.length)
    const fulfilledHours = coveredHours
    const remainingHours = Math.max(0, requiredHours - fulfilledHours)
    const coverageStatus = groupCoverage.status === 'covered'
      ? 'covered'
      : groupCoverage.status === 'partial'
        ? 'partial'
        : groupCoverage.status === 'uncovered'
          ? 'uncovered'
          : 'uncovered'
    const availability = getPlanLoadAvailability({
      isSchedulable: resolution.isSchedulable,
      resolutionReason: resolution.reason,
      coverageStatus,
      audienceIsAmbiguous: selected.ambiguous,
      selectedAudienceMemberCount: selected.audience ? selectedStudentIds.length : null
    })

    return {
      nfirm: input.facultyId,
      timetableId: input.timetableId,
      educPlanId: input.educPlanId,
      subPlanId,
      subPlanName: String(row.sub_plan_name ?? '').trim(),
      subPlanNum,
      compTermId,
      codOrderId: Number(row.cod_order_id),
      subjectId,
      subjectName: String(row.subject_name ?? '').trim(),
      classTypeId,
      classTypeName: String(row.class_type_name ?? '').trim(),
      kind: String(row.load_kind) as PlanLoadKind,
      yearEnter,
      numTerm,
      hoursPerWeek,
      weeksCount,
      totalHours: requiredHours,
      audienceId: selected.audience?.id ?? null,
      audienceName: selected.audience?.name ?? null,
      studentCount: selectedStudentIds.length,
      studentIds: selectedStudentIds,
      groupKeys,
      groupStudentIds,
      targetStudentIds,
      listenerGroups,
      targetStudentCount,
      plannedStudentHours: resolution.isSchedulable ? groupCoverage.plannedHours : null,
      coveredStudentHours: resolution.isSchedulable ? groupCoverage.coveredHours : null,
      plannedGroupHours: resolution.isSchedulable ? groupCoverage.plannedHours : null,
      coveredGroupHours: resolution.isSchedulable ? groupCoverage.coveredHours : null,
      coveragePercent: resolution.isSchedulable ? groupCoverage.completionPercent : null,
      coverageAlgorithm: 'group-based',
      legacyReason,
      coverageDataError,
      coveredHours,
      requiredHours,
      remainingHours,
      coverageStatus,
      linkedSeriesIds: Array.from(linkedSeriesIds),
      seriesAudienceAssignments: Array.from(seriesAudienceAssignments, ([seriesId, audienceId]) => ({ seriesId, audienceId })),
      prepodId: positiveInt(prepod?.prepod_id),
      prepodName: prepod?.prepod_name == null ? null : String(prepod.prepod_name).trim() || null,
      replacementKind,
      resolutionState: resolution.state,
      resolutionReason: resolution.reason,
      specialTreatmentId: positiveInt(row.special_treatment_id),
      isSchedulable: resolution.isSchedulable,
      canCreateSeriesNow: availability.canCreateSeriesNow,
      needsAudienceSelection: availability.needsAudienceSelection,
      notSchedulableReason: availability.notSchedulableReason,
      coverageExplanation: resolution.isSchedulable ? coverageExplanation : null
    }
  })
  if (process.env.NODE_ENV === 'development') {
    console.log(`[plan-flows] load coverage: ${(performance.now() - coverageStartedAt).toFixed(1)} ms`)
  }

  const clusterStartedAt = performance.now()
  const audiencesBySeriesId = new Map<number, PlanFlowExistingSeries['audiences']>()
  for (const row of existingSeriesAudienceRows) {
    const seriesId = positiveInt(row.series_id)
    const audienceId = positiveInt(row.audience_id)
    if (!seriesId || !audienceId) continue
    const audiences = audiencesBySeriesId.get(seriesId) ?? []
    audiences.push({
      id: audienceId,
      name: String(row.audience_name ?? '').trim() || `Состав #${audienceId}`,
      memberCount: Math.max(0, Math.trunc(valueNumber(row.member_count))),
      groupCount: Math.max(0, Math.trunc(valueNumber(row.group_count))),
      groupIds: String(row.group_ids ?? '').split(',').map(Number).filter((id) => Number.isFinite(id) && id > 0)
    })
    audiencesBySeriesId.set(seriesId, audiences)
  }
  const slotSummariesBySeriesId = new Map<number, PlanFlowExistingSeries['slotSummaries']>()
  for (const row of existingSeriesSlotRows) {
    const seriesId = positiveInt(row.series_id)
    if (!seriesId) continue
    const slots = slotSummariesBySeriesId.get(seriesId) ?? []
    slots.push({
      dayOfWeek: Math.max(0, Math.trunc(valueNumber(row.day_of_week))),
      pairNumber: positiveInt(row.pair_number),
      startTime: String(row.start_time ?? '').slice(0, 5),
      endTime: String(row.end_time ?? '').slice(0, 5),
      roomName: row.room_name == null ? null : String(row.room_name).trim() || null
    })
    slotSummariesBySeriesId.set(seriesId, slots)
  }
  const existingSeriesByKey = new Map<string, PlanFlowExistingSeries[]>()
  for (const row of existingSeriesRows) {
    for (const load of loads) {
      if (
        Number(row.subject_id) !== load.subjectId
        || Number(row.class_type_id) !== load.classTypeId
        || valueNumber(row.hours_per_week) !== load.hoursPerWeek
        || Number(row.weeks_count) !== load.weeksCount
      ) continue
      const key = buildExactFlowCompatibilityKey(load)
      const items = existingSeriesByKey.get(key) ?? []
      const seriesId = Number(row.series_id)
      if (items.some((item) => item.id === seriesId)) continue
      items.push({
        id: seriesId,
        name: String(row.series_name ?? '').trim(),
        teacherName: row.prepod_name == null ? null : String(row.prepod_name).trim() || null,
        studentCount: Math.max(0, Number(row.student_count) || 0),
        audienceNames: (audiencesBySeriesId.get(seriesId) ?? []).map(
          (audience) => audience.name
        ),
        audiences: audiencesBySeriesId.get(seriesId) ?? [],
        plannedHours: Math.max(0, valueNumber(row.planned_hours)),
        lessonsCount: Math.max(0, Math.trunc(valueNumber(row.lessons_count))),
        slotSummaries: slotSummariesBySeriesId.get(seriesId) ?? []
      })
      existingSeriesByKey.set(key, items)
    }
  }
  const clusters = buildPlanFlowClusters(loads, existingSeriesByKey)
  if (process.env.NODE_ENV === 'development') {
    console.log(`[plan-flows] build clusters: ${(performance.now() - clusterStartedAt).toFixed(1)} ms`)
    console.log(`[plan-flows] total: ${(performance.now() - totalStartedAt).toFixed(1)} ms`, {
      loadCount: loads.length,
      clusterCount: clusters.length
    })
  }

  return {
    timetableId: input.timetableId,
    timetableName: input.timetableName,
    facultyId: input.facultyId,
    facultyName: input.facultyName,
    educPlanId: input.educPlanId,
    educPlanName: educPlanName ?? `План ID ${input.educPlanId}`,
    academicYearStart: input.academicYearStart,
    kurs: input.kurs,
    semestr: input.semestr,
    yearEnter,
    numTerm,
    clusters,
    loads,
    loadCount: loads.length
  }
}
