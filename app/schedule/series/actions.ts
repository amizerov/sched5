'use server'

import { readFileSync } from 'fs'
import path from 'path'
import { getDbPool, getMsuSchedDbPool } from '@/lib/db'
import { getGroupsBySubject } from '@/lib/groups'
import { getRoomOptions } from '@/lib/rooms'
import { getSeriesMetadataColumns } from '@/lib/seriesMetadata'
import { getSubjects, type ReplacementKind, type Subject } from '@/lib/subjects'
import { calculateStudentHourCoverage, summarizeLoadCoverage } from '@/lib/loadCoverage'
import type { PlanLoadResolutionState } from '@/lib/plan-load-resolution'
import { validatePlanLoadsForScheduling } from '@/lib/plan-load-validation'
import { syncSeriesAudiencesFromPlanLoads } from '@/lib/audiences'
import { loadPlanFlows } from '@/lib/load-plan-flows'
import sql from 'mssql'
import { authorize } from '@/lib/auth/authorization'

const MSU_SCHED = 'msu_sched.dbo'
let fetchCoverageSeriesListSql: string | null = null
let fetchPlanLoadPrepodsSql: string | null = null
let savePlanLoadPrepodSql: string | null = null
let fetchSeriesPlanLoadLinksSql: string | null = null
let fetchCompatibleSeriesCandidatesSql: string | null = null
let attachPlanLoadToSeriesSql: string | null = null
let fetchCompatibleSeriesCountsSql: string | null = null
let fetchAutoFillAudienceCandidatesSql: string | null = null

function getFetchCoverageSeriesListSql(): string {
  if (!fetchCoverageSeriesListSql) {
    fetchCoverageSeriesListSql = readFileSync(
      path.join(process.cwd(), 'sql', 'fetch_coverage_series_list.sql'),
      'utf8'
    )
  }
  return fetchCoverageSeriesListSql
}

function getFetchPlanLoadPrepodsSql(): string {
  if (!fetchPlanLoadPrepodsSql) {
    fetchPlanLoadPrepodsSql = readFileSync(
      path.join(process.cwd(), 'sql', 'fetch_plan_load_prepods.sql'),
      'utf8'
    )
  }
  return fetchPlanLoadPrepodsSql
}

function getSavePlanLoadPrepodSql(): string {
  if (!savePlanLoadPrepodSql) {
    savePlanLoadPrepodSql = readFileSync(
      path.join(process.cwd(), 'sql', 'save_plan_load_prepod.sql'),
      'utf8'
    )
  }
  return savePlanLoadPrepodSql
}

function getSeriesPlanLoadSql(fileName: string): string {
  const fullPath = path.join(process.cwd(), 'sql', fileName)
  if (fileName === 'fetch_series_plan_load_links.sql') {
    return fetchSeriesPlanLoadLinksSql ??= readFileSync(fullPath, 'utf8')
  }
  if (fileName === 'fetch_compatible_series_candidates.sql') {
    return fetchCompatibleSeriesCandidatesSql ??= readFileSync(fullPath, 'utf8')
  }
  if (fileName === 'fetch_compatible_series_counts.sql') {
    return fetchCompatibleSeriesCountsSql ??= readFileSync(fullPath, 'utf8')
  }
  return attachPlanLoadToSeriesSql ??= readFileSync(fullPath, 'utf8')
}

function getFetchAutoFillAudienceCandidatesSql(): string {
  if (!fetchAutoFillAudienceCandidatesSql) {
    fetchAutoFillAudienceCandidatesSql = readFileSync(
      path.join(process.cwd(), 'sql', 'fetch_autofill_audience_candidates.sql'),
      'utf8'
    )
  }
  return fetchAutoFillAudienceCandidatesSql
}

function bindSeriesIds(request: sql.Request, seriesIds: number[], prefix: string): string {
  return seriesIds
    .map((seriesId, index) => {
      const parameterName = `${prefix}_${index}`
      request.input(parameterName, sql.Int, seriesId)
      return `@${parameterName}`
    })
    .join(', ')
}

function logDevTiming(action: string, stage: string, startedAt: number): void {
  if (process.env.NODE_ENV === 'development') {
    console.log(`[${action}] ${stage}: ${(performance.now() - startedAt).toFixed(1)} ms`)
  }
}

export interface TimetableListItem {
  id: number
  name: string
  facultetId: number
  educPlanId: number | null
  educPlanName: string | null
  academicYear: string
  periodType: string
  periodName: string
  status: string
  startDate: string | null
  endDate: string | null
}

export interface SeriesListItem {
  id: string
  name: string
  teacherName: string | null
  subPlanId: number | null
  subjectId: number | null
  classTypeId: number | null
  hoursLoad: number | null
  actualPlannedHours: number | null
  studentCount: number | null
  createdAt: string | null
  lessonsCount: number
  courseNumber: number | null
  typeBusinessId: number | null
  academicYearStart: number | null
  slotSummaries: Array<{
    dayOfWeek: number
    pairNumber: number | null
    startTime: string
    endTime: string
    roomName: string | null
  }>
  audienceNames: string[]

  timetableId: number | null
  facultetId: number | null
  academicYear: string | null
  periodName: string | null
}

export interface EducPlanSummary {
  id: number
  name: string
}

export interface SelectedSubPlanSummary {
  studentCount: number | null
  isZeroSubPlan: boolean
  subPlanNumber: string | null
}

export interface EducStageOption {
  id: number
  name: string
}

export interface PlanLoadItem {
  compTermId: number | null
  subjectId: number
  subjectName: string
  classTypeId: number
  classTypeName: string
  hours: number
  weeksCount: number | null
  totalHours: number | null
  substitute: number | null
  subjectOrderSubst: number | null
  specialTreatmentId: number | null
  supProperty: number | null
  requiresClarification: boolean
  isVariableDiscipline: boolean
  replacementKind: ReplacementKind
  resolutionState: PlanLoadResolutionState
  resolutionReason: string | null
  isSchedulable: boolean
}

export interface PlannedLoadWithSeriesItem extends PlanLoadItem {
  coverageStatus: 'uncovered' | 'partial' | 'covered' | 'not_applicable'
  defaultPrepodId: number | null
  defaultPrepodName: string | null
  studentCount: number | null
  seriesCount: number
  coveredStudentsCount: number | null
  plannedStudentHours: number | null
  coveredStudentHours: number | null
  coveragePercent: number | null
  compatibleSeriesCount: number
  sharedSeriesId: string | null
  seriesIds: string[]
  series: Array<{
    id: string
    name: string
    teacherName: string | null
    studentCount: number | null
    lessonsCount: number
    plannedHours: number | null
    createdAt: string | null
    slotSummaries: SeriesListItem['slotSummaries']
    audienceNames: string[]
  }>
}

interface SeriesStudentCoverage {
  studentsBySeriesId: Map<number, Set<number>>
  audienceLinkedSeriesIds: Set<number>
  studentsBySeriesLoadKey: Map<string, Set<number>>
  seriesIdsByLoadKey: Map<string, Set<number>>
}

type TargetStudentsBySubPlan = Map<number, Set<number>>

export interface LoadSeriesPageDataParams {
  scheduleId: number
  facultyId: number
  educPlanId: number
  subPlanId?: number | null
  academicYearStart: number
  kurs: number
  semestr: number
  formEducId?: number | null
  typeBusinessId?: number | null
  includeSeriesDisplayDetails?: boolean
}

export interface SeriesPageData {
  series: SeriesListItem[]
  planLoads: PlanLoadItem[]
  plannedLoads: PlannedLoadWithSeriesItem[]
  subPlanSummary: SelectedSubPlanSummary | null
  autoFillAudienceId: number | null
}

export interface SubplanLoadCoverage {
  subPlanId: number
  plannedStudentHours: number
  coveredStudentHours: number
  coveragePercent: number | null
}

export interface LoadSubplanCoveragesParams extends Omit<LoadSubplanCoverageParams, 'subPlanId'> {
  subPlanIds: number[]
}

export interface CompatibleSeriesCandidate {
  seriesId: number
  seriesName: string
  subPlanId: number | null
  subPlanName: string | null
  prepodId: number | null
  prepodName: string | null
  hoursPerWeek: number
  weeksCount: number
  currentStudentCount: number
  targetStudentCount: number
  studentCountAfterAttach: number
  alreadyIncludedCount: number
  conflictStudentCount: number
  scheduleText: string | null
  roomNames: string | null
  roomCapacity: number | null
  compatibility: 'full' | 'check'
  warning: string | null
  canAttach: boolean
}

export interface CompatibleSeriesInput {
  timetableId: number
  facultyId: number
  educPlanId: number
  subPlanId: number
  subPlanNumber?: number | null
  compTermId: number
  subjectId: number
  classTypeId: number
  hoursPerWeek: number
  weeksCount: number
  academicYearStart: number
  kurs: number
  semestr: number
  formEducId?: number | null
  typeBusinessId?: number | null
  preferredPrepodId?: number | null
}

export interface SavePlanLoadPrepodInput {
  facultyId: number
  timetableId: number
  educPlanId: number
  subPlanId?: number | null
  compTermId: number
  subjectId: number
  classTypeId: number
  prepodId?: number | null
  prepodName: string
}

interface PlanLoadPrepodSelection {
  compTermId: number
  classTypeId: number
  prepodId: number | null
  prepodName: string
}

interface SeriesPlanLoadLink {
  seriesId: number
  seriesSubPlanId: number | null
  subPlanId: number
  compTermId: number
  classTypeId: number
  audienceId: number | null
  linkedSubPlanCount: number
}

function makeCompatibleSeriesKey(subjectId: number, classTypeId: number, hours: number, weeks: number): string {
  return `${subjectId}|${classTypeId}|${hours}|${weeks}`
}

async function getCompatibleSeriesCounts(params: {
  timetableId: number
  facultyId: number
  educPlanId: number
  subPlanId: number
  academicYearStart: number
  kurs: number
  typeBusinessId?: number | null
}): Promise<Map<string, number>> {
  const startedAt = performance.now()
  try {
    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('timetable_id', sql.Int, params.timetableId)
      .input('nfirm', sql.Int, params.facultyId)
      .input('educ_plan_id', sql.Int, params.educPlanId)
      .input('sub_plan_id', sql.Int, params.subPlanId)
      .input('academic_year_start', sql.Int, params.academicYearStart)
      .input('kurs', sql.Int, params.kurs)
      .input('type_business_id', sql.Int, params.typeBusinessId ?? null)
      .query(getSeriesPlanLoadSql('fetch_compatible_series_counts.sql'))
    const counts = new Map((result.recordset ?? []).map((row: any) => [
      makeCompatibleSeriesKey(Number(row.subject_id), Number(row.class_type_id), Number(row.hours_per_week), Number(row.weeks_count)),
      Number(row.compatible_count) || 0
    ]))
    logDevTiming('getCompatibleSeriesCounts', `batch (${counts.size} load keys)`, startedAt)
    return counts
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('x_Series_PlanLoad')) return new Map()
    throw error
  }
}

export interface AttachPlanLoadResult {
  success: boolean
  message: string
  seriesId?: number
  attachedStudentCount?: number
  coveragePercent?: number | null
}

export interface LoadSubplanCoverageParams extends Omit<LoadSeriesPageDataParams, 'subPlanId' | 'includeSeriesDisplayDetails'> {
  subPlanId: number
}

export interface ExistingSeriesLookupParams {
  timetableId?: number | null
  educPlanId?: number | null
  subPlanId?: number | null
  subjectId?: number | null
  subjectName?: string | null
  classTypeId?: number | null
  kurs?: number | null
  typeBusinessId?: number | null
  formEducId?: number | null
  academicYearStart?: number | null
  excludeSeriesId?: number | string | null
}

export interface ExistingSeriesLookupResult {
  found: boolean
  seriesId: number | null
}

export async function getEducStageOptions(): Promise<EducStageOption[]> {
  const startedAt = performance.now()
  try {
    const pool = await getDbPool()
    const result = await pool.request().query(`
      SELECT TOP (3)
        id = PrK_Educ_Stage,
        name = Educ_Stage_Name
      FROM dbo.Educ_Stage
      ORDER BY PrK_Educ_Stage
    `)

    return (result.recordset || [])
      .map((row: any) => ({
        id: Number(row.id),
        name: String(row.name ?? '').trim()
      }))
      .filter((row) => Number.isFinite(row.id) && row.id > 0 && row.name)
  } catch (error) {
    console.error('getEducStageOptions error', error)
    return [
      { id: 1, name: 'теоретическое обучение' },
      { id: 2, name: 'экзаменационная сессия' },
      { id: 3, name: 'каникулы' }
    ]
  } finally {
    logDevTiming('getEducStageOptions', 'total', startedAt)
  }
}

function toIsoDateTime(value: any): string | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

function toIsoDate(value: any): string | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString().slice(0, 10)
}

function computeNumTerm(kurs: number, semestr: number): number | null {
  const normalizedKurs = Number(kurs)
  const normalizedSemestr = Number(semestr)

  if (!Number.isFinite(normalizedKurs) || normalizedKurs < 1) return null
  if (!Number.isFinite(normalizedSemestr) || (normalizedSemestr !== 1 && normalizedSemestr !== 2)) return null

  return (normalizedKurs - 1) * 2 + normalizedSemestr
}

function classTypeName(classTypeId: number): string {
  switch (classTypeId) {
    case 1:
      return 'Лекция'
    case 2:
      return 'Семинар'
    case 3:
      return 'Лабораторная работа'
    case 4:
      return 'Практикум'
    default:
      return `Тип ${classTypeId}`
  }
}

function normalizeSeriesSubjectName(value: unknown, classTypeId?: number | null): string {
  const raw = String(value ?? '').trim()
  if (!raw) return ''

  const suffix = ` - ${classTypeName(Number(classTypeId))}`
  return raw.endsWith(suffix) ? raw.slice(0, -suffix.length).trim() : raw
}

function normalizeSubjectKey(value: unknown): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

function normalizeGroupKey(value: unknown): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

function inferSemesterFromPeriodName(value: unknown): number | null {
  const normalized = String(value ?? '').trim().toLowerCase()
  if (!normalized) return null
  if (normalized.includes('вес') || normalized.includes('spring')) return 2
  if (normalized.includes('осен') || normalized.includes('autumn') || normalized.includes('fall')) return 1
  return null
}

function makePlanLoadKey(subjectId: number | null | undefined, subjectName: string, classTypeId: number | null | undefined): string {
  const typeKey = Number.isFinite(Number(classTypeId)) && Number(classTypeId) > 0 ? Number(classTypeId) : 0
  const subjectKey = Number.isFinite(Number(subjectId)) && Number(subjectId) > 0
    ? `id:${Number(subjectId)}`
    : `name:${normalizeSubjectKey(subjectName)}`

  return `${subjectKey}|type:${typeKey}`
}

function buildPlanLoadItemsFromSubjects(subjects: Subject[]): PlanLoadItem[] {
  type LoadValue = {
    hours: number
    weeksCount: number | null
    totalHours: number | null
  }

  const emptyLoad = (): LoadValue => ({ hours: 0, weeksCount: null, totalHours: null })
  const mergeLoad = (current: LoadValue, hours: number, weeksCount: number | null, totalHours: number | null): LoadValue => {
    if (!Number.isFinite(hours) || hours <= 0) return current
    const normalizedTotal = Number.isFinite(Number(totalHours)) && Number(totalHours) > 0
      ? Number(totalHours)
      : (Number.isFinite(Number(weeksCount)) && Number(weeksCount) > 0 ? hours * Number(weeksCount) : null)

    if (current.totalHours != null && normalizedTotal != null) {
      return normalizedTotal > current.totalHours ? { hours, weeksCount, totalHours: normalizedTotal } : current
    }

    if (current.totalHours == null && normalizedTotal != null) {
      return { hours, weeksCount, totalHours: normalizedTotal }
    }

    return hours > current.hours ? { hours, weeksCount, totalHours: normalizedTotal } : current
  }

  const subjectsById = new Map<number, {
    subjectId: number
    subjectName: string
    lect: LoadValue
    sem: LoadValue
    lab: LoadValue
    pract: LoadValue
    substitute: number | null
    subjectOrderSubst: number | null
    specialTreatmentId: number | null
    supProperty: number | null
    requiresClarification: boolean
    isVariableDiscipline: boolean
    replacementKind: ReplacementKind
    resolutionState: PlanLoadResolutionState
    resolutionReason: string | null
    isSchedulable: boolean
  }>()

  for (const subject of subjects) {
    const subjectId = Number(subject.Subject_ID)
    const subjectName = String(subject.Subject_Name ?? '').trim()
    if (!Number.isFinite(subjectId) || subjectId <= 0 || !subjectName) continue

    const current = subjectsById.get(subjectId) ?? {
      subjectId,
      subjectName,
      lect: emptyLoad(),
      sem: emptyLoad(),
      lab: emptyLoad(),
      pract: emptyLoad(),
      substitute: subject.substitute,
      subjectOrderSubst: subject.subjectOrderSubst,
      specialTreatmentId: subject.specialTreatmentId,
      supProperty: subject.supProperty,
      requiresClarification: subject.requiresClarification,
      isVariableDiscipline: subject.isVariableDiscipline,
      replacementKind: subject.replacementKind,
      resolutionState: subject.resolutionState,
      resolutionReason: subject.resolutionReason,
      isSchedulable: subject.isSchedulable
    }

    const weeksCount = subject.Weeks_Count == null && subject.weeksCount == null ? null : Number(subject.Weeks_Count ?? subject.weeksCount)
    const totalHours = subject.Total_Hours == null && subject.totalHours == null ? null : Number(subject.Total_Hours ?? subject.totalHours)

    current.lect = mergeLoad(current.lect, Number(subject.Lect_Hours) || 0, weeksCount, totalHours)
    current.sem = mergeLoad(current.sem, Number(subject.Sem_Hours) || 0, weeksCount, totalHours)
    current.lab = mergeLoad(current.lab, Number(subject.Lab_Hours) || 0, weeksCount, totalHours)
    current.pract = mergeLoad(current.pract, Number(subject.Pract_Hours) || 0, weeksCount, totalHours)
    subjectsById.set(subjectId, current)
  }

  const items: PlanLoadItem[] = []
  for (const subject of subjectsById.values()) {
    const loads = [
      { classTypeId: 1, load: subject.lect },
      { classTypeId: 2, load: subject.sem },
      { classTypeId: 3, load: subject.lab },
      { classTypeId: 4, load: subject.pract }
    ]

    for (const { classTypeId, load } of loads) {
      if (!Number.isFinite(load.hours) || load.hours <= 0) continue
      items.push({
        compTermId: null,
        subjectId: subject.subjectId,
        subjectName: subject.subjectName,
        classTypeId,
        classTypeName: classTypeName(classTypeId),
        hours: load.hours,
        weeksCount: load.weeksCount,
        totalHours: load.totalHours,
        substitute: subject.substitute,
        subjectOrderSubst: subject.subjectOrderSubst,
        specialTreatmentId: subject.specialTreatmentId,
        supProperty: subject.supProperty,
        requiresClarification: subject.requiresClarification,
        isVariableDiscipline: subject.isVariableDiscipline,
        replacementKind: subject.replacementKind,
        resolutionState: subject.resolutionState,
        resolutionReason: subject.resolutionReason,
        isSchedulable: subject.isSchedulable
      })
    }
  }

  return items.sort((a, b) => {
    const byName = a.subjectName.localeCompare(b.subjectName, 'ru')
    return byName || a.classTypeId - b.classTypeId
  })
}

function buildPlannedLoadsWithSeries(
  subjects: Subject[],
  seriesItems: SeriesListItem[],
  seriesStudentCoverage?: SeriesStudentCoverage,
  targetStudentsBySubPlan: TargetStudentsBySubPlan = new Map()
): PlannedLoadWithSeriesItem[] {
  const seriesByLoadKey = seriesItems.reduce((map, item) => {
    const key = makePlanLoadKey(item.subjectId, normalizeSeriesSubjectName(item.name, item.classTypeId), item.classTypeId)
    const list = map.get(key) ?? []
    list.push(item)
    map.set(key, list)
    return map
  }, new Map<string, SeriesListItem[]>())

  return subjects
    .map((subject): PlannedLoadWithSeriesItem | null => {
      const subjectId = Number(subject.Subject_ID)
      const subjectName = String(subject.Subject_Name ?? '').trim()
      if (!Number.isFinite(subjectId) || subjectId <= 0 || !subjectName) return null

      const classLoads = [
        { classTypeId: 1, hours: Number(subject.Lect_Hours) || 0 },
        { classTypeId: 2, hours: Number(subject.Sem_Hours) || 0 },
        { classTypeId: 3, hours: Number(subject.Lab_Hours) || 0 },
        { classTypeId: 4, hours: Number(subject.Pract_Hours) || 0 }
      ]
      const load = classLoads.find((item) => Number.isFinite(item.hours) && item.hours > 0)
      if (!load) return null

      const weeksCount = subject.Weeks_Count == null && subject.weeksCount == null ? null : Number(subject.Weeks_Count ?? subject.weeksCount)
      const totalHours = subject.Total_Hours == null && subject.totalHours == null
        ? (weeksCount != null && Number.isFinite(weeksCount) ? load.hours * weeksCount : null)
        : Number(subject.Total_Hours ?? subject.totalHours)
      const key = makePlanLoadKey(subjectId, subjectName, load.classTypeId)
      const componentId = Number(subject.Component_ID)
      const strictLoadKey = Number.isFinite(componentId) && componentId > 0
        ? makePlanLoadPrepodKey(componentId, load.classTypeId)
        : null
      const linkedSeriesIds = strictLoadKey
        ? seriesStudentCoverage?.seriesIdsByLoadKey.get(strictLoadKey) ?? new Set<number>()
        : new Set<number>()
      const matchingSeries = (seriesByLoadKey.get(key) ?? []).filter((seriesItem) => (
        linkedSeriesIds.has(Number(seriesItem.id))
      ))
      const subPlanId = Number(subject.Sub_Plan_ID)
      const targetStudentIds = Number.isFinite(subPlanId) && subPlanId > 0
        ? targetStudentsBySubPlan.get(subPlanId) ?? new Set<number>()
        : new Set<number>()
      const coveredTargetStudentIds = new Set<number>()
      const normalizedPlanHours = totalHours == null || !Number.isFinite(totalHours) ? null : Math.max(0, totalHours)
      const contributions = matchingSeries.map((seriesItem) => {
        const seriesId = Number(seriesItem.id)
        const actualHoursValue = Number(seriesItem.actualPlannedHours)
        const actualHours = Number.isFinite(actualHoursValue) ? actualHoursValue : 0
        const studentIds = strictLoadKey
          ? seriesStudentCoverage?.studentsBySeriesLoadKey.get(`${seriesId}|${strictLoadKey}`) ?? new Set<number>()
          : new Set<number>()
        if (actualHours > 0) {
          for (const studentId of studentIds) {
            if (targetStudentIds.has(studentId)) coveredTargetStudentIds.add(studentId)
          }
        }
        return { actualHours, studentIds }
      })
      const calculatedCoverage = calculateStudentHourCoverage({
        requiredHours: normalizedPlanHours ?? 0,
        targetStudentIds,
        series: contributions
      })
      const plannedStudentHours = calculatedCoverage.plannedStudentHours
      const coveredStudentHours = calculatedCoverage.coveredStudentHours
      const coveragePercent = calculatedCoverage.coveragePercent
      const fulfilledStudentHours = calculatedCoverage.fulfilledStudentHours

      return {
        compTermId: subject.Component_ID ?? null,
        subjectId,
        subjectName,
        classTypeId: load.classTypeId,
        classTypeName: classTypeName(load.classTypeId),
        hours: load.hours,
        weeksCount: weeksCount == null || !Number.isFinite(weeksCount) ? null : weeksCount,
        totalHours: totalHours == null || !Number.isFinite(totalHours) ? null : totalHours,
        substitute: subject.substitute,
        subjectOrderSubst: subject.subjectOrderSubst,
        specialTreatmentId: subject.specialTreatmentId,
        supProperty: subject.supProperty,
        requiresClarification: subject.requiresClarification,
        isVariableDiscipline: subject.isVariableDiscipline,
        replacementKind: subject.replacementKind,
        resolutionState: subject.resolutionState,
        resolutionReason: subject.resolutionReason,
        isSchedulable: subject.isSchedulable,
        coverageStatus: subject.isSchedulable
          ? (fulfilledStudentHours >= plannedStudentHours ? 'covered' : coveredStudentHours > 0 ? 'partial' : 'uncovered')
          : 'not_applicable',
        defaultPrepodId: null,
        defaultPrepodName: null,
        studentCount: targetStudentIds.size,
        seriesCount: matchingSeries.length,
        coveredStudentsCount: coveredTargetStudentIds.size,
        plannedStudentHours: subject.isSchedulable ? plannedStudentHours : null,
        coveredStudentHours: subject.isSchedulable ? coveredStudentHours : null,
        coveragePercent: subject.isSchedulable ? coveragePercent : null,
        compatibleSeriesCount: 0,
        sharedSeriesId: null,
        seriesIds: matchingSeries.map((item) => item.id),
        series: matchingSeries.map((item) => ({
          id: item.id,
          name: normalizeSeriesSubjectName(item.name, item.classTypeId) || item.name,
          teacherName: item.teacherName,
          studentCount: item.studentCount,
          lessonsCount: item.lessonsCount,
          plannedHours: item.actualPlannedHours,
          createdAt: item.createdAt,
          slotSummaries: item.slotSummaries,
          audienceNames: item.audienceNames
        }))
      }
    })
    .filter((item): item is PlannedLoadWithSeriesItem => item != null)
}

function makePlanLoadPrepodKey(compTermId: number, classTypeId: number): string {
  return `${compTermId}|${classTypeId}`
}

async function getPlanLoadPrepodSelections(params: {
  timetableId: number
  educPlanId: number
  subPlanId?: number | null
}): Promise<PlanLoadPrepodSelection[]> {
  const timetableId = Number(params.timetableId)
  const educPlanId = Number(params.educPlanId)
  const subPlanId = Number(params.subPlanId)
  if (!Number.isFinite(timetableId) || timetableId <= 0 || !Number.isFinite(educPlanId) || educPlanId <= 0) {
    return []
  }

  const pool = await getMsuSchedDbPool()
  const result = await pool
    .request()
    .input('timetable_id', sql.Int, timetableId)
    .input('educ_plan_id', sql.Int, educPlanId)
    .input('sub_plan_id', sql.Int, Number.isFinite(subPlanId) && subPlanId > 0 ? subPlanId : 0)
    .query(getFetchPlanLoadPrepodsSql())

  return (result.recordset ?? [])
    .map((row: any) => ({
      compTermId: Number(row.comp_term_id),
      classTypeId: Number(row.class_type_id),
      prepodId: row.prepod_id == null ? null : Number(row.prepod_id),
      prepodName: String(row.prepod_name ?? '').trim()
    }))
    .filter((item) => (
      Number.isFinite(item.compTermId)
      && item.compTermId > 0
      && Number.isFinite(item.classTypeId)
      && item.classTypeId > 0
      && (item.prepodId == null || (Number.isFinite(item.prepodId) && item.prepodId > 0))
      && Boolean(item.prepodName)
    ))
}

export async function savePlanLoadPrepod(input: SavePlanLoadPrepodInput): Promise<{ success: boolean; message?: string }> {
  try {
    const facultyId = Number(input.facultyId)
    const timetableId = Number(input.timetableId)
    const educPlanId = Number(input.educPlanId)
    const subPlanId = Number(input.subPlanId)
    const compTermId = Number(input.compTermId)
    const subjectId = Number(input.subjectId)
    const classTypeId = Number(input.classTypeId)
    const rawPrepodId = Number(input.prepodId)
    const prepodId = Number.isFinite(rawPrepodId) && rawPrepodId > 0 ? rawPrepodId : null
    const prepodName = String(input.prepodName ?? '').trim()

    if (
      !Number.isFinite(facultyId) || facultyId <= 0
      || !Number.isFinite(timetableId) || timetableId <= 0
      || !Number.isFinite(educPlanId) || educPlanId <= 0
      || !Number.isFinite(compTermId) || compTermId <= 0
      || !Number.isFinite(subjectId) || subjectId <= 0
      || !Number.isFinite(classTypeId) || classTypeId <= 0
      || !prepodName
    ) {
      return { success: false, message: 'Некорректные параметры назначения преподавателя' }
    }

    await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: timetableId }
    })

    const pool = await getMsuSchedDbPool()
    await pool
      .request()
      .input('faculty_id', sql.Int, facultyId)
      .input('timetable_id', sql.Int, timetableId)
      .input('educ_plan_id', sql.Int, educPlanId)
      .input('sub_plan_id', sql.Int, Number.isFinite(subPlanId) && subPlanId > 0 ? subPlanId : 0)
      .input('comp_term_id', sql.Int, compTermId)
      .input('subject_id', sql.Int, subjectId)
      .input('class_type_id', sql.Int, classTypeId)
      .input('prepod_id', sql.Int, prepodId)
      .input('prepod_name', sql.NVarChar(255), prepodName)
      .query(getSavePlanLoadPrepodSql())

    return { success: true }
  } catch (error) {
    console.error('[savePlanLoadPrepod] error', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось сохранить преподавателя нагрузки'
    }
  }
}

async function getSeriesPlanLoadLinks(params: {
  timetableId: number
  educPlanId: number
  subPlanId: number
}): Promise<SeriesPlanLoadLink[]> {
  try {
    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('timetable_id', sql.Int, params.timetableId)
      .input('educ_plan_id', sql.Int, params.educPlanId)
      .input('sub_plan_id', sql.Int, params.subPlanId)
      .query(getSeriesPlanLoadSql('fetch_series_plan_load_links.sql'))

    return (result.recordset ?? []).map((row: any) => ({
      seriesId: Number(row.series_id),
      seriesSubPlanId: row.series_sub_plan_id == null ? null : Number(row.series_sub_plan_id),
      subPlanId: Number(row.sub_plan_id),
      compTermId: Number(row.comp_term_id),
      classTypeId: Number(row.class_type_id),
      audienceId: row.audience_id == null ? null : Number(row.audience_id),
      linkedSubPlanCount: Math.max(0, Number(row.linked_sub_plan_count) || 0)
    })).filter((row) => (
      Number.isFinite(row.seriesId) && row.seriesId > 0
      && Number.isFinite(row.compTermId) && row.compTermId > 0
      && Number.isFinite(row.classTypeId) && row.classTypeId > 0
    ))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('x_Series_PlanLoad')) return []
    throw error
  }
}

async function getAutoFillAudienceId(params: {
  facultyId: number
  timetableId: number
  educPlanId: number
  subPlanId: number
  yearEnter: number
  numTerm: number
}): Promise<number | null> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('faculty_id', sql.Int, params.facultyId)
    .input('timetable_id', sql.Int, params.timetableId)
    .input('educ_plan_id', sql.Int, params.educPlanId)
    .input('sub_plan_id', sql.Int, params.subPlanId)
    .input('year_enter', sql.Int, params.yearEnter)
    .input('num_term', sql.Int, params.numTerm)
    .query(getFetchAutoFillAudienceCandidatesSql())

  const rows = result.recordset ?? []
  if (rows.length === 0) return null

  const topScore = Number(rows[0]?.match_score)
  const topRows = rows.filter((row: any) => Number(row.match_score) === topScore)
  if (topRows.length !== 1) return null

  const audienceId = Number(topRows[0]?.id)
  return Number.isFinite(audienceId) && audienceId > 0 ? audienceId : null
}

function validateCompatibleSeriesInput(input: CompatibleSeriesInput): CompatibleSeriesInput {
  const normalized: CompatibleSeriesInput = {
    ...input,
    timetableId: Number(input.timetableId),
    facultyId: Number(input.facultyId),
    educPlanId: Number(input.educPlanId),
    subPlanId: Number(input.subPlanId),
    subPlanNumber: Number(input.subPlanNumber) || 0,
    compTermId: Number(input.compTermId),
    subjectId: Number(input.subjectId),
    classTypeId: Number(input.classTypeId),
    hoursPerWeek: Number(input.hoursPerWeek),
    weeksCount: Number(input.weeksCount),
    academicYearStart: Number(input.academicYearStart),
    kurs: Number(input.kurs),
    semestr: Number(input.semestr),
    formEducId: Number(input.formEducId) || null,
    typeBusinessId: Number(input.typeBusinessId) || null,
    preferredPrepodId: Number(input.preferredPrepodId) || null
  }
  const required = [
    normalized.timetableId, normalized.facultyId, normalized.educPlanId,
    normalized.subPlanId, normalized.compTermId, normalized.subjectId,
    normalized.classTypeId, normalized.hoursPerWeek, normalized.weeksCount,
    normalized.academicYearStart, normalized.kurs, normalized.semestr
  ]
  if (required.some((value) => !Number.isFinite(Number(value)) || Number(value) <= 0)) {
    throw new Error('Некорректный контекст плановой нагрузки')
  }
  return normalized
}

export async function listCompatibleSeriesForPlanLoad(
  rawInput: CompatibleSeriesInput
): Promise<CompatibleSeriesCandidate[]> {
  const startedAt = performance.now()
  const input = validateCompatibleSeriesInput(rawInput)
  const yearEnter = input.academicYearStart - input.kurs + 1
  const numTerm = computeNumTerm(input.kurs, input.semestr)
  if (!numTerm) throw new Error('Некорректный семестр')

  const pool = await getDbPool()
  const result = await pool.request()
    .input('nfirm', sql.Int, input.facultyId)
    .input('timetable_id', sql.Int, input.timetableId)
    .input('educ_plan_id', sql.Int, input.educPlanId)
    .input('sub_plan_id', sql.Int, input.subPlanId)
    .input('sub_plan_num', sql.Int, input.subPlanNumber ?? 0)
    .input('comp_term_id', sql.Int, input.compTermId)
    .input('subject_id', sql.Int, input.subjectId)
    .input('class_type_id', sql.Int, input.classTypeId)
    .input('hours_per_week', sql.Decimal(10, 2), input.hoursPerWeek)
    .input('weeks_count', sql.Int, input.weeksCount)
    .input('year_enter', sql.Int, yearEnter)
    .input('academic_year_start', sql.Int, input.academicYearStart)
    .input('kurs', sql.Int, input.kurs)
    .input('type_business_id', sql.Int, input.typeBusinessId ?? null)
    .input('preferred_prepod_id', sql.Int, input.preferredPrepodId ?? null)
    .query(getSeriesPlanLoadSql('fetch_compatible_series_candidates.sql'))

  let roomCapacityById = new Map<number, number>()
  try {
    const rooms = await getRoomOptions(input.facultyId)
    roomCapacityById = new Map(rooms
      .filter((room) => Number.isFinite(Number(room.capacity)) && Number(room.capacity) > 0)
      .map((room) => [Number(room.id), Number(room.capacity)]))
  } catch (error) {
    console.warn('[listCompatibleSeriesForPlanLoad] room catalog unavailable', error)
  }

  const candidates = (result.recordset ?? []).map((row: any): CompatibleSeriesCandidate => {
    const currentStudentCount = Math.max(0, Number(row.current_student_count) || 0)
    const targetStudentCount = Math.max(0, Number(row.target_student_count) || 0)
    const alreadyIncludedCount = Math.max(0, Number(row.already_included_count) || 0)
    const conflictStudentCount = Math.max(0, Number(row.conflict_student_count) || 0)
    const roomIds = String(row.room_ids ?? '').split(',').map(Number).filter((id) => Number.isFinite(id) && id > 0)
    const knownCapacities = roomIds.map((id) => roomCapacityById.get(id)).filter((value): value is number => value != null)
    const roomCapacity = knownCapacities.length === roomIds.length && knownCapacities.length
      ? Math.min(...knownCapacities)
      : null
    const studentCountAfterAttach = currentStudentCount + Math.max(0, targetStudentCount - alreadyIncludedCount)
    let warning: string | null = null
    if (conflictStudentCount > 0) warning = `Конфликт расписания у ${conflictStudentCount} слушателей`
    else if (roomIds.length > 0 && roomCapacity == null) warning = 'Вместимость одной из аудиторий не определена'
    else if (roomCapacity != null && studentCountAfterAttach > roomCapacity) warning = `В аудитории ${roomCapacity} мест, после присоединения будет ${studentCountAfterAttach}`

    return {
      seriesId: Number(row.series_id),
      seriesName: String(row.series_name ?? ''),
      subPlanId: row.subplan_id == null ? null : Number(row.subplan_id),
      subPlanName: row.subplan_name == null ? null : String(row.subplan_name),
      prepodId: row.prepod_id == null ? null : Number(row.prepod_id),
      prepodName: row.prepod_name == null ? null : String(row.prepod_name),
      hoursPerWeek: Number(row.hours_per_week),
      weeksCount: Number(row.weeks_count),
      currentStudentCount,
      targetStudentCount,
      studentCountAfterAttach,
      alreadyIncludedCount,
      conflictStudentCount,
      scheduleText: row.slot_text == null ? null : String(row.slot_text),
      roomNames: row.room_names == null ? null : String(row.room_names),
      roomCapacity,
      compatibility: warning ? 'check' : 'full',
      warning,
      canAttach: warning == null
    }
  })
  logDevTiming('listCompatibleSeriesForPlanLoad', `total (${candidates.length} candidates)`, startedAt)
  return candidates
}

export async function attachPlanLoadToExistingSeries(
  rawInput: CompatibleSeriesInput & { seriesId: number; subjectName: string }
): Promise<AttachPlanLoadResult> {
  const startedAt = performance.now()
  const input = validateCompatibleSeriesInput(rawInput)
  const seriesId = Number(rawInput.seriesId)
  if (!Number.isFinite(seriesId) || seriesId <= 0) return { success: false, message: 'Серия не выбрана' }

  try {
    await authorize({
      permission: 'schedule.edit',
      resource: { type: 'series', id: seriesId }
    })

    const existingLinks = await getSeriesPlanLoadLinks({
      timetableId: input.timetableId,
      educPlanId: input.educPlanId,
      subPlanId: input.subPlanId
    })
    if (existingLinks.some((link) => (
      link.seriesId === seriesId
      && link.compTermId === input.compTermId
      && link.classTypeId === input.classTypeId
      && link.audienceId != null
    ))) {
      const refreshed = await loadPlanFlows({
        timetableId: input.timetableId,
        timetableName: '',
        facultyId: input.facultyId,
        facultyName: null,
        educPlanId: input.educPlanId,
        academicYearStart: input.academicYearStart,
        kurs: input.kurs,
        semestr: input.semestr
      })
      const load = refreshed.clusters.flatMap((cluster) => cluster.loads).find((item) => (
        item.compTermId === input.compTermId && item.classTypeId === input.classTypeId
      ))
      return {
        success: true,
        message: 'Нагрузка уже присоединена к этой серии',
        seriesId,
        coveragePercent: load?.coveragePercent ?? null
      }
    }

    const candidates = await listCompatibleSeriesForPlanLoad(input)
    const candidate = candidates.find((item) => item.seriesId === seriesId)
    if (!candidate?.canAttach) {
      return { success: false, message: candidate?.warning || 'Серия больше не совместима с выбранной нагрузкой' }
    }

    const yearEnter = input.academicYearStart - input.kurs + 1
    const numTerm = computeNumTerm(input.kurs, input.semestr)!
    const pool = await getDbPool()
    const transaction = new sql.Transaction(pool)
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
    let transactionCommitted = false
    try {
      const planLoadsValidationError = await validatePlanLoadsForScheduling(transaction, {
        educPlanId: input.educPlanId,
        planLoads: [{
          nfirm: input.facultyId,
          subPlanId: input.subPlanId,
          compTermId: input.compTermId,
          subjectId: input.subjectId,
          classTypeId: input.classTypeId,
          yearEnter,
          numTerm,
          hoursPerWeek: input.hoursPerWeek,
          weeksCount: input.weeksCount
        }]
      })
      if (planLoadsValidationError) throw new Error(planLoadsValidationError)

      const result = await transaction.request()
        .input('series_id', sql.Int, seriesId)
        .input('nfirm', sql.Int, input.facultyId)
        .input('timetable_id', sql.Int, input.timetableId)
        .input('educ_plan_id', sql.Int, input.educPlanId)
        .input('sub_plan_id', sql.Int, input.subPlanId)
        .input('sub_plan_num', sql.Int, input.subPlanNumber ?? 0)
        .input('comp_term_id', sql.Int, input.compTermId)
        .input('subject_id', sql.Int, input.subjectId)
        .input('class_type_id', sql.Int, input.classTypeId)
        .input('hours_per_week', sql.Decimal(10, 2), input.hoursPerWeek)
        .input('weeks_count', sql.Int, input.weeksCount)
        .input('year_enter', sql.Int, yearEnter)
        .input('academic_year_start', sql.Int, input.academicYearStart)
        .input('num_term', sql.Int, numTerm)
        .input('kurs', sql.Int, input.kurs)
        .input('type_business_id', sql.Int, input.typeBusinessId ?? null)
        .input('form_educ_id', sql.Int, input.formEducId ?? null)
        .input('max_capacity', sql.Int, candidate.roomCapacity)
        .input('audience_name', sql.NVarChar(255), `${String(rawInput.subjectName || 'Нагрузка').trim()} · подплан ${input.subPlanNumber || input.subPlanId}`)
        .query(getSeriesPlanLoadSql('attach_plan_load_to_series.sql'))
      await syncSeriesAudiencesFromPlanLoads(transaction, seriesId)
      await transaction.commit()
      transactionCommitted = true
      const row = result.recordset?.[0]
      const refreshed = await loadPlanFlows({
        timetableId: input.timetableId,
        timetableName: '',
        facultyId: input.facultyId,
        facultyName: null,
        educPlanId: input.educPlanId,
        academicYearStart: input.academicYearStart,
        kurs: input.kurs,
        semestr: input.semestr
      })
      const refreshedLoad = refreshed.clusters.flatMap((cluster) => cluster.loads).find((item) => (
        item.compTermId === input.compTermId && item.classTypeId === input.classTypeId
      ))
      const response = {
        success: true,
        message: 'Слушатели присоединены к общей серии',
        seriesId,
        attachedStudentCount: Number(row?.attached_student_count) || candidate.targetStudentCount,
        coveragePercent: refreshedLoad?.coveragePercent ?? null
      }
      logDevTiming('attachPlanLoadToExistingSeries', 'transaction and coverage refresh', startedAt)
      return response
    } catch (error) {
      if (!transactionCommitted) await transaction.rollback()
      throw error
    }
  } catch (error) {
    console.error('[attachPlanLoadToExistingSeries] error', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось присоединить нагрузку к серии' }
  }
}

async function getSeriesStudentCoverage(seriesItems: SeriesListItem[]): Promise<SeriesStudentCoverage> {
  const seriesIds = Array.from(new Set(
    seriesItems
      .map((item) => Number(item.id))
      .filter((id) => Number.isFinite(id) && id > 0)
  ))
  const studentsBySeriesId = new Map<number, Set<number>>()
  const audienceLinkedSeriesIds = new Set<number>()
  const studentsBySeriesLoadKey = new Map<string, Set<number>>()
  const seriesIdsByLoadKey = new Map<string, Set<number>>()

  for (const seriesId of seriesIds) {
    studentsBySeriesId.set(seriesId, new Set())
  }
  if (!seriesIds.length) {
    return { studentsBySeriesId, audienceLinkedSeriesIds, studentsBySeriesLoadKey, seriesIdsByLoadKey }
  }

  const valuesSql = seriesIds.map((seriesId) => `(${seriesId})`).join(', ')
  const pool = await getDbPool()
  const result = await pool.request().query(`
    IF OBJECT_ID(N'${MSU_SCHED}.x_Series_PlanLoad', N'U') IS NOT NULL
       AND OBJECT_ID(N'${MSU_SCHED}.AudienceMember', N'U') IS NOT NULL
       AND OBJECT_ID(N'${MSU_SCHED}.AudiencePart', N'U') IS NOT NULL
    BEGIN
      WITH desired(series_id) AS (
        SELECT series_id FROM (VALUES ${valuesSql}) AS ids(series_id)
      ),
      plan_load_links AS (
        SELECT link.id AS link_id, link.series_id, link.comp_term_id, link.class_type_id, link.audience_id
        FROM desired d
        JOIN ${MSU_SCHED}.x_Series_PlanLoad AS link ON link.series_id = d.series_id
      ),
      audience_tree AS (
        SELECT
          link.link_id,
          link.audience_id,
          CAST(N',' + CAST(link.audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
        FROM plan_load_links AS link
        WHERE link.audience_id IS NOT NULL

        UNION ALL

        SELECT
          tree.link_id,
          part.child_audience_id,
          CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
        FROM audience_tree AS tree
        INNER JOIN ${MSU_SCHED}.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
        WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
      ),
      link_students AS (
        SELECT tree.link_id, member.student_id
        FROM audience_tree AS tree
        INNER JOIN ${MSU_SCHED}.AudienceMember AS member
          ON member.audience_id = tree.audience_id
         AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
         AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())
      )
      SELECT
        link.series_id,
        link.comp_term_id,
        link.class_type_id,
        link.audience_id,
        student.student_id
      FROM plan_load_links AS link
      LEFT JOIN link_students AS student ON student.link_id = link.link_id
      OPTION (MAXRECURSION 50)
    END
    ELSE
    BEGIN
      SELECT
        CAST(NULL AS INT) AS series_id,
        CAST(NULL AS INT) AS comp_term_id,
        CAST(NULL AS INT) AS class_type_id,
        CAST(NULL AS INT) AS audience_id,
        CAST(NULL AS INT) AS student_id
      WHERE 1 = 0
    END
  `)

  for (const row of result.recordset || []) {
    const seriesId = Number(row.series_id)
    if (!Number.isFinite(seriesId) || seriesId <= 0) continue
    const compTermId = Number(row.comp_term_id)
    const classTypeId = Number(row.class_type_id)
    if (!Number.isFinite(compTermId) || compTermId <= 0 || !Number.isFinite(classTypeId) || classTypeId <= 0) continue
    const loadKey = makePlanLoadPrepodKey(compTermId, classTypeId)
    const seriesLoadKey = `${seriesId}|${loadKey}`
    const linkedSeries = seriesIdsByLoadKey.get(loadKey) ?? new Set<number>()
    linkedSeries.add(seriesId)
    seriesIdsByLoadKey.set(loadKey, linkedSeries)

    if (row.audience_id != null && Number.isFinite(Number(row.audience_id))) {
      audienceLinkedSeriesIds.add(seriesId)
    }

    const studentId = Number(row.student_id)
    if (Number.isFinite(studentId) && studentId > 0) {
      const students = studentsBySeriesId.get(seriesId) ?? new Set<number>()
      students.add(studentId)
      studentsBySeriesId.set(seriesId, students)
      const loadStudents = studentsBySeriesLoadKey.get(seriesLoadKey) ?? new Set<number>()
      loadStudents.add(studentId)
      studentsBySeriesLoadKey.set(seriesLoadKey, loadStudents)
    }
  }

  return { studentsBySeriesId, audienceLinkedSeriesIds, studentsBySeriesLoadKey, seriesIdsByLoadKey }
}

async function getTargetStudentsBySubPlan(params: {
  facultyId: number
  educPlanId: number
  yearEnter: number
  numTerm: number
}): Promise<TargetStudentsBySubPlan> {
  const pool = await getDbPool()
  const result = await pool.request()
    .input('nfirm', sql.Int, params.facultyId)
    .input('educ_plan_id', sql.Int, params.educPlanId)
    .input('year_enter', sql.Int, params.yearEnter)
    .input('num_term', sql.Int, params.numTerm)
    .query(readFileSync(path.join(process.cwd(), 'sql', 'fetch_plan_flow_loads.sql'), 'utf8'))
  const recordsets = (result.recordsets ?? []) as any[]
  const listenerRows = (recordsets[1] ?? []) as any[]
  const targets = new Map<number, Set<number>>()
  for (const row of listenerRows) {
    const subPlanId = Number(row.sub_plan_id)
    const studentId = Number(row.student_id)
    if (!Number.isFinite(subPlanId) || subPlanId <= 0 || !Number.isFinite(studentId) || studentId <= 0) continue
    const students = targets.get(subPlanId) ?? new Set<number>()
    students.add(Math.trunc(studentId))
    targets.set(Math.trunc(subPlanId), students)
  }
  return targets
}

function buildSubPlanSummaryFromSubjects(
  subjects: Subject[],
  subPlanId: number | null | undefined
): SelectedSubPlanSummary | null {
  const normalizedSubPlanId = Number(subPlanId)
  if (!Number.isFinite(normalizedSubPlanId) || normalizedSubPlanId <= 0) return null

  const matchingSubjects = subjects.filter((subject) => Number(subject.Sub_Plan_ID) === normalizedSubPlanId)
  if (!matchingSubjects.length) return null

  const subPlanNumberValue = matchingSubjects.find((subject) => subject.Sub_Plan_Num != null)?.Sub_Plan_Num
  const subPlanNumber = subPlanNumberValue == null ? null : String(subPlanNumberValue)
  const studentCountValue = matchingSubjects.find((subject) => Number.isFinite(Number(subject.Student_Count)))?.Student_Count

  return {
    studentCount: studentCountValue == null ? null : Math.max(0, Number(studentCountValue)),
    isZeroSubPlan: subPlanNumber === '0',
    subPlanNumber
  }
}

export async function findExistingSeriesForTemplate(
  params: ExistingSeriesLookupParams
): Promise<ExistingSeriesLookupResult> {
  try {
    const subjectId = Number(params.subjectId)
    const classTypeId = Number(params.classTypeId)

    if (!Number.isFinite(subjectId) || subjectId <= 0) return { found: false, seriesId: null }
    if (!Number.isFinite(classTypeId) || classTypeId <= 0) return { found: false, seriesId: null }

    const pool = await getDbPool()
    const metadataColumns = await getSeriesMetadataColumns()
    const req = pool.request()

    req.input('subject_id', sql.Int, subjectId)
    req.input('classType_id', sql.Int, classTypeId)

    const whereClauses = [
      's.subject_id = @subject_id',
      's.classType_id = @classType_id'
    ]

    const addOptionalIntFilter = (
      column: string,
      paramName: string,
      value: unknown,
      enabled = true
    ) => {
      const numeric = Number(value)
      if (!enabled || !Number.isFinite(numeric) || numeric <= 0) return
      req.input(paramName, sql.Int, Math.trunc(numeric))
      whereClauses.push(`s.${column} = @${paramName}`)
    }

    addOptionalIntFilter('timetable_id', 'timetable_id', params.timetableId)
    addOptionalIntFilter('educplan_id', 'educplan_id', params.educPlanId)
    addOptionalIntFilter('subplan_id', 'subplan_id', params.subPlanId, metadataColumns.subPlanId)
    addOptionalIntFilter('kurs', 'kurs', params.kurs, metadataColumns.kurs)
    addOptionalIntFilter('type_business_id', 'type_business_id', params.typeBusinessId, metadataColumns.typeBusinessId)
    addOptionalIntFilter('form_educ_id', 'form_educ_id', params.formEducId, metadataColumns.formEducId)

    const academicYearStart = Number(params.academicYearStart)
    if (metadataColumns.educYearStart && Number.isFinite(academicYearStart) && academicYearStart > 1900) {
      req.input('educ_year_start', sql.Int, Math.trunc(academicYearStart))
      whereClauses.push('s.educ_year_start = @educ_year_start')
    }

    const excludeSeriesId = Number(params.excludeSeriesId)
    if (Number.isFinite(excludeSeriesId) && excludeSeriesId > 0) {
      req.input('exclude_series_id', sql.Int, Math.trunc(excludeSeriesId))
      whereClauses.push('s.id <> @exclude_series_id')
    }

    const res = await req.query(
      `
      SELECT TOP 1 s.id, s.Name
      FROM ${MSU_SCHED}.Series s
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY s.id DESC
      `
    )

    const rows = res.recordset || []
    if (!rows.length) return { found: false, seriesId: null }

    const requestedSubject = String(params.subjectName ?? '').trim()
    const exactSubjectRow = requestedSubject
      ? rows.find((row: any) => normalizeSeriesSubjectName(row?.Name, classTypeId) === requestedSubject)
      : rows[0]
    const matchedRow = exactSubjectRow ?? rows[0]
    const seriesId = Number(matchedRow?.id)

    return Number.isFinite(seriesId) && seriesId > 0
      ? { found: true, seriesId }
      : { found: false, seriesId: null }
  } catch (error) {
    console.error('findExistingSeriesForTemplate DB error:', error)
    return { found: false, seriesId: null }
  }
}

async function resolveMsuFacultetIdByNFirm(nFirm: number): Promise<number | null> {
  const pool = await getDbPool()
  const res = await pool
    .request()
    .input('nFirm', sql.Int, nFirm)
    .query(
      `
      SELECT TOP 1 id
      FROM ${MSU_SCHED}.Facultet
      WHERE NFirm = @nFirm
      `
    )

  const id = Number(res.recordset?.[0]?.id)
  return Number.isFinite(id) && id > 0 ? id : null
}

export async function getTimetablesByFaculty(nFirm: number): Promise<TimetableListItem[]> {
  const startedAt = performance.now()
  if (process.env.NODE_ENV === 'development') {
    console.log('[getTimetablesByFaculty] start', { facultyId: nFirm })
  }
  try {
    if (!Number.isFinite(nFirm) || nFirm <= 0) return []

    // Timetable.facultet_id ссылается на msu_sched.dbo.Facultet.id,
    // а в UI хранится NFirm из основной БД.
    const facultyStartedAt = performance.now()
    const msuFacultetId = await resolveMsuFacultetIdByNFirm(nFirm)
    logDevTiming('getTimetablesByFaculty', 'resolve faculty', facultyStartedAt)
    if (!msuFacultetId) return []

    const poolStartedAt = performance.now()
    const pool = await getDbPool()
    logDevTiming('getTimetablesByFaculty', 'DB connection', poolStartedAt)
    const timetableQueryStartedAt = performance.now()
    const res = await pool
      .request()
      .input('facultet_id', sql.Int, msuFacultetId)
      .query(
        `
        SELECT
          t.id,
          t.name,
          t.educplan_id,
          t.facultet_id,
          t.academic_year,
          t.period_type,
          t.period_name,
          t.status,
          t.start_date,
          t.end_date
        FROM ${MSU_SCHED}.Timetable t
        WHERE t.facultet_id = @facultet_id
        ORDER BY t.academic_year DESC, t.id DESC
        `
      )
    logDevTiming('getTimetablesByFaculty', 'timetables SQL', timetableQueryStartedAt)

    const list = (res.recordset || []).map((r: any) => ({
      id: Number(r.id),
      name: String(r.name ?? ''),
      facultetId: Number(r.facultet_id),
      educPlanId: r.educplan_id == null ? null : Number(r.educplan_id),
      academicYear: String(r.academic_year ?? ''),
      periodType: String(r.period_type ?? ''),
      periodName: String(r.period_name ?? ''),
      status: String(r.status ?? ''),
      startDate: toIsoDate(r.start_date),
      endDate: toIsoDate(r.end_date)
    }))

    const planIds = Array.from(
      new Set(
        list
          .map((item) => item.educPlanId)
          .filter((id): id is number => id != null && Number.isFinite(id) && id > 0)
      )
    )

    let planNameMap: Map<number, string> | null = null

    if (planIds.length) {
      try {
        const planNamesStartedAt = performance.now()
        const planRequest = pool.request()
        const placeholders = planIds
          .map((planId, index) => {
            const paramName = `plan${index}`
            planRequest.input(paramName, sql.Int, planId)
            return `@${paramName}`
          })
          .join(', ')

        const planRes = await planRequest.query(
          `
          SELECT PrK_Plan AS id, Name_Plan AS name
          FROM dbo.Educ_Plan
          WHERE PrK_Plan IN (${placeholders})
          `
        )

        planNameMap = new Map<number, string>()
        for (const row of planRes.recordset || []) {
          const id = Number(row.id)
          const name = typeof row.name === 'string' ? row.name.trim() : ''
          if (Number.isFinite(id) && name) {
            planNameMap.set(id, name)
          }
        }
        logDevTiming('getTimetablesByFaculty', 'plan names SQL', planNamesStartedAt)
      } catch (planError) {
        console.error('Failed to load study plan names', planError)
      }
    }

    return list.map((item) => ({
      ...item,
      educPlanName:
        item.educPlanId != null && planNameMap ? planNameMap.get(item.educPlanId) ?? null : null
    }))
  } catch (error) {
    console.error('getTimetablesByFaculty DB error:', error)
    return []
  } finally {
    logDevTiming('getTimetablesByFaculty', 'total', startedAt)
  }
}

async function getCoverageSeriesList(params: LoadSubplanCoverageParams): Promise<SeriesListItem[]> {
  const metadataColumns = await getSeriesMetadataColumns()
  const pool = await getMsuSchedDbPool()
  const request = pool.request()
    .input('timetable_id', sql.Int, params.scheduleId)
    .input('educplan_id', sql.Int, params.educPlanId)

  const filterBySubPlan = metadataColumns.subPlanId && Number.isFinite(params.subPlanId) && params.subPlanId > 0
  const filterByKurs = metadataColumns.kurs && Number.isFinite(params.kurs) && params.kurs > 0
  const filterByTypeBusiness = metadataColumns.typeBusinessId
    && Number.isFinite(Number(params.typeBusinessId))
    && Number(params.typeBusinessId) > 0
  const filterByFormEduc = metadataColumns.formEducId
    && Number.isFinite(Number(params.formEducId))
    && Number(params.formEducId) > 0
  const filterByAcademicYear = metadataColumns.educYearStart
    && Number.isFinite(params.academicYearStart)
    && params.academicYearStart > 1900

  if (filterBySubPlan) request.input('subplan_id', sql.Int, params.subPlanId)
  if (filterByKurs) request.input('kurs', sql.Int, params.kurs)
  if (filterByTypeBusiness) request.input('type_business_id', sql.Int, Number(params.typeBusinessId))
  if (filterByFormEduc) request.input('form_educ_id', sql.Int, Number(params.formEducId))
  if (filterByAcademicYear) request.input('educ_year_start', sql.Int, params.academicYearStart)

  const optionalGroupBy = [
    metadataColumns.subPlanId ? 's.subplan_id' : null,
    metadataColumns.kurs ? 's.kurs' : null,
    metadataColumns.typeBusinessId ? 's.type_business_id' : null,
    metadataColumns.educYearStart ? 's.educ_year_start' : null
  ].filter((value): value is string => Boolean(value))

  const query = getFetchCoverageSeriesListSql()
    .replace('/*__SUBPLAN_SELECT__*/', metadataColumns.subPlanId ? 's.subplan_id AS subPlanId' : 'CAST(NULL AS INT) AS subPlanId')
    .replace('/*__KURS_SELECT__*/', metadataColumns.kurs ? 's.kurs AS kursNumber' : 'CAST(NULL AS INT) AS kursNumber')
    .replace('/*__TYPE_BUSINESS_SELECT__*/', metadataColumns.typeBusinessId ? 's.type_business_id AS typeBusinessId' : 'CAST(NULL AS INT) AS typeBusinessId')
    .replace('/*__EDUC_YEAR_SELECT__*/', metadataColumns.educYearStart ? 's.educ_year_start AS academicYearStart' : 'CAST(NULL AS INT) AS academicYearStart')
    .replace('/*__SUBPLAN_FILTER__*/', filterBySubPlan ? `AND (
      s.subplan_id = @subplan_id
      OR s.subplan_id IS NULL
      OR EXISTS (
        SELECT 1 FROM dbo.x_Series_PlanLoad linked
        WHERE linked.series_id = s.id AND linked.sub_plan_id = @subplan_id
      )
    )` : '')
    .replace('/*__KURS_FILTER__*/', filterByKurs ? 'AND s.kurs = @kurs' : '')
    .replace('/*__TYPE_BUSINESS_FILTER__*/', filterByTypeBusiness ? 'AND s.type_business_id = @type_business_id' : '')
    .replace('/*__FORM_EDUC_FILTER__*/', filterByFormEduc ? 'AND s.form_educ_id = @form_educ_id' : '')
    .replace('/*__EDUC_YEAR_FILTER__*/', filterByAcademicYear ? 'AND s.educ_year_start = @educ_year_start' : '')
    .replace('/*__OPTIONAL_GROUP_BY__*/', optionalGroupBy.length ? `,\n    ${optionalGroupBy.join(',\n    ')}` : '')

  const result = await request.query(query)
  return (result.recordset ?? []).map((row: any): SeriesListItem => ({
    id: String(row.id),
    name: String(row.name ?? ''),
    teacherName: null,
    subPlanId: row.subPlanId == null ? null : Number(row.subPlanId),
    subjectId: row.subjectId == null ? null : Number(row.subjectId),
    classTypeId: row.classTypeId == null ? null : Number(row.classTypeId),
    hoursLoad: row.hoursLoad == null ? null : Number(row.hoursLoad),
    actualPlannedHours: row.actualPlannedHours == null ? null : Number(row.actualPlannedHours),
    studentCount: null,
    createdAt: null,
    lessonsCount: Number(row.lessonsCount ?? 0),
    courseNumber: row.kursNumber == null ? null : Number(row.kursNumber),
    typeBusinessId: row.typeBusinessId == null ? null : Number(row.typeBusinessId),
    academicYearStart: row.academicYearStart == null ? null : Number(row.academicYearStart),
    slotSummaries: [],
    audienceNames: [],
    timetableId: params.scheduleId,
    facultetId: params.facultyId,
    academicYear: null,
    periodName: null
  }))
}

export async function getSeriesList(params?: {
  timetableId?: number
  educPlanId?: number | null
  subPlanId?: number | null
  kurs?: number | null
  semestr?: number | null
  typeBusinessId?: number | null
  formEducId?: number | null
  academicYearStart?: number | null
  includeDisplayDetails?: boolean
}): Promise<SeriesListItem[]> {
  try {
    const pool = await getDbPool()
    const metadataColumns = await getSeriesMetadataColumns()

    const timetableId = params?.timetableId
    const filterByTimetable = Number.isFinite(timetableId) && (timetableId as number) > 0

    const educPlanId = params?.educPlanId
    const filterByEducPlan =
      Number.isFinite(educPlanId) && (educPlanId as number) > 0

    const subPlanId = params?.subPlanId
    const filterBySubPlan = metadataColumns.subPlanId && Number.isFinite(subPlanId) && (subPlanId as number) > 0

    const kurs = params?.kurs
    const filterByKurs = metadataColumns.kurs && Number.isFinite(kurs) && (kurs as number) > 0

    const semestr = params?.semestr
    const normalizedSemestr = semestr === 1 || semestr === 2 ? semestr : null

    const typeBusinessId = params?.typeBusinessId
    const filterByTypeBusiness =
      metadataColumns.typeBusinessId && Number.isFinite(typeBusinessId) && (typeBusinessId as number) > 0

    const formEducId = params?.formEducId
    const filterByFormEduc =
      metadataColumns.formEducId && Number.isFinite(formEducId) && (formEducId as number) > 0

    const academicYearStart = params?.academicYearStart
    const filterByAcademicYearStart =
      metadataColumns.educYearStart &&
      Number.isFinite(academicYearStart) &&
      (academicYearStart as number) > 1900

    const req = pool.request()
    if (filterByTimetable) {
      req.input('timetable_id', sql.Int, timetableId as number)
    }

    if (filterByEducPlan) {
      req.input('educplan_id', sql.Int, educPlanId as number)
    }

    if (filterBySubPlan) {
      req.input('subplan_id', sql.Int, subPlanId as number)
    }

    if (filterByKurs) {
      req.input('kurs', sql.Int, kurs as number)
    }

    if (filterByTypeBusiness) {
      req.input('type_business_id', sql.Int, typeBusinessId as number)
    }

    if (filterByFormEduc) {
      req.input('form_educ_id', sql.Int, formEducId as number)
    }

    if (filterByAcademicYearStart) {
      req.input('educ_year_start', sql.Int, academicYearStart as number)
    }

    const whereClauses = [
      filterByTimetable ? 's.timetable_id = @timetable_id' : null,
      filterByEducPlan ? 's.educplan_id = @educplan_id' : null,
      filterBySubPlan ? `(s.subplan_id = @subplan_id OR s.subplan_id IS NULL OR EXISTS (
        SELECT 1 FROM ${MSU_SCHED}.x_Series_PlanLoad linked
        WHERE linked.series_id = s.id AND linked.sub_plan_id = @subplan_id
      ))` : null,
      filterByKurs ? 's.kurs = @kurs' : null,
      filterByTypeBusiness ? 's.type_business_id = @type_business_id' : null,
      filterByFormEduc ? 's.form_educ_id = @form_educ_id' : null,
      filterByAcademicYearStart ? 's.educ_year_start = @educ_year_start' : null
    ].filter(Boolean)

    const optionalSelects = [
      metadataColumns.subPlanId ? 's.subplan_id AS subPlanId' : 'CAST(NULL AS INT) AS subPlanId',
      metadataColumns.kurs ? 's.kurs AS kursNumber' : 'CAST(NULL AS INT) AS kursNumber',
      metadataColumns.typeBusinessId
        ? 's.type_business_id AS typeBusinessId'
        : 'CAST(NULL AS INT) AS typeBusinessId',
      metadataColumns.educYearStart
        ? 's.educ_year_start AS academicYearStart'
        : 'CAST(NULL AS INT) AS academicYearStart'
    ]

    const optionalGroupBy = [
      metadataColumns.subPlanId ? 's.subplan_id' : null,
      metadataColumns.kurs ? 's.kurs' : null,
      metadataColumns.typeBusinessId ? 's.type_business_id' : null,
      metadataColumns.educYearStart ? 's.educ_year_start' : null
    ].filter(Boolean)
    // Покрытие должно учитывать фактически размещённые занятия, а не полный
    // плановый объём серии. Раньше при наличии weeks_count здесь использовалось
    // hoursLoad * weeks_count, из-за чего серия с размещёнными 36 ч. из 72 ч.
    // считалась покрытой на 100%. Источником фактического объёма является Schedule.
    const actualPlannedHoursExpression = `CAST(COALESCE(SUM(CASE
      WHEN sc.startDt IS NOT NULL AND sc.endDt IS NOT NULL
        THEN COALESCE(seriesSlot.academic_hours, CASE
          WHEN ABS(DATEDIFF(MINUTE, sc.startDt, sc.endDt)
            - ROUND(DATEDIFF(MINUTE, sc.startDt, sc.endDt) / 45.0, 0) * 45) <= 5
          THEN ROUND(DATEDIFF(MINUTE, sc.startDt, sc.endDt) / 45.0, 0)
          ELSE DATEDIFF(MINUTE, sc.startDt, sc.endDt) / 45.0
        END)
      ELSE 0
    END), 0) AS DECIMAL(10,1))`

    const res = await req.query(
      `
      SELECT
        s.id            AS id,
        s.Name          AS name,
        p.Name          AS teacherName,
        s.subject_id    AS subjectId,
        s.classType_id  AS classTypeId,
        s.hoursLoad     AS hoursLoad,
        ${actualPlannedHoursExpression} AS actualPlannedHours,
        s.created_at    AS createdAt,
        s.timetable_id  AS timetableId,
        t.facultet_id   AS facultetId,
        t.academic_year AS academicYear,
        t.period_name   AS periodName,
        ${optionalSelects.join(',\n        ')},
        COUNT(sc.id)    AS lessonsCount
      FROM ${MSU_SCHED}.Series s
      LEFT JOIN ${MSU_SCHED}.Timetable t ON t.id = s.timetable_id
      LEFT JOIN ${MSU_SCHED}.Prepod p ON p.id = s.prepod_id
      LEFT JOIN ${MSU_SCHED}.Schedule sc ON sc.series_id = s.id
      LEFT JOIN ${MSU_SCHED}.SeriesSlot seriesSlot ON seriesSlot.id = sc.series_slot_id
      ${whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : ''}
      GROUP BY
        s.id,
        s.Name,
        p.Name,
        s.subject_id,
        s.classType_id,
        s.hoursLoad,
        s.created_at,
        s.timetable_id,
        t.facultet_id,
        t.academic_year,
        t.period_name${optionalGroupBy.length ? `,\n        ${optionalGroupBy.join(',\n        ')}` : ''}
      ORDER BY s.id DESC
      `
    )

    const rows = res.recordset || []
    const seriesIds = rows
      .map((row: any) => Number(row.id))
      .filter((id: number) => Number.isFinite(id) && id > 0)
    const studentCountBySeriesId = new Map<number, number>()
    const slotSummariesBySeriesId = new Map<number, SeriesListItem['slotSummaries']>()
    const audienceNamesBySeriesId = new Map<number, string[]>()

    if (seriesIds.length) {
      if (params?.includeDisplayDetails !== false) {
      const detailsPool = await getMsuSchedDbPool()
      const slotRequest = detailsPool.request()
      const slotParameters = bindSeriesIds(slotRequest, seriesIds, 'slot_series_id')
      const audienceRequest = detailsPool.request()
      const audienceParameters = bindSeriesIds(audienceRequest, seriesIds, 'audience_series_id')

      const slotsPromise = slotRequest.query(`
        SELECT
          ss.series_id,
          ss.day_of_week,
          CASE
            WHEN ss.placement_mode = 'free' THEN NULL
            WHEN ss.placement_mode = 'pair' THEN pn.[Number]
            ELSE COALESCE(pn.[Number], ss.slot_index + 1)
          END AS pair_number,
          CONVERT(CHAR(5), ss.start_time, 108) AS start_time,
          CONVERT(CHAR(5), ss.end_time, 108) AS end_time,
          NULLIF(LTRIM(RTRIM(ss.room_name)), N'') AS room_name
        FROM dbo.SeriesSlot AS ss
        LEFT JOIN dbo.ParaNum AS pn ON pn.id = ss.paraNum_id
        WHERE ss.series_id IN (${slotParameters})
          AND ss.is_active = 1
        ORDER BY ss.series_id, ss.day_of_week, ss.slot_index
      `)

      const audiencesPromise = audienceRequest.query(`
        SELECT
          xsa.series_id,
          xsa.audience_id,
          COALESCE(
            NULLIF(LTRIM(RTRIM(a.[Name])), N''),
            NULLIF(LTRIM(RTRIM(a.[ShortName])), N'')
          ) AS audience_name,
          xsa.role_type
        FROM dbo.x_Series_Audience AS xsa
        INNER JOIN dbo.Audience AS a ON a.id = xsa.audience_id
        WHERE xsa.series_id IN (${audienceParameters})
        ORDER BY
          xsa.series_id,
          CASE WHEN xsa.role_type = N'primary' THEN 0 ELSE 1 END,
          a.[Name]
      `)

      const [slotsResult, audiencesResult] = await Promise.allSettled([
        slotsPromise,
        audiencesPromise
      ])

      if (slotsResult.status === 'fulfilled') {
        const slotRows = slotsResult.value.recordset ?? []
        for (const slotRow of slotRows) {
          const seriesId = Number(slotRow.series_id)
          const dayOfWeek = Number(slotRow.day_of_week)
          const pairNumber = slotRow.pair_number == null ? null : Number(slotRow.pair_number)
          if (!Number.isFinite(seriesId) || seriesId <= 0 || !Number.isFinite(dayOfWeek)) continue
          const slots = slotSummariesBySeriesId.get(seriesId) ?? []
          slots.push({
            dayOfWeek,
            pairNumber: pairNumber != null && Number.isFinite(pairNumber) ? pairNumber : null,
            startTime: String(slotRow.start_time ?? '').slice(0, 5),
            endTime: String(slotRow.end_time ?? '').slice(0, 5),
            roomName: slotRow.room_name == null ? null : String(slotRow.room_name)
          })
          slotSummariesBySeriesId.set(seriesId, slots)
        }
      } else {
        console.error('[getSeriesList] slots SQL failed', slotsResult.reason)
      }

      if (audiencesResult.status === 'fulfilled') {
        const audienceRows = audiencesResult.value.recordset ?? []
        for (const audienceRow of audienceRows) {
          const seriesId = Number(audienceRow.series_id)
          const audienceName = String(audienceRow.audience_name ?? '').trim()
          if (!Number.isFinite(seriesId) || seriesId <= 0 || !audienceName) continue
          const names = audienceNamesBySeriesId.get(seriesId) ?? []
          if (!names.includes(audienceName)) names.push(audienceName)
          audienceNamesBySeriesId.set(seriesId, names)
        }
      } else {
        console.error('[getSeriesList] audiences SQL failed', audiencesResult.reason)
      }

      if (process.env.NODE_ENV === 'development') {
        console.log('[getSeriesList] details', {
          seriesCount: seriesIds.length,
          slotCount: Array.from(slotSummariesBySeriesId.values()).reduce((sum, slots) => sum + slots.length, 0),
          audienceCount: Array.from(audienceNamesBySeriesId.values()).reduce((sum, names) => sum + names.length, 0),
          series: seriesIds.map((seriesId) => ({
            seriesId,
            slots: slotSummariesBySeriesId.get(seriesId) ?? [],
            audienceNames: audienceNamesBySeriesId.get(seriesId) ?? []
          }))
        })
      }
      }

      try {
        const studentReq = pool.request()
        const placeholders = seriesIds.map((id, index) => {
          const paramName = `series_id_${index}`
          studentReq.input(paramName, sql.Int, id)
          return `@${paramName}`
        })

        const studentRes = await studentReq.query(`
          IF OBJECT_ID(N'${MSU_SCHED}.x_Series_Group', N'U') IS NOT NULL
             AND OBJECT_ID(N'${MSU_SCHED}.[Group]', N'U') IS NOT NULL
             AND OBJECT_ID(N'${MSU_SCHED}.Entrant', N'U') IS NOT NULL
             AND OBJECT_ID(N'${MSU_SCHED}.Status', N'U') IS NOT NULL
          BEGIN
            WITH LatestStatus AS (
              SELECT
                s.FK_Entrant,
                s.NFirm,
                s.FK_Status_Type,
                ROW_NUMBER() OVER (
                  PARTITION BY s.FK_Entrant
                  ORDER BY s.Status_Date DESC, s.PrK_Status DESC
                ) AS rn
              FROM ${MSU_SCHED}.Status s
            )
            SELECT
              sg.series_id,
              active_students = COUNT(DISTINCT CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN en.PrK_Entrant END)
            FROM ${MSU_SCHED}.x_Series_Group sg
            JOIN ${MSU_SCHED}.[Group] g ON g.id = sg.group_id OR g.gid = sg.group_id
            LEFT JOIN ${MSU_SCHED}.Entrant en ON en.FK_Group_Stud = g.id
            LEFT JOIN LatestStatus ls ON ls.FK_Entrant = en.PrK_Entrant AND ls.rn = 1
            WHERE sg.series_id IN (${placeholders.join(', ')})
            GROUP BY sg.series_id
          END
          ELSE
          BEGIN
            SELECT CAST(NULL AS INT) AS series_id, CAST(NULL AS INT) AS active_students WHERE 1 = 0
          END
        `)

        for (const row of studentRes.recordset || []) {
          const seriesId = Number(row.series_id)
          const studentCount = Number(row.active_students)
          if (Number.isFinite(seriesId) && seriesId > 0 && Number.isFinite(studentCount)) {
            studentCountBySeriesId.set(seriesId, Math.max(0, studentCount))
          }
        }
      } catch (studentCountError) {
        console.error('Failed to load series student counts', studentCountError)
      }

      const seriesMissingStudentCounts = rows.filter((row: any) => {
        const seriesId = Number(row.id)
        return Number.isFinite(seriesId) && seriesId > 0 && !studentCountBySeriesId.has(seriesId)
      })

      if (seriesMissingStudentCounts.length) {
        try {
          const groupReq = pool.request()
          const groupPlaceholders = seriesMissingStudentCounts.map((row: any, index) => {
            const seriesId = Number(row.id)
            const paramName = `fallback_series_id_${index}`
            groupReq.input(paramName, sql.Int, seriesId)
            return `@${paramName}`
          })

          const groupRes = await groupReq.query(`
            IF OBJECT_ID(N'${MSU_SCHED}.x_Series_Group', N'U') IS NOT NULL
               AND OBJECT_ID(N'${MSU_SCHED}.[Group]', N'U') IS NOT NULL
            BEGIN
              SELECT
                sg.series_id,
                g.Name AS group_name
              FROM ${MSU_SCHED}.x_Series_Group sg
              JOIN ${MSU_SCHED}.[Group] g ON g.id = sg.group_id OR g.gid = sg.group_id
              WHERE sg.series_id IN (${groupPlaceholders.join(', ')})
              GROUP BY sg.series_id, g.Name
            END
            ELSE
            BEGIN
              SELECT CAST(NULL AS INT) AS series_id, CAST(NULL AS NVARCHAR(120)) AS group_name WHERE 1 = 0
            END
          `)

          const sourceGroupNamesBySeriesId = new Map<number, string[]>()
          for (const groupRow of groupRes.recordset || []) {
            const seriesId = Number(groupRow.series_id)
            const groupName = String(groupRow.group_name ?? '').trim()
            if (!Number.isFinite(seriesId) || seriesId <= 0 || !groupName) continue
            const list = sourceGroupNamesBySeriesId.get(seriesId) ?? []
            if (!list.includes(groupName)) list.push(groupName)
            sourceGroupNamesBySeriesId.set(seriesId, list)
          }

          const groupsByContext = new Map<string, Map<string, number>>()
          for (const row of seriesMissingStudentCounts) {
            const seriesId = Number(row.id)
            const groupNames = sourceGroupNamesBySeriesId.get(seriesId) ?? []
            if (!groupNames.length) continue

            const facultyId = Number(row.facultetId)
            const planId = Number(educPlanId)
            const resolvedSubPlanId = Number(row.subPlanId ?? subPlanId)
            const resolvedAcademicYearStart = Number(row.academicYearStart ?? academicYearStart)
            const resolvedKurs = Number(row.kursNumber ?? kurs)
            const semester = normalizedSemestr ?? inferSemesterFromPeriodName(row.periodName)
            const yearEnter = Number.isFinite(resolvedAcademicYearStart) && resolvedAcademicYearStart > 1900
              && Number.isFinite(resolvedKurs) && resolvedKurs > 0
              ? resolvedAcademicYearStart - resolvedKurs + 1
              : null
            const numTerm = Number.isFinite(resolvedKurs) && resolvedKurs > 0 && semester
              ? (resolvedKurs - 1) * 2 + semester
              : null

            if (!Number.isFinite(facultyId) || facultyId <= 0 || !Number.isFinite(planId) || planId <= 0 || !yearEnter) continue

            const contextKey = [
              facultyId,
              planId,
              Number.isFinite(resolvedSubPlanId) && resolvedSubPlanId > 0 ? resolvedSubPlanId : 0,
              yearEnter,
              numTerm ?? 0
            ].join('|')

            let countsByGroupName = groupsByContext.get(contextKey)
            if (!countsByGroupName) {
              const groupsResult = await getGroupsBySubject({
                facultyId,
                planId,
                subPlanId: Number.isFinite(resolvedSubPlanId) && resolvedSubPlanId > 0 ? resolvedSubPlanId : undefined,
                yearEnter,
                numTerm: numTerm ?? undefined,
                onlyActive: true
              })

              countsByGroupName = new Map<string, number>()
              for (const group of groupsResult.groups ?? []) {
                const groupKey = normalizeGroupKey(group.Group_Name)
                const activeStudents = Number(group.Active_Students)
                if (groupKey && Number.isFinite(activeStudents)) {
                  countsByGroupName.set(groupKey, Math.max(0, activeStudents))
                }
              }
              groupsByContext.set(contextKey, countsByGroupName)
            }

            if (!countsByGroupName.size) continue

            const fallbackStudentCount = groupNames.reduce((sum, groupName) => {
              return sum + (countsByGroupName.get(normalizeGroupKey(groupName)) ?? 0)
            }, 0)

            studentCountBySeriesId.set(seriesId, fallbackStudentCount)
          }
        } catch (fallbackStudentCountError) {
          console.error('Failed to load fallback series student counts', fallbackStudentCountError)
        }
      }
    }

    return rows.map((r: any) => ({
      id: String(r.id),
      name: String(r.name ?? ''),
      teacherName: r.teacherName == null ? null : String(r.teacherName),
      subPlanId: r.subPlanId == null ? null : Number(r.subPlanId),
      subjectId: r.subjectId == null ? null : Number(r.subjectId),
      classTypeId: r.classTypeId == null ? null : Number(r.classTypeId),
      hoursLoad: r.hoursLoad == null ? null : Number(r.hoursLoad),
      actualPlannedHours: r.actualPlannedHours == null ? null : Number(r.actualPlannedHours),
      studentCount: studentCountBySeriesId.get(Number(r.id)) ?? null,
      createdAt: toIsoDateTime(r.createdAt),
      lessonsCount: Number(r.lessonsCount ?? 0),
      courseNumber: r.kursNumber == null ? null : Number(r.kursNumber),
      typeBusinessId: r.typeBusinessId == null ? null : Number(r.typeBusinessId),
      academicYearStart: r.academicYearStart == null ? null : Number(r.academicYearStart),
      slotSummaries: slotSummariesBySeriesId.get(Number(r.id)) ?? [],
      audienceNames: audienceNamesBySeriesId.get(Number(r.id)) ?? [],
      timetableId: r.timetableId == null ? null : Number(r.timetableId),
      facultetId: r.facultetId == null ? null : Number(r.facultetId),
      academicYear: r.academicYear == null ? null : String(r.academicYear),
      periodName: r.periodName == null ? null : String(r.periodName)
    }))
  } catch (error) {
    console.error('getSeriesList DB error:', error)
    return []
  }
}

export async function loadSeriesPageData(
  params: LoadSeriesPageDataParams
): Promise<SeriesPageData> {
  const facultyId = Number(params.facultyId)
  const scheduleId = Number(params.scheduleId)
  const educPlanId = Number(params.educPlanId)
  const academicYearStart = Number(params.academicYearStart)
  const kurs = Number(params.kurs)
  const semestr = Number(params.semestr)
  const yearEnter = academicYearStart - kurs + 1
  const numTerm = computeNumTerm(kurs, semestr)

  if (!Number.isFinite(facultyId) || facultyId <= 0) throw new Error('FacultyId is required to load series page data')
  if (!Number.isFinite(scheduleId) || scheduleId <= 0) throw new Error('ScheduleId is required to load series page data')
  if (!Number.isFinite(educPlanId) || educPlanId <= 0) throw new Error('EducPlanId is required to load series page data')
  if (!Number.isFinite(academicYearStart) || academicYearStart < 1950) throw new Error('AcademicYearStart is invalid')
  if (!Number.isFinite(kurs) || kurs <= 0) throw new Error('Kurs is invalid')
  if (!numTerm) throw new Error('Semestr is invalid')

  const shouldLogTimings = process.env.NODE_ENV === 'development'
  const startedAt = performance.now()
  const subjectsStartedAt = performance.now()
  const subjectsPromise = getSubjects(
    facultyId,
    yearEnter,
    academicYearStart,
    semestr,
    Number.isFinite(Number(params.typeBusinessId)) && Number(params.typeBusinessId) > 0
      ? Number(params.typeBusinessId)
      : 1,
    params.formEducId ?? undefined,
    params.subPlanId ?? undefined,
    educPlanId
  ).finally(() => {
    if (shouldLogTimings) {
      console.log(`[loadSeriesPageData] getSubjects: ${(performance.now() - subjectsStartedAt).toFixed(1)} ms`)
    }
  })

  const seriesStartedAt = performance.now()
  const seriesPromise = getSeriesList({
    timetableId: scheduleId,
    educPlanId,
    subPlanId: params.subPlanId,
    kurs,
    semestr,
    typeBusinessId: params.typeBusinessId,
    formEducId: params.formEducId,
    academicYearStart,
    includeDisplayDetails: params.includeSeriesDisplayDetails
  }).finally(() => {
    if (shouldLogTimings) {
      console.log(`[loadSeriesPageData] getSeriesList: ${(performance.now() - seriesStartedAt).toFixed(1)} ms`)
    }
  })

  const seriesStudentsPromise = seriesPromise.then(async (items) => {
    const seriesStudentsStartedAt = performance.now()
    const coverage = await getSeriesStudentCoverage(items)
    if (shouldLogTimings) {
      console.log(`[loadSeriesPageData] series students: ${(performance.now() - seriesStudentsStartedAt).toFixed(1)} ms`)
    }
    return coverage
  })
  const targetStudentsPromise = getTargetStudentsBySubPlan({
    facultyId,
    educPlanId,
    yearEnter,
    numTerm
  })

  const planLoadPrepodsPromise = getPlanLoadPrepodSelections({
    timetableId: scheduleId,
    educPlanId,
    subPlanId: params.subPlanId
  })

  const normalizedSubPlanId = Number(params.subPlanId)
  const planLoadLinksPromise = Number.isFinite(normalizedSubPlanId) && normalizedSubPlanId > 0
    ? getSeriesPlanLoadLinks({ timetableId: scheduleId, educPlanId, subPlanId: normalizedSubPlanId })
    : Promise.resolve([])
  const compatibleCountsPromise = Number.isFinite(normalizedSubPlanId) && normalizedSubPlanId > 0
    ? getCompatibleSeriesCounts({
        timetableId: scheduleId,
        facultyId,
        educPlanId,
        subPlanId: normalizedSubPlanId,
        academicYearStart,
        kurs,
        typeBusinessId: params.typeBusinessId
      })
    : Promise.resolve(new Map<string, number>())
  const autoFillAudiencePromise = Number.isFinite(normalizedSubPlanId) && normalizedSubPlanId > 0
    ? getAutoFillAudienceId({
        facultyId,
        timetableId: scheduleId,
        educPlanId,
        subPlanId: normalizedSubPlanId,
        yearEnter,
        numTerm
      })
    : Promise.resolve(null)

  const [subjectsResult, seriesItems, seriesStudentCoverage, targetStudentsBySubPlan, planLoadPrepods, planLoadLinks, compatibleCounts, autoFillAudienceId] = await Promise.all([
    subjectsPromise,
    seriesPromise,
    seriesStudentsPromise,
    targetStudentsPromise,
    planLoadPrepodsPromise,
    planLoadLinksPromise,
    compatibleCountsPromise,
    autoFillAudiencePromise
  ])

  // Новые серии связываются с составами через x_Series_Audience, поэтому
  // legacy-расчёт getSeriesList через x_Series_Group может не вернуть численность.
  // Используем тот же фактический набор уникальных AudienceMember, по которому
  // ниже рассчитывается покрытие нагрузки.
  const seriesItemsWithAudienceCounts = seriesItems.map((item) => {
    const seriesId = Number(item.id)
    if (!Number.isFinite(seriesId) || !seriesStudentCoverage.audienceLinkedSeriesIds.has(seriesId)) {
      return item
    }

    return {
      ...item,
      studentCount: seriesStudentCoverage.studentsBySeriesId.get(seriesId)?.size ?? 0
    }
  })

  if (!subjectsResult.success) {
    throw new Error(subjectsResult.error || 'Failed to load subjects')
  }

  const subjects = subjectsResult.subjects ?? []
  const planLoadsStartedAt = performance.now()
  const planLoads = buildPlanLoadItemsFromSubjects(subjects)
  if (shouldLogTimings) {
    console.log(`[loadSeriesPageData] build plan loads: ${(performance.now() - planLoadsStartedAt).toFixed(1)} ms`)
  }

  const plannedLoadsStartedAt = performance.now()
  const planLoadPrepodsByKey = new Map(
    planLoadPrepods.map((selection) => [
      makePlanLoadPrepodKey(selection.compTermId, selection.classTypeId),
      selection
    ])
  )
  const linksByLoadKey = new Map<string, SeriesPlanLoadLink>()
  for (const link of planLoadLinks) {
    linksByLoadKey.set(makePlanLoadPrepodKey(link.compTermId, link.classTypeId), link)
  }
  const plannedLoads = buildPlannedLoadsWithSeries(
    subjects,
    seriesItemsWithAudienceCounts,
    seriesStudentCoverage,
    targetStudentsBySubPlan
  ).map((load) => {
    if (load.compTermId == null) return load
    const selection = planLoadPrepodsByKey.get(makePlanLoadPrepodKey(load.compTermId, load.classTypeId))
    const link = linksByLoadKey.get(makePlanLoadPrepodKey(load.compTermId, load.classTypeId))
    const compatibleSeriesCount = load.weeksCount == null
      ? 0
      : compatibleCounts.get(makeCompatibleSeriesKey(load.subjectId, load.classTypeId, load.hours, load.weeksCount)) ?? 0
    const isSharedSeries = Boolean(
      link
      && (
        link.linkedSubPlanCount > 1
        || (link.seriesSubPlanId != null && link.seriesSubPlanId !== link.subPlanId)
      )
    )
    return {
      ...load,
      defaultPrepodId: selection?.prepodId ?? load.defaultPrepodId,
      defaultPrepodName: selection?.prepodName ?? load.defaultPrepodName,
      compatibleSeriesCount,
      sharedSeriesId: isSharedSeries && link ? String(link.seriesId) : null
    }
  })
  const subPlanSummary = buildSubPlanSummaryFromSubjects(subjects, params.subPlanId)
  if (shouldLogTimings) {
    console.log(`[loadSeriesPageData] build planned loads: ${(performance.now() - plannedLoadsStartedAt).toFixed(1)} ms`)
    console.log(`[loadSeriesPageData] total: ${(performance.now() - startedAt).toFixed(1)} ms`, {
      yearEnter,
      numTerm
    })
  }

  return {
    series: seriesItemsWithAudienceCounts,
    planLoads,
    plannedLoads,
    subPlanSummary,
    autoFillAudienceId
  }
}

export async function loadSubplanCoverage(
  params: LoadSubplanCoverageParams
): Promise<Omit<SubplanLoadCoverage, 'subPlanId'>> {
  const facultyId = Number(params.facultyId)
  const scheduleId = Number(params.scheduleId)
  const educPlanId = Number(params.educPlanId)
  const subPlanId = Number(params.subPlanId)
  const academicYearStart = Number(params.academicYearStart)
  const kurs = Number(params.kurs)
  const semestr = Number(params.semestr)
  const numTerm = computeNumTerm(kurs, semestr)

  if (!Number.isFinite(facultyId) || facultyId <= 0) throw new Error('FacultyId is required to calculate subplan coverage')
  if (!Number.isFinite(scheduleId) || scheduleId <= 0) throw new Error('ScheduleId is required to calculate subplan coverage')
  if (!Number.isFinite(educPlanId) || educPlanId <= 0) throw new Error('EducPlanId is required to calculate subplan coverage')
  if (!Number.isFinite(subPlanId) || subPlanId <= 0) throw new Error('SubPlanId is required to calculate subplan coverage')
  if (!Number.isFinite(academicYearStart) || academicYearStart < 1950) throw new Error('AcademicYearStart is invalid')
  if (!Number.isFinite(kurs) || kurs <= 0) throw new Error('Kurs is invalid')
  if (!numTerm) throw new Error('Semestr is invalid')

  const shouldLogTimings = process.env.NODE_ENV === 'development'
  const startedAt = performance.now()
  const yearEnter = academicYearStart - kurs + 1

  const subjectsStartedAt = performance.now()
  const subjectsPromise = getSubjects(
    facultyId,
    yearEnter,
    academicYearStart,
    semestr,
    Number.isFinite(Number(params.typeBusinessId)) && Number(params.typeBusinessId) > 0
      ? Number(params.typeBusinessId)
      : 1,
    params.formEducId ?? undefined,
    subPlanId,
    educPlanId
  ).finally(() => {
    if (shouldLogTimings) logDevTiming('loadSubplanCoverage', 'getSubjects', subjectsStartedAt)
  })

  const seriesStartedAt = performance.now()
  const seriesPromise = getCoverageSeriesList(params).finally(() => {
    if (shouldLogTimings) logDevTiming('loadSubplanCoverage', 'coverage series SQL', seriesStartedAt)
  })

  const [subjectsResult, seriesItems] = await Promise.all([subjectsPromise, seriesPromise])
  if (!subjectsResult.success) throw new Error(subjectsResult.error || 'Failed to load subjects')

  const audienceStudentsStartedAt = performance.now()
  const [seriesStudentCoverage, targetStudentsBySubPlan] = await Promise.all([
    getSeriesStudentCoverage(seriesItems),
    getTargetStudentsBySubPlan({ facultyId, educPlanId, yearEnter, numTerm })
  ])
  if (shouldLogTimings) {
    logDevTiming('loadSubplanCoverage', 'series audience students', audienceStudentsStartedAt)
  }

  const missingAudienceSeries = seriesItems.filter((item) => {
    const seriesId = Number(item.id)
    return Number.isFinite(seriesId) && seriesId > 0 && !seriesStudentCoverage.audienceLinkedSeriesIds.has(seriesId)
  })
  if (shouldLogTimings && missingAudienceSeries.length) {
    console.warn('[loadSubplanCoverage] series without x_Series_Audience', {
      subPlanId,
      seriesIds: missingAudienceSeries.map((item) => Number(item.id))
    })
  }

  const calculateStartedAt = performance.now()
  const plannedLoads = buildPlannedLoadsWithSeries(
    subjectsResult.subjects ?? [],
    seriesItems,
    seriesStudentCoverage,
    targetStudentsBySubPlan
  )
  const summary = summarizeLoadCoverage(plannedLoads.filter((load) => load.isSchedulable))
  if (shouldLogTimings) {
    logDevTiming('loadSubplanCoverage', 'calculate', calculateStartedAt)
    logDevTiming('loadSubplanCoverage', 'total', startedAt)
  }

  return summary
}

export async function loadSubplanCoverages(
  params: LoadSubplanCoveragesParams
): Promise<SubplanLoadCoverage[]> {
  const subPlanIds = Array.from(new Set(
    (params.subPlanIds ?? [])
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && value > 0)
  ))
  if (!subPlanIds.length) return []

  const results = new Array<SubplanLoadCoverage>(subPlanIds.length)
  let cursor = 0
  const workerCount = Math.min(3, subPlanIds.length)
  const { subPlanIds: _subPlanIds, ...coverageParams } = params
  void _subPlanIds

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (cursor < subPlanIds.length) {
      const index = cursor++
      const subPlanId = subPlanIds[index]
      try {
        const summary = await loadSubplanCoverage({ ...coverageParams, subPlanId })
        results[index] = { subPlanId, ...summary }
      } catch (error) {
        console.error('[loadSubplanCoverages] subplan failed', { subPlanId, error })
        results[index] = {
          subPlanId,
          plannedStudentHours: 0,
          coveredStudentHours: 0,
          coveragePercent: null
        }
      }
    }
  }))

  return results
}

export async function fetchPlannedLoadsWithSeries(params: {
  scheduleId?: number | null
  timetableId?: number | null
  academicYear?: number | null
  academicYearStart?: number | null
  semester?: number | null
  semestr?: number | null
  course?: number | null
  kurs?: number | null
  planId?: number | null
  educPlanId?: number | null
  subplanId?: number | null
  subPlanId?: number | null
  stage?: number | null
  numTerm?: number | null
  yearEnter?: number | null
  facultyId?: number | null
  formEducId?: number | null
  typeBusinessId?: number | null
}): Promise<PlannedLoadWithSeriesItem[]> {
  const facultyId = Number(params.facultyId)
  const educPlanId = Number(params.educPlanId ?? params.planId)
  const subPlanId = Number(params.subPlanId ?? params.subplanId)
  const academicYearStart = Number(params.academicYearStart ?? params.academicYear)
  const kurs = Number(params.kurs ?? params.course)
  const semestr = Number(params.semestr ?? params.semester)
  const timetableId = Number(params.timetableId ?? params.scheduleId)

  if (!Number.isFinite(facultyId) || facultyId <= 0) return []
  if (!Number.isFinite(educPlanId) || educPlanId <= 0) return []
  if (!Number.isFinite(academicYearStart) || academicYearStart < 1950) return []
  if (!Number.isFinite(kurs) || kurs <= 0) return []
  if (!Number.isFinite(semestr) || (semestr !== 1 && semestr !== 2)) return []

  const yearEnter = Number.isFinite(Number(params.yearEnter)) && Number(params.yearEnter) > 1900
    ? Number(params.yearEnter)
    : academicYearStart - kurs + 1

  const subjectsResult = await getSubjects(
    facultyId,
    yearEnter,
    academicYearStart,
    semestr,
    Number.isFinite(Number(params.typeBusinessId)) && Number(params.typeBusinessId) > 0 ? Number(params.typeBusinessId) : 1,
    params.formEducId ?? undefined,
    Number.isFinite(subPlanId) && subPlanId > 0 ? subPlanId : undefined,
    educPlanId
  )

  if (!subjectsResult.success || !subjectsResult.subjects?.length) return []

  const seriesItems = await getSeriesList({
    timetableId: Number.isFinite(timetableId) && timetableId > 0 ? timetableId : undefined,
    educPlanId,
    subPlanId: Number.isFinite(subPlanId) && subPlanId > 0 ? subPlanId : null,
    kurs,
    semestr,
    typeBusinessId: params.typeBusinessId,
    formEducId: params.formEducId,
    academicYearStart
  })

  const numTerm = computeNumTerm(kurs, semestr)
  if (!numTerm) return []
  const [seriesStudentCoverage, targetStudentsBySubPlan] = await Promise.all([
    getSeriesStudentCoverage(seriesItems),
    getTargetStudentsBySubPlan({ facultyId, educPlanId, yearEnter, numTerm })
  ])
  return buildPlannedLoadsWithSeries(
    subjectsResult.subjects,
    seriesItems,
    seriesStudentCoverage,
    targetStudentsBySubPlan
  )
}

export async function getEducPlanSummary(educPlanId: number): Promise<EducPlanSummary | null> {
  const startedAt = performance.now()
  if (process.env.NODE_ENV === 'development') {
    console.log('[getEducPlanSummary] start', { educPlanId })
  }
  try {
    if (!Number.isFinite(educPlanId) || educPlanId <= 0) return null

    const pool = await getDbPool()
    const res = await pool
      .request()
      .input('id', sql.Int, educPlanId)
      .query(
        `
        SELECT TOP 1 PrK_Plan AS id, Name_Plan AS name
        FROM dbo.Educ_Plan
        WHERE PrK_Plan = @id
        `
      )

    const row = res.recordset?.[0]
    if (!row) return null

    const id = Number(row.id)
    const name = typeof row.name === 'string' ? row.name.trim() : ''
    if (!Number.isFinite(id) || id <= 0 || !name) return null
    return { id, name }
  } catch (error) {
    console.error('getEducPlanSummary DB error:', error)
    return null
  } finally {
    logDevTiming('getEducPlanSummary', 'total', startedAt)
  }
}

export async function getPlanLoadItems(params: {
  facultyId?: number | null
  educPlanId?: number | null
  subPlanId?: number | null
  academicYearStart?: number | null
  kurs?: number | null
  semestr?: number | null
  formEducId?: number | null
  typeBusinessId?: number | null
}): Promise<PlanLoadItem[]> {
  try {
    const facultyId = Number(params.facultyId)
    const educPlanId = Number(params.educPlanId)
    const academicYearStart = Number(params.academicYearStart)
    const kurs = Number(params.kurs)
    const semestr = Number(params.semestr)

    if (!Number.isFinite(facultyId) || facultyId <= 0) return []
    if (!Number.isFinite(educPlanId) || educPlanId <= 0) return []
    if (!Number.isFinite(academicYearStart) || academicYearStart < 1950) return []
    if (!Number.isFinite(kurs) || kurs <= 0) return []
    if (!Number.isFinite(semestr) || (semestr !== 1 && semestr !== 2)) return []

    const yearEnter = academicYearStart - kurs + 1
    const subjectsResult = await getSubjects(
      facultyId,
      yearEnter,
      academicYearStart,
      semestr,
      Number.isFinite(Number(params.typeBusinessId)) && Number(params.typeBusinessId) > 0 ? Number(params.typeBusinessId) : 1,
      params.formEducId ?? undefined,
      params.subPlanId ?? undefined,
      educPlanId
    )

    if (!subjectsResult.success || !subjectsResult.subjects?.length) return []

    return buildPlanLoadItemsFromSubjects(subjectsResult.subjects)
  } catch (error) {
    console.error('getPlanLoadItems error', error)
    return []
  }
}

export async function getSubPlanSummaryById(params: {
  facultyId?: number | null
  planId?: number | null
  subPlanId?: number | null
  academicYearStart?: number | null
  kurs?: number | null
}): Promise<SubPlanSummaryById | null> {
  try {
    const facultyId = Number(params.facultyId)
    const planId = Number(params.planId)
    const subPlanId = Number(params.subPlanId)
    const academicYearStart = Number(params.academicYearStart)
    const kurs = Number(params.kurs)

    if (!Number.isFinite(facultyId) || facultyId <= 0) return null
    if (!Number.isFinite(planId) || planId <= 0) return null
    if (!Number.isFinite(subPlanId) || subPlanId <= 0) return null
    if (!Number.isFinite(academicYearStart) || academicYearStart < 1950) return null
    if (!Number.isFinite(kurs) || kurs <= 0) return null

    const yearEnter = academicYearStart - kurs + 1
    const pool = await getDbPool()
    const result = await pool.request()
      .input('faculty_id', sql.Int, facultyId)
      .input('plan_id', sql.Int, planId)
      .input('subplan_id', sql.Int, subPlanId)
      .input('year_enter', sql.Int, yearEnter)
      .query(getFetchSubPlanSummaryByIdSql())
    const row = result.recordset?.[0]
    if (!row) return null

    const studentCount = Number(row.student_count)
    const subPlanNumber = row.subplan_number == null ? null : String(row.subplan_number).trim()

    return {
      subPlanId: Number(row.subplan_id),
      subPlanName: String(row.subplan_name ?? '').trim(),
      studentCount: Number.isFinite(studentCount) ? Math.max(0, studentCount) : null,
      isZeroSubPlan: subPlanNumber === '0',
      subPlanNumber
    }
  } catch (error) {
    console.error('getSubPlanSummaryById error', error)
    return null
  }
}

export interface SubPlanSummaryById extends SelectedSubPlanSummary {
  subPlanId: number
  subPlanName: string
}

let fetchSubPlanSummaryByIdSql: string | null = null

function getFetchSubPlanSummaryByIdSql(): string {
  if (!fetchSubPlanSummaryByIdSql) {
    fetchSubPlanSummaryByIdSql = readFileSync(
      path.join(process.cwd(), 'sql', 'fetch_subplan_summary_by_id.sql'),
      'utf8'
    )
  }
  return fetchSubPlanSummaryByIdSql
}
