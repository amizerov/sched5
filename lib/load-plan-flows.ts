import 'server-only'

import { readFileSync } from 'fs'
import path from 'path'
import sql from 'mssql'
import { cacheLife, cacheTag } from 'next/cache'
import { getDbPool, getMsuSchedDbPool } from './db'
import { calculateStudentHourCoverage } from './loadCoverage'
import { buildExactFlowCompatibilityKey, buildPlanFlowClusters } from './plan-flows'
import { classifyPlanLoadResolution, resolutionStateToReplacementKind } from './plan-load-resolution'
import { getPlanLoadAvailability } from './plan-load-availability'
import type {
  PlanFlowExistingSeries,
  PlanFlowLoadCandidate,
  PlanFlowsPageData,
  PlanLoadKind
} from './plan-flow-types'

export type LoadPlanFlowsInput = {
  timetableId: number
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
  subPlanId: number
  subjectId: number | null
  studentIds: Set<number>
}

type NewStudPlanFlowData = {
  rawLoadRows: Record<string, unknown>[]
  listenerRows: Record<string, unknown>[]
}

const fetchLoadsSql = readFileSync(path.join(process.cwd(), 'sql', 'fetch_plan_flow_loads.sql'), 'utf8')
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

async function loadNewStudPlanFlowData(
  nfirm: number,
  educPlanId: number,
  yearEnter: number,
  numTerm: number
): Promise<NewStudPlanFlowData> {
  'use cache'

  cacheLife('max')
  cacheTag(`plan-flows-newstud:${nfirm}:${educPlanId}:${yearEnter}:${numTerm}`)

  const mainPool = await getDbPool()
  const result = await mainPool.request()
    .input('nfirm', sql.Int, nfirm)
    .input('educ_plan_id', sql.Int, educPlanId)
    .input('year_enter', sql.Int, yearEnter)
    .input('num_term', sql.Int, numTerm)
    .query(fetchLoadsSql)

  const recordsets = (result.recordsets ?? []) as Record<string, unknown>[][]
  const rawLoadRows = recordsets[0] ?? (result.recordset as Record<string, unknown>[] | undefined) ?? []
  const listenerRows = recordsets[1] ?? []

  return {
    rawLoadRows: rawLoadRows.map((row) => ({ ...row })),
    listenerRows: listenerRows.map((row) => ({ ...row }))
  }
}

export type PlanFlowCoverageSummary = {
  plannedStudentHours: number
  coveredStudentHours: number
  coveragePercent: number | null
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
  const numTerm = (input.kurs - 1) * 2 + input.semestr
  const { rawLoadRows, listenerRows } = await loadNewStudPlanFlowData(
    input.facultyId,
    input.educPlanId,
    yearEnter,
    numTerm
  )

  const targetStudentIdsBySubPlanId = new Map<number, Set<number>>()
  for (const row of listenerRows) {
    const subPlanId = positiveInt(row.sub_plan_id)
    const studentId = positiveInt(row.student_id)
    if (!subPlanId || !studentId) continue
    const studentIds = targetStudentIdsBySubPlanId.get(subPlanId) ?? new Set<number>()
    studentIds.add(studentId)
    targetStudentIdsBySubPlanId.set(subPlanId, studentIds)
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
    console.log(`[plan-flow-coverage] runtime: ${(performance.now() - runtimeStartedAt).toFixed(1)} ms`, {
      educPlanId: input.educPlanId,
      rowCount: runtime.recordset?.length ?? 0
    })
  }

  const contributionsByLoad = new Map<string, Map<number, { actualHours: number; studentIds: Set<number> }>>()
  for (const row of (runtime.recordset ?? []) as Record<string, unknown>[]) {
    const compTermId = positiveInt(row.comp_term_id)
    const classTypeId = positiveInt(row.class_type_id)
    const seriesId = positiveInt(row.series_id)
    if (!compTermId || !classTypeId || !seriesId) continue
    const loadKey = makeLoadKey(compTermId, classTypeId)
    const contributions = contributionsByLoad.get(loadKey) ?? new Map()
    const contribution = contributions.get(seriesId) ?? {
      actualHours: Math.max(0, valueNumber(row.actual_hours)),
      studentIds: new Set<number>()
    }
    const studentId = positiveInt(row.student_id)
    if (studentId) contribution.studentIds.add(studentId)
    contributions.set(seriesId, contribution)
    contributionsByLoad.set(loadKey, contributions)
  }

  let plannedStudentHours = 0
  let coveredStudentHours = 0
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
    const targetStudentIds = targetStudentIdsBySubPlanId.get(Number(row.sub_plan_id)) ?? []
    const coverage = calculateStudentHourCoverage({
      requiredHours,
      targetStudentIds,
      series: contributionsByLoad.get(makeLoadKey(compTermId, classTypeId))?.values() ?? []
    })
    plannedStudentHours += coverage.plannedStudentHours
    coveredStudentHours += coverage.coveredStudentHours
  }

  const summary = {
    plannedStudentHours,
    coveredStudentHours,
    coveragePercent: plannedStudentHours > 0
      ? Math.round((coveredStudentHours / plannedStudentHours) * 100)
      : null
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
  const numTerm = (input.kurs - 1) * 2 + input.semestr

  const loadsStartedAt = performance.now()
  const { rawLoadRows, listenerRows } = await loadNewStudPlanFlowData(
    input.facultyId,
    input.educPlanId,
    yearEnter,
    numTerm
  )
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
      subPlanId,
      subjectId,
      studentIds: new Set<number>()
    }
    const studentId = positiveInt(row.student_id)
    if (studentId) bucket.studentIds.add(studentId)
    audiencesByScope.set(scopeKey, bucket)
  }
  const audienceBuckets = Array.from(audiencesByScope.values())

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
    const seriesCoverage = new Map<number, { actualHours: number; studentIds: Set<number> }>()
    for (const link of existingLinks) {
      const seriesId = positiveInt(link.series_id)
      if (!seriesId) continue
      linkedSeriesIds.add(seriesId)
      if (!seriesAudienceAssignments.has(seriesId) || positiveInt(link.audience_id) != null) {
        seriesAudienceAssignments.set(seriesId, positiveInt(link.audience_id))
      }
      const coverage = seriesCoverage.get(seriesId) ?? {
        actualHours: Math.max(0, valueNumber(link.actual_hours)),
        studentIds: new Set<number>()
      }
      const studentId = positiveInt(link.student_id)
      if (studentId) coverage.studentIds.add(studentId)
      seriesCoverage.set(seriesId, coverage)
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
    const {
      plannedStudentHours,
      coveredStudentHours,
      coveragePercent,
      fulfilledStudentHours
    } = calculateStudentHourCoverage({
      requiredHours,
      targetStudentIds,
      series: seriesCoverage.values()
    })
    const coveredHours = targetStudentIds.length > 0
      ? coveredStudentHours / targetStudentIds.length
      : 0
    const fulfilledHours = targetStudentIds.length > 0
      ? fulfilledStudentHours / targetStudentIds.length
      : 0
    const remainingHours = Math.max(0, requiredHours - fulfilledHours)
    const coverageStatus = !resolution.isSchedulable
      ? 'not_applicable'
      : coveredStudentHours <= 0
        ? 'uncovered'
        : fulfilledStudentHours >= plannedStudentHours
          ? 'covered'
          : 'partial'
    const listenerGroups = Array.from(listenerGroupsBySubPlanId.get(subPlanId)?.values() ?? []).map((group) => ({
      groupId: group.groupId,
      groupOwner: group.groupOwner,
      groupName: group.groupName,
      studentIds: Array.from(group.studentIds),
      subPlanId
    }))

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
      plannedStudentHours: resolution.isSchedulable ? plannedStudentHours : null,
      coveredStudentHours: resolution.isSchedulable ? coveredStudentHours : null,
      coveragePercent: resolution.isSchedulable ? coveragePercent : null,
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
      notSchedulableReason: availability.notSchedulableReason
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
    educPlanName: String(rawLoadRows[0]?.educ_plan_name ?? `План ID ${input.educPlanId}`).trim(),
    academicYearStart: input.academicYearStart,
    kurs: input.kurs,
    semestr: input.semestr,
    yearEnter,
    numTerm,
    clusters,
    loadCount: loads.length
  }
}
