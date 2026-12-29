'use server'

import { readFileSync } from 'fs'
import path from 'path'
import { getDbPool, sql } from './db'
import { getGroupsBySubject, getStudentGroupsForSubplan } from './groups'
import { evaluateSeriesAudienceEducationCompatibility } from './audience-compatibility'
import { buildDerivedAudienceEducationContext, type AudienceEducationContextRow } from './audience-education-context'
import { getSeriesMetadataColumns } from './seriesMetadata'
import { resolveSeriesEducationLevel } from './education-level-server'
import { validateAudiencePartSelection } from './audience-composition-policy'
import { calculateAudienceCount } from './audience-counts'
import {
  isSqlUniqueConstraintError,
  resolveAudienceMembershipType,
  resolveAudienceWriteIdentity
} from './audience-save-policy'
import type {
  AudienceCheckSummary,
  AudienceGroupSeed,
  AudienceDetail,
  AudienceGroupBinding,
  AudiencePlanSuggestion,
  AudienceRegistryItem,
  AudienceRegistryPage,
  AudienceMemberSummary,
  AudienceOption,
  AudiencePartSummary,
  AudienceRelationsSummary,
  AudienceSeverity,
  AudienceScopeType,
  AudienceSaveResult,
  AudienceSeriesUsageSummary,
  AudienceSplitKind,
  AudienceSourceSummary,
  AudienceSummary,
  AudienceStructurePreview,
  AudienceStructurePreviewInput,
  AudienceType,
  AudienceUpsertInput,
  CreateAudienceFromStudentSplitInput,
  CreateAudienceFromGroupInput,
  CreateAudienceFromGroupsInput,
  CreateAudienceFromSourceGroupsInput,
  CreateAudienceManualInput,
  CreateSmallAudienceFromStudentsInput,
  DerivedAudienceEducationContext,
  SourceGroupSummary,
  SourceStudentSummary
} from './audienceTypes'
import { isPlannedManualGroup } from './audience-planned-group'

const MSU_SCHED = 'msu_sched.dbo'
const SERIES_AUDIENCE_TABLE = `${MSU_SCHED}.x_Series_Audience`
const SERIES_AUDIENCE_CHECK_TABLE = `${MSU_SCHED}.SeriesAudienceCheck`
const AUDIENCE_TYPES: AudienceType[] = ['group', 'subgroup', 'stream', 'virtual']
const AUDIENCE_SCOPE_TYPES: AudienceScopeType[] = ['faculty', 'plan', 'subject', 'timetable', 'series']

function joinSubgroupStudyContext(audienceAlias: 'a' | 'audience'): string {
  return `
    LEFT JOIN ${MSU_SCHED}.Audience AS parent_group
      ON ${audienceAlias}.AudienceType = N'subgroup'
     AND parent_group.id = ${audienceAlias}.parent_audience_id
     AND parent_group.AudienceType = N'group'
     AND parent_group.is_active = 1
     AND parent_group.faculty_id = ${audienceAlias}.faculty_id
     AND (parent_group.timetable_id = ${audienceAlias}.timetable_id
          OR (parent_group.timetable_id IS NULL AND ${audienceAlias}.timetable_id IS NULL))
    OUTER APPLY (
      SELECT parent_group.id, parent_group.education_form_id, parent_group.education_level_id
      WHERE parent_group.id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM ${MSU_SCHED}.AudiencePlan WHERE audience_id = ${audienceAlias}.id)
        AND NOT EXISTS (SELECT 1 FROM ${MSU_SCHED}.AudienceSubplan WHERE audience_id = ${audienceAlias}.id)
        AND NOT EXISTS (SELECT 1 FROM ${MSU_SCHED}.AudienceGroup WHERE audience_id = ${audienceAlias}.id)
    ) AS inherited_context
  `
}

let fetchIndividualStudentsForAudienceSql: string | null = null
let fetchSeriesAudienceSelectionsSql: string | null = null
let fetchAudienceRelationsSql: string | null = null
let previewAudienceStructureSql: string | null = null
let fetchSeriesAudienceCompatibilitySql: string | null = null

function getFetchIndividualStudentsForAudienceSql(): string {
  if (!fetchIndividualStudentsForAudienceSql) {
    fetchIndividualStudentsForAudienceSql = readFileSync(
      path.join(process.cwd(), 'sql', 'fetch_individual_students_for_audience.sql'),
      'utf8'
    )
  }
  return fetchIndividualStudentsForAudienceSql
}

function getFetchSeriesAudienceSelectionsSql(): string {
  if (!fetchSeriesAudienceSelectionsSql) {
    fetchSeriesAudienceSelectionsSql = readFileSync(
      path.join(process.cwd(), 'sql', 'fetch_series_audience_selections.sql'),
      'utf8'
    )
  }
  return fetchSeriesAudienceSelectionsSql
}

function getFetchAudienceRelationsSql(): string {
  if (!fetchAudienceRelationsSql) {
    fetchAudienceRelationsSql = readFileSync(
      path.join(process.cwd(), 'sql', 'fetch_audience_relations.sql'),
      'utf8'
    )
  }
  return fetchAudienceRelationsSql
}

type Pool = Awaited<ReturnType<typeof getDbPool>>
type DbExecutor = Pool | sql.Transaction

type FallbackGroup = {
  facultyId: number
  groupId: number
  groupName: string
}

type SyncSeriesAudienceArgs = {
  seriesId: number
  audienceIds?: number[]
  fallbackGroups?: FallbackGroup[]
}

function requestOf(executor: DbExecutor) {
  return executor.request()
}

function isAudienceType(value: unknown): value is AudienceType {
  return AUDIENCE_TYPES.includes(String(value ?? '').trim() as AudienceType)
}

function normalizeAudienceType(value: unknown): AudienceType {
  const normalized = String(value ?? '').trim() as AudienceType
  return isAudienceType(normalized) ? normalized : 'virtual'
}

function normalizeScopeType(value: unknown): AudienceScopeType | null {
  const normalized = String(value ?? '').trim() as AudienceScopeType
  return AUDIENCE_SCOPE_TYPES.includes(normalized) ? normalized : null
}

function normalizeOptionalId(value: unknown): number | null {
  const normalized = Number(value)
  return Number.isFinite(normalized) && normalized > 0 ? Math.trunc(normalized) : null
}

function normalizeExpectedCount(value: unknown): number | null {
  const normalized = Number(value)
  return Number.isFinite(normalized) && Number.isInteger(normalized) && normalized >= 0 ? normalized : null
}

function getPreviewAudienceStructureSql(): string {
  if (!previewAudienceStructureSql) {
    previewAudienceStructureSql = readFileSync(
      path.join(process.cwd(), 'sql', 'preview_audience_structure.sql'),
      'utf8'
    )
  }
  return previewAudienceStructureSql
}

function getFetchSeriesAudienceCompatibilitySql(): string {
  if (!fetchSeriesAudienceCompatibilitySql) {
    const sqlFile = readFileSync(
      path.join(process.cwd(), 'sql', 'fetch_series_audience_compatibility.sql'),
      'utf8'
    )
    const queryMarker = '-- APP_QUERY_BEGIN'
    const markerIndex = sqlFile.indexOf(queryMarker)
    if (markerIndex < 0) {
      throw new Error(`В fetch_series_audience_compatibility.sql отсутствует маркер ${queryMarker}`)
    }
    fetchSeriesAudienceCompatibilitySql = sqlFile.slice(markerIndex + queryMarker.length).trim()
  }
  return fetchSeriesAudienceCompatibilitySql
}

function attributeIdsXml(values: number[] | null | undefined): string {
  const ids = parseNumericArray(values)
  return `<ids>${ids.map((id) => `<id value="${id}"/>`).join('')}</ids>`
}

function idsXml(values: number[] | null | undefined): string {
  const ids = parseNumericArray(values)
  return `<ids>${ids.map((id) => `<id>${id}</id>`).join('')}</ids>`
}

function normalizeOptionalText(value: unknown): string | null {
  const text = String(value ?? '').trim()
  return text ? text : null
}

function toIsoDateTime(value: unknown): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function toSqlDateTime(value: string | null | undefined): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function parseNumericArray(values: Array<number | string | null | undefined> | null | undefined): number[] {
  return Array.from(
    new Set(
      (values ?? [])
        .map((value) => Number.parseInt(String(value), 10))
        .filter((value) => Number.isFinite(value) && value > 0)
    )
  )
}

function parseNumericCsv(value: unknown): number[] {
  if (value == null) return []
  return parseNumericArray(String(value).split(','))
}

function normalizeAudienceName(value: unknown): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru-RU')
}

function numericValuesSql(values: number[]): string {
  const ids = parseNumericArray(values)
  return ids.map((id) => `(${id})`).join(', ')
}

function buildStudentLabel(row: any): { label: string; fullName: string | null; studiesNum: string | null } {
  const fullName = typeof row.full_name === 'string' && row.full_name.trim() ? row.full_name.trim() : null
  const studiesNum = typeof row.studies_num === 'string' && row.studies_num.trim() ? row.studies_num.trim() : null
  const baseLabel = fullName ?? `Студент #${row.student_id}`
  return {
    label: studiesNum ? `${baseLabel} (${studiesNum})` : baseLabel,
    fullName,
    studiesNum
  }
}

async function hasAudienceTables(): Promise<boolean> {
  const pool = await getDbPool()
  const result = await pool.request().query(`
    SELECT
      audience = OBJECT_ID(N'${MSU_SCHED}.Audience', N'U'),
      audience_member = OBJECT_ID(N'${MSU_SCHED}.AudienceMember', N'U'),
      audience_part = OBJECT_ID(N'${MSU_SCHED}.AudiencePart', N'U'),
      audience_source = OBJECT_ID(N'${MSU_SCHED}.AudienceSource', N'U'),
      audience_group = OBJECT_ID(N'${MSU_SCHED}.AudienceGroup', N'U'),
      audience_plan = OBJECT_ID(N'${MSU_SCHED}.AudiencePlan', N'U'),
      audience_subplan = OBJECT_ID(N'${MSU_SCHED}.AudienceSubplan', N'U'),
      series_audience = OBJECT_ID(N'${SERIES_AUDIENCE_TABLE}', N'U'),
      series_audience_check = OBJECT_ID(N'${SERIES_AUDIENCE_CHECK_TABLE}', N'U')
  `)

  const row = result.recordset?.[0]
  return Boolean(
    row?.audience &&
    row?.audience_member &&
    row?.audience_part &&
    row?.audience_source &&
    row?.audience_group &&
    row?.audience_plan &&
    row?.audience_subplan &&
    row?.series_audience &&
    row?.series_audience_check
  )
}

async function getAudienceSources(executor: DbExecutor, audienceId: number): Promise<AudienceSourceSummary[]> {
  const result = await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`
      SELECT
        src.id,
        src.audience_id,
        src.source_system,
        src.source_entity,
        src.source_key,
        src.last_sync_at,
        src.sync_hash
      FROM ${MSU_SCHED}.AudienceSource src
      WHERE src.audience_id = @audience_id
      ORDER BY src.id
    `)

  return (result.recordset || []).map((row: any) => ({
    id: Number(row.id),
    audienceId: Number(row.audience_id),
    sourceSystem: String(row.source_system ?? '').trim(),
    sourceEntity: String(row.source_entity ?? '').trim(),
    sourceKey: String(row.source_key ?? '').trim(),
    lastSyncAt: toIsoDateTime(row.last_sync_at),
    syncHash: typeof row.sync_hash === 'string' && row.sync_hash.trim() ? row.sync_hash.trim() : null
  }))
}

type AudienceCompositionRow = {
  audience_id: number
  child_group_count: number
  child_expected_count: number
  member_count: number
  manual_member_count: number
}

type AudienceCompatibilityRow = {
  audience_id: number
  is_compatible: number
  compatibility_reason: string
}

async function readAudienceComposition(
  executor: DbExecutor,
  audienceIds: number[],
  context?: {
    facultyId: number
    planId: number | null
    yearEnter: number | null
    numTerm: number | null
    allowAnySubPlanInPlan: boolean
    allowedSubPlanIds: number[]
  },
  draft?: { audienceId: number | null; memberIds: number[] }
) {
  const result = await requestOf(executor)
    .input('check_compatibility', sql.Bit, context != null)
    .input('faculty_id', sql.Int, context?.facultyId ?? null)
    .input('educ_plan_id', sql.Int, context?.planId ?? null)
    .input('year_enter', sql.Int, context?.yearEnter ?? null)
    .input('num_term', sql.Int, context?.numTerm ?? null)
    .input('allow_any_subplan', sql.Bit, context?.allowAnySubPlanInPlan ?? false)
    .input('audience_ids_xml', sql.NVarChar(sql.MAX), attributeIdsXml(audienceIds))
    .input('allowed_subplan_ids_xml', sql.NVarChar(sql.MAX), attributeIdsXml(context?.allowedSubPlanIds))
    .input('draft_member_ids_xml', sql.NVarChar(sql.MAX), draft ? attributeIdsXml(draft.memberIds) : null)
    .input('draft_audience_id', sql.Int, draft ? normalizeOptionalId(draft.audienceId) : null)
    .query(getFetchSeriesAudienceCompatibilitySql())

  const [composition = [], compatibility = []] = result.recordsets as unknown as [
    AudienceCompositionRow[]?,
    AudienceCompatibilityRow[]?
  ]
  return { composition, compatibility }
}

export async function previewStreamComposition(partIds: number[], memberIds: number[], audienceId: number | null = null) {
  const { composition: [draft] } = await readAudienceComposition(await getDbPool(), partIds, undefined, { audienceId, memberIds })
  return {
    childGroupCount: draft?.child_group_count ?? 0,
    childExpectedCount: draft?.child_expected_count ?? 0,
    actualMemberCount: draft?.member_count ?? 0
  }
}

export async function getAudienceRelations(audienceId: number, timetableId: number): Promise<AudienceRelationsSummary> {
  const startedAt = Date.now()
  const normalizedAudienceId = Number(audienceId)
  const normalizedTimetableId = Number(timetableId)
  if (!Number.isFinite(normalizedAudienceId) || normalizedAudienceId <= 0) {
    console.warn('[audience-relations] skip invalid audienceId', { audienceId, elapsedMs: Date.now() - startedAt })
    return { series: [], overlaps: [] }
  }
  if (!Number.isFinite(normalizedTimetableId) || normalizedTimetableId <= 0) {
    console.warn('[audience-relations] skip invalid timetableId', { audienceId, timetableId, elapsedMs: Date.now() - startedAt })
    return { series: [], overlaps: [] }
  }

  const safeAudienceId = Math.trunc(normalizedAudienceId)
  const safeTimetableId = Math.trunc(normalizedTimetableId)
  console.info('[audience-relations] start', { audienceId: safeAudienceId, timetableId: safeTimetableId })

  try {
    const tablesStartedAt = Date.now()
    const audienceTablesAvailable = await hasAudienceTables()
    console.info('[audience-relations] tables checked', {
      audienceId: safeAudienceId,
      timetableId: safeTimetableId,
      available: audienceTablesAvailable,
      elapsedMs: Date.now() - tablesStartedAt,
      totalMs: Date.now() - startedAt
    })
    if (!audienceTablesAvailable) return { series: [], overlaps: [] }

    const poolStartedAt = Date.now()
    const pool = await getDbPool()
    console.info('[audience-relations] db pool ready', {
      audienceId: safeAudienceId,
      timetableId: safeTimetableId,
      elapsedMs: Date.now() - poolStartedAt,
      totalMs: Date.now() - startedAt
    })

    const sqlStartedAt = Date.now()
    const relationsSql = getFetchAudienceRelationsSql()
    console.info('[audience-relations] sql loaded', {
      audienceId: safeAudienceId,
      timetableId: safeTimetableId,
      elapsedMs: Date.now() - sqlStartedAt,
      sqlLength: relationsSql.length,
      totalMs: Date.now() - startedAt
    })

    const queryStartedAt = Date.now()
    const result = await pool.request()
      .input('audience_id', sql.Int, safeAudienceId)
      .input('timetable_id', sql.Int, safeTimetableId)
      .query(relationsSql)

    const recordsets = Array.isArray(result.recordsets) ? result.recordsets : []
    const seriesRows = recordsets[0] || []
    const overlapRows = recordsets[1] || []
    console.info('[audience-relations] sql finished', {
      audienceId: safeAudienceId,
      timetableId: safeTimetableId,
      elapsedMs: Date.now() - queryStartedAt,
      recordsetCount: recordsets.length,
      seriesRows: seriesRows.length,
      overlapRows: overlapRows.length,
      totalMs: Date.now() - startedAt
    })

    const mapStartedAt = Date.now()
    const series: AudienceSeriesUsageSummary[] = seriesRows.map((row: any) => ({
      seriesId: Number(row.series_id),
      name: String(row.series_name ?? `Занятие #${row.series_id}`).trim() || `Занятие #${row.series_id}`,
      subjectName: typeof row.subject_name === 'string' && row.subject_name.trim() ? row.subject_name.trim() : null,
      lessonType: String(row.lesson_type ?? 'Занятие').trim() || 'Занятие',
      timetableId: Number.isFinite(Number(row.timetable_id)) ? Number(row.timetable_id) : null,
      timetableName: typeof row.timetable_name === 'string' && row.timetable_name.trim() ? row.timetable_name.trim() : null
    }))

    const overlaps = overlapRows.map((row: any) => ({
      audienceId: Number(row.audience_id),
      name: String(row.audience_name ?? `Состав #${row.audience_id}`).trim() || `Состав #${row.audience_id}`,
      type: normalizeAudienceType(row.audience_type),
      isActive: Boolean(row.is_active),
      commonMemberCount: Number(row.common_member_count) || 0,
      currentMemberCount: Number(row.current_member_count) || 0,
      otherMemberCount: Number(row.other_member_count) || 0,
      overlapPercent: Number(row.overlap_percent) || 0,
      kind: String(row.overlap_kind ?? 'partial') as AudienceRelationsSummary['overlaps'][number]['kind']
    }))

    console.info('[audience-relations] mapped result', {
      audienceId: safeAudienceId,
      timetableId: safeTimetableId,
      elapsedMs: Date.now() - mapStartedAt,
      seriesCount: series.length,
      overlapCount: overlaps.length,
      totalMs: Date.now() - startedAt
    })

    return { series, overlaps }
  } catch (error) {
    console.error('[audience-relations] failed', {
      audienceId: safeAudienceId,
      timetableId: safeTimetableId,
      elapsedMs: Date.now() - startedAt,
      error
    })
    throw error
  } finally {
    console.info('[audience-relations] finish', {
      audienceId: safeAudienceId,
      timetableId: safeTimetableId,
      totalMs: Date.now() - startedAt
    })
  }
}

async function resolveEffectiveAudienceMemberIdsFromExecutor(
  executor: DbExecutor,
  audienceIds: number[]
): Promise<number[]> {
  const ids = parseNumericArray(audienceIds)
  if (!ids.length) return []

  const result = await requestOf(executor).query(`
    WITH roots(audience_id) AS (
      SELECT audience_id FROM (VALUES ${numericValuesSql(ids)}) AS values_list(audience_id)
    ),
    AudienceTree AS (
      SELECT
        root.audience_id,
        CAST(N',' + CAST(root.audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
      FROM roots AS root

      UNION ALL

      SELECT
        part.child_audience_id,
        CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
      FROM AudienceTree AS tree
      INNER JOIN ${MSU_SCHED}.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
      WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
    )
    SELECT DISTINCT member.student_id
    FROM AudienceTree AS tree
    INNER JOIN ${MSU_SCHED}.AudienceMember AS member
      ON member.audience_id = tree.audience_id
    ORDER BY member.student_id
    OPTION (MAXRECURSION 50)
  `)

  return parseNumericArray((result.recordset ?? []).map((row: any) => row.student_id))
}

export async function resolveEffectiveAudienceMemberIds(audienceIds: number[]): Promise<number[]> {
  if (!(await hasAudienceTables())) return []
  const pool = await getDbPool()
  return resolveEffectiveAudienceMemberIdsFromExecutor(pool, audienceIds)
}

async function previewAudienceStructureFromExecutor(
  executor: DbExecutor,
  input: AudienceStructurePreviewInput
): Promise<AudienceStructurePreview> {
  const facultyId = normalizeOptionalId(input.facultyId)
  const timetableId = normalizeOptionalId(input.timetableId)
  const educPlanId = normalizeOptionalId(input.educPlanId)
  if (!facultyId || !timetableId || !educPlanId) {
    throw new Error('Не удалось определить текущий учебный план занятия')
  }

  const result = await requestOf(executor)
    .input('p_nfirm', sql.Int, facultyId)
    .input('p_timetable_id', sql.Int, timetableId)
    .input('p_educ_plan_id', sql.Int, educPlanId)
    .input('p_exclude_audience_id', sql.Int, normalizeOptionalId(input.audienceId))
    .input('p_member_ids_xml', sql.Xml, idsXml(input.memberIds))
    .input('p_part_audience_ids_xml', sql.Xml, idsXml(input.partAudienceIds))
    .query(getPreviewAudienceStructureSql())

  const recordsets = Array.isArray(result.recordsets) ? result.recordsets : []
  const canonicalRow = recordsets[0]?.[0]
  if (!canonicalRow) throw new Error('Текущий учебный план занятия не найден')
  const canonicalPlanName = String(canonicalRow.plan_name ?? `план ID ${educPlanId}`).trim()
  const canonicalFormId = normalizeOptionalId(canonicalRow.form_id)
  const canonicalLevelId = normalizeOptionalId(canonicalRow.level_id)
  const canonicalFormName = String(canonicalRow.form_name ?? '').trim()
  const canonicalLevelName = String(canonicalRow.level_name ?? '').trim()
  if (!canonicalLevelId) {
    throw new Error(
      `У текущего учебного плана «${canonicalPlanName}» не определён канонический уровень образования по специальностям основного подплана`
    )
  }
  if (!canonicalFormId) {
    throw new Error(`У текущего учебного плана «${canonicalPlanName}» не определена форма обучения`)
  }

  const planRows = recordsets[1] ?? []
  const subplanRows = recordsets[2] ?? []
  const seriesRows = recordsets[3] ?? []
  const memberCountRow = recordsets[4]?.[0]
  const overlapRows = recordsets[5] ?? []

  const mismatches = planRows.filter((row: any) => (
    Number(row.form_id) !== canonicalFormId || Number(row.level_id) !== canonicalLevelId
  ))
  const incompatibilityReason = mismatches.length
    ? `Планы участников несовместимы с текущим учебным планом: ${mismatches.map((row: any) => {
        const name = String(row.plan_name ?? `план ID ${row.plan_id}`).trim()
        const level = String(row.level_name ?? 'уровень не определён').trim()
        const form = String(row.form_name ?? 'форма не определена').trim()
        return `«${name}» (${level}, ${form})`
      }).join('; ')}. Требуется уровень «${canonicalLevelName || canonicalLevelId}» и форма «${canonicalFormName || canonicalFormId}».`
    : null

  const subplansByPlan = new Map<string, any[]>()
  for (const row of subplanRows) {
    const key = `${Number(row.nfirm)}:${Number(row.plan_id)}`
    const rows = subplansByPlan.get(key) ?? []
    rows.push(row)
    subplansByPlan.set(key, rows)
  }
  const contextPlans = planRows.flatMap((planRow: any) => {
    const key = `${Number(planRow.nfirm)}:${Number(planRow.plan_id)}`
    const matchingSubplans = subplansByPlan.get(key) ?? [null]
    return matchingSubplans.map((subplanRow: any) => ({
      sourceType: 'group' as const,
      sourceId: null,
      audienceId: normalizeOptionalId(input.audienceId) ?? 0,
      nfirm: Number(planRow.nfirm),
      planId: Number(planRow.plan_id),
      planName: String(planRow.plan_name ?? '').trim() || null,
      subplanId: subplanRow ? Number(subplanRow.subplan_id) : null,
      subplanName: subplanRow ? String(subplanRow.subplan_name ?? '').trim() || null : null,
      subplanNumber: subplanRow?.subplan_num == null ? null : Number(subplanRow.subplan_num),
      formId: Number.isFinite(Number(planRow.form_id)) ? Number(planRow.form_id) : null,
      formName: String(planRow.form_name ?? '').trim() || null,
      levelId: Number.isFinite(Number(planRow.level_id)) ? Number(planRow.level_id) : null,
      levelName: String(planRow.level_name ?? '').trim() || null
    }))
  })

  const currentMemberCount = Number(memberCountRow?.member_count) || 0
  const relations: AudienceRelationsSummary = {
    series: seriesRows.map((row: any) => ({
      seriesId: Number(row.series_id),
      name: String(row.series_name ?? `Занятие #${row.series_id}`).trim() || `Занятие #${row.series_id}`,
      subjectName: null,
      lessonType: 'Регулярное занятие',
      timetableId,
      timetableName: null,
      commonMemberCount: Number(row.common_student_count) || 0
    })),
    overlaps: overlapRows.map((row: any) => {
      const common = Number(row.common_student_count) || 0
      const other = Number(row.other_member_count) || 0
      const percent = currentMemberCount > 0 ? Math.round(common / currentMemberCount * 100) : 0
      return {
        audienceId: Number(row.audience_id),
        name: String(row.audience_name ?? `Состав #${row.audience_id}`).trim() || `Состав #${row.audience_id}`,
        type: normalizeAudienceType(row.audience_type),
        isActive: Boolean(row.is_active),
        commonMemberCount: common,
        currentMemberCount,
        otherMemberCount: other,
        overlapPercent: percent,
        kind: (common === currentMemberCount && common === other
          ? 'exact'
          : percent >= 50
            ? 'strong'
            : 'partial') as AudienceRelationsSummary['overlaps'][number]['kind']
      }
    })
  }

  return {
    educationContext: {
      educationFormId: canonicalFormId,
      educationLevelId: canonicalLevelId,
      formStatus: 'single',
      levelStatus: 'single',
      forms: [{ id: canonicalFormId, name: canonicalFormName || String(canonicalFormId) }],
      levels: [{ id: canonicalLevelId, name: canonicalLevelName || String(canonicalLevelId) }],
      plans: contextPlans,
      warnings: incompatibilityReason ? [incompatibilityReason] : []
    },
    relations,
    planCount: planRows.length,
    subplanCount: subplanRows.length,
    memberCount: currentMemberCount,
    isCompatible: !incompatibilityReason,
    incompatibilityReason
  }
}

export async function previewAudienceStructure(input: AudienceStructurePreviewInput): Promise<AudienceStructurePreview> {
  const pool = await getDbPool()
  return previewAudienceStructureFromExecutor(pool, input)
}

async function getAudienceGroupBindings(executor: DbExecutor, audienceId: number): Promise<AudienceGroupBinding[]> {
  const result = await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`
      WITH all_groups AS (
        SELECT
          link.group_id,
          COALESCE(gs.Group_Name, CAST(link.group_id AS NVARCHAR(30))) AS group_name,
          link.nfirm AS faculty_id
        FROM ${MSU_SCHED}.AudienceGroup AS link
        LEFT JOIN dbo.Group_Stud AS gs
          ON gs.PrK_Group_Stud = link.group_id
         AND gs.Nfirm = link.nfirm
        WHERE link.audience_id = @audience_id
      ),
      latest_status AS (
        SELECT
          s.FK_Entrant,
          s.NFirm,
          s.FK_Status_Type,
          ROW_NUMBER() OVER (
            PARTITION BY s.FK_Entrant
            ORDER BY s.Status_Date DESC, s.PrK_Status DESC
          ) AS rn
        FROM dbo.Status s
      )
      SELECT
        ag.group_id,
        ag.group_name,
        COUNT(CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN 1 END) AS student_count
      FROM all_groups ag
      LEFT JOIN dbo.Entrant en
        ON en.FK_Group_Stud = ag.group_id
       AND en.NFirm = ag.faculty_id
      LEFT JOIN latest_status ls
        ON ls.FK_Entrant = en.PrK_Entrant
       AND ls.NFirm = en.NFirm
       AND ls.rn = 1
      GROUP BY ag.group_id, ag.group_name
      ORDER BY ag.group_name
    `)

  return (result.recordset || [])
    .map((row: any) => ({
      groupId: Number(row.group_id),
      groupName: String(row.group_name ?? '').trim(),
      studentCount: row.student_count == null ? null : Number(row.student_count)
    }))
    .filter((group) => Number.isFinite(group.groupId) && group.groupId > 0 && group.groupName)
}

async function mapAudienceSummary(executor: DbExecutor, row: any): Promise<AudienceSummary> {
  const id = Number(row.id)
  const groups = await getAudienceGroupBindings(executor, id)
  const sources = await getAudienceSources(executor, id)
  const { composition: [composition] } = await readAudienceComposition(executor, [id])
  const actualMemberCount = composition?.member_count ?? 0
  const expectedCount = normalizeExpectedCount(row.expected_count)
  const childGroupCount = composition?.child_group_count ?? 0
  const count = calculateAudienceCount({
    type: normalizeAudienceType(row.audience_type),
    expectedCount,
    actualMemberCount,
    childExpectedCount: composition?.child_expected_count ?? 0
  })
  const effectiveMemberCount = count.effectiveCount ?? 0
  const sourceGroup = groups[0] ?? null
  const sourceSystem = normalizeOptionalText(row.source_system)
  const comment = normalizeOptionalText(row.comment)

  return {
    id,
    name: String(row.name ?? '').trim(),
    shortName: typeof row.short_name === 'string' && row.short_name.trim() ? row.short_name.trim() : null,
    code: typeof row.code === 'string' && row.code.trim() ? row.code.trim() : null,
    type: normalizeAudienceType(row.audience_type),
    facultyId: row.faculty_id == null ? null : Number(row.faculty_id),
    courseNo: row.course_no == null ? null : Number(row.course_no),
    educationFormId: row.education_form_id == null ? null : Number(row.education_form_id),
    educationFormName: normalizeOptionalText(row.education_form_name),
    educationLevelId: row.education_level_id == null ? null : Number(row.education_level_id),
    educationLevelName: normalizeOptionalText(row.education_level_name),
    sourceSystem,
    externalId: typeof row.external_id === 'string' && row.external_id.trim() ? row.external_id.trim() : null,
    isActive: row.is_active == null ? true : Boolean(row.is_active),
    validFrom: toIsoDateTime(row.valid_from),
    validTo: toIsoDateTime(row.valid_to),
    comment,
    createdAt: toIsoDateTime(row.created_at),
    updatedAt: toIsoDateTime(row.updated_at),
    sourceGroupId: sourceGroup?.groupId ?? (row.base_group_id == null ? null : Number(row.base_group_id)),
    sourceGroupName: sourceGroup?.groupName ?? null,
    baseGroupId: row.base_group_id == null ? null : Number(row.base_group_id),
    memberCount: effectiveMemberCount,
    expectedCount,
    plannedMemberCount: count.plannedCount,
    childGroupCount,
    actualMemberCount,
    effectiveMemberCount,
    manualMemberCount: composition?.manual_member_count ?? 0,
    scopeType: normalizeScopeType(row.scope_type),
    timetableId: normalizeOptionalId(row.timetable_id),
    educPlanId: normalizeOptionalId(row.educplan_id),
    subPlanId: normalizeOptionalId(row.subplan_id),
    subPlanIds: parseNumericCsv(row.subplan_ids).concat(normalizeOptionalId(row.subplan_id) ?? []).filter((value, index, values) => values.indexOf(value) === index),
    subjectId: normalizeOptionalId(row.subject_id),
    numTerm: normalizeOptionalId(row.num_term),
    yearEnter: normalizeOptionalId(row.year_enter),
    parentAudienceId: normalizeOptionalId(row.parent_audience_id),
    groups,
    sources,
    note: comment,
    isSystem: sourceSystem != null && sourceSystem !== 'manual'
  }
}

function logListAudiencesTiming(stage: string, startedAt: number, details?: Record<string, unknown>): void {
  if (process.env.NODE_ENV !== 'development') return

  console.log(
    `[listAudiences] ${stage}: ${(performance.now() - startedAt).toFixed(1)} ms`,
    details ?? ''
  )
}

async function getAudienceSummaryRows(executor: DbExecutor, filtersSql: string, bind: (request: ReturnType<DbExecutor['request']>) => void): Promise<AudienceSummary[]> {
  const totalStartedAt = performance.now()
  const request = requestOf(executor)
  bind(request)

  const mainStartedAt = performance.now()
  const result = await request.query(`
    SELECT
      a.id,
      a.[Name] AS name,
      a.[ShortName] AS short_name,
      a.[Code] AS code,
      a.[AudienceType] AS audience_type,
      a.faculty_id,
      a.course_no,
      a.education_form_id,
      education_form.[name] AS education_form_name,
      a.education_level_id,
      education_level.[name] AS education_level_name,
      (SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.group_id) END FROM ${MSU_SCHED}.AudienceGroup AS link WHERE link.audience_id = a.id) AS base_group_id,
      a.expected_count,
      a.scope_type,
      a.timetable_id,
      (
        SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.plan_id) END
        FROM ${MSU_SCHED}.AudiencePlan AS link
        WHERE link.audience_id = a.id
      ) AS educplan_id,
      (
        SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.subplan_id) END
        FROM ${MSU_SCHED}.AudienceSubplan AS link
        WHERE link.audience_id = a.id
      ) AS subplan_id,
      a.subject_id,
      a.num_term,
      a.year_enter,
      a.parent_audience_id,
      a.source_system,
      a.external_id,
      a.is_active,
      a.valid_from,
      a.valid_to,
      a.[Comment] AS comment,
      a.created_at,
      a.updated_at
    FROM ${MSU_SCHED}.Audience a
    LEFT JOIN ${MSU_SCHED}.Educ_Form AS education_form
      ON education_form.id = a.education_form_id
    LEFT JOIN ${MSU_SCHED}.Educ_Level AS education_level
      ON education_level.id = a.education_level_id
    ${filtersSql}
    ORDER BY a.[Name]
  `)
  const rows = result.recordset || []
  logListAudiencesTiming('main SQL', mainStartedAt, { rows: rows.length })

  const audienceIds = parseNumericArray(rows.map((row: any) => row.id))
  if (!audienceIds.length) {
    logListAudiencesTiming('total', totalStartedAt, { rows: 0, result: 0 })
    return []
  }

  const desiredValues = numericValuesSql(audienceIds)

  const groupsStartedAt = performance.now()
  const groupsPromise = requestOf(executor).query(`
    WITH desired(audience_id) AS (
      SELECT audience_id FROM (VALUES ${desiredValues}) AS ids(audience_id)
    ),
    all_groups AS (
      SELECT
        d.audience_id,
        link.group_id,
        COALESCE(gs.Group_Name, CAST(link.group_id AS NVARCHAR(30))) AS group_name,
        link.nfirm AS faculty_id
      FROM desired AS d
      INNER JOIN ${MSU_SCHED}.AudienceGroup AS link ON link.audience_id = d.audience_id
      LEFT JOIN dbo.Group_Stud AS gs
        ON gs.PrK_Group_Stud = link.group_id
       AND gs.Nfirm = link.nfirm
    ),
    latest_status AS (
      SELECT
        s.FK_Entrant,
        s.NFirm,
        s.FK_Status_Type,
        ROW_NUMBER() OVER (
          PARTITION BY s.FK_Entrant
          ORDER BY s.Status_Date DESC, s.PrK_Status DESC
        ) AS rn
      FROM dbo.Status s
      WHERE EXISTS (
        SELECT 1
        FROM all_groups ag
        WHERE ag.faculty_id = s.NFirm
      )
    )
    SELECT
      ag.audience_id,
      ag.group_id,
      ag.group_name,
      COUNT(CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN 1 END) AS student_count
    FROM all_groups ag
    LEFT JOIN dbo.Entrant en
      ON en.FK_Group_Stud = ag.group_id
     AND en.NFirm = ag.faculty_id
    LEFT JOIN latest_status ls
      ON ls.FK_Entrant = en.PrK_Entrant
     AND ls.NFirm = en.NFirm
     AND ls.rn = 1
    GROUP BY ag.audience_id, ag.group_id, ag.group_name
    ORDER BY ag.audience_id, ag.group_name
  `).finally(() => logListAudiencesTiming('groups batch SQL', groupsStartedAt, { audienceCount: audienceIds.length }))

  const sourcesStartedAt = performance.now()
  const sourcesPromise = requestOf(executor).query(`
    WITH desired(audience_id) AS (
      SELECT audience_id FROM (VALUES ${desiredValues}) AS ids(audience_id)
    )
    SELECT
      src.id,
      src.audience_id,
      src.source_system,
      src.source_entity,
      src.source_key,
      src.last_sync_at,
      src.sync_hash
    FROM ${MSU_SCHED}.AudienceSource src
    INNER JOIN desired d ON d.audience_id = src.audience_id
    ORDER BY src.audience_id, src.id
  `).finally(() => logListAudiencesTiming('sources batch SQL', sourcesStartedAt, { audienceCount: audienceIds.length }))

  const countsStartedAt = performance.now()
  const countsPromise = requestOf(executor).query(`
    WITH desired(audience_id) AS (
      SELECT audience_id FROM (VALUES ${desiredValues}) AS ids(audience_id)
    ),
    AudienceTree AS (
      SELECT
        desired.audience_id AS root_audience_id,
        desired.audience_id,
        CAST(N',' + CAST(desired.audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
      FROM desired

      UNION ALL

      SELECT
        tree.root_audience_id,
        part.child_audience_id,
        CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
      FROM AudienceTree AS tree
      INNER JOIN ${MSU_SCHED}.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
      WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
    ),
    all_members AS (
      SELECT
        tree.root_audience_id AS audience_id,
        am.student_id
      FROM AudienceTree AS tree
      INNER JOIN ${MSU_SCHED}.AudienceMember am ON am.audience_id = tree.audience_id
    ),
    child_expected_counts AS (
      SELECT
        desired.audience_id,
        SUM(ISNULL(child.expected_count, 0)) AS expected_count,
        COUNT(DISTINCT child.id) AS group_count
      FROM desired
      JOIN ${MSU_SCHED}.AudiencePart AS part
        ON part.parent_audience_id = desired.audience_id
      JOIN ${MSU_SCHED}.Audience AS child
        ON child.id = part.child_audience_id
       AND child.AudienceType = N'group'
       AND ISNULL(child.is_active, 1) = 1
      GROUP BY desired.audience_id
    )
    SELECT
      d.audience_id,
      COUNT(DISTINCT members.student_id) AS member_count,
      MAX(ISNULL(childExpected.expected_count, 0)) AS child_expected_count,
      MAX(ISNULL(childExpected.group_count, 0)) AS child_group_count
    FROM desired d
    LEFT JOIN all_members members ON members.audience_id = d.audience_id
    LEFT JOIN child_expected_counts AS childExpected ON childExpected.audience_id = d.audience_id
    GROUP BY d.audience_id
    OPTION (MAXRECURSION 50)
  `).finally(() => logListAudiencesTiming('counts batch SQL', countsStartedAt, { audienceCount: audienceIds.length }))

  const [groupsResult, sourcesResult, countsResult] = await Promise.all([
    groupsPromise,
    sourcesPromise,
    countsPromise
  ])

  const groupsByAudienceId = new Map<number, AudienceGroupBinding[]>()
  for (const row of groupsResult.recordset || []) {
    const audienceId = Number(row.audience_id)
    const groupId = Number(row.group_id)
    const groupName = String(row.group_name ?? '').trim()
    if (!Number.isFinite(audienceId) || audienceId <= 0 || !Number.isFinite(groupId) || groupId <= 0 || !groupName) continue

    const groups = groupsByAudienceId.get(audienceId) ?? []
    groups.push({
      groupId,
      groupName,
      studentCount: row.student_count == null ? null : Number(row.student_count)
    })
    groupsByAudienceId.set(audienceId, groups)
  }

  const sourcesByAudienceId = new Map<number, AudienceSourceSummary[]>()
  for (const row of sourcesResult.recordset || []) {
    const audienceId = Number(row.audience_id)
    if (!Number.isFinite(audienceId) || audienceId <= 0) continue

    const sources = sourcesByAudienceId.get(audienceId) ?? []
    sources.push({
      id: Number(row.id),
      audienceId,
      sourceSystem: String(row.source_system ?? '').trim(),
      sourceEntity: String(row.source_entity ?? '').trim(),
      sourceKey: String(row.source_key ?? '').trim(),
      lastSyncAt: toIsoDateTime(row.last_sync_at),
      syncHash: typeof row.sync_hash === 'string' && row.sync_hash.trim() ? row.sync_hash.trim() : null
    })
    sourcesByAudienceId.set(audienceId, sources)
  }

  const memberCountByAudienceId = new Map<number, number>()
  const childExpectedCountByAudienceId = new Map<number, number>()
  const childGroupCountByAudienceId = new Map<number, number>()
  for (const row of countsResult.recordset || []) {
    const audienceId = Number(row.audience_id)
    const memberCount = Number(row.member_count)
    if (!Number.isFinite(audienceId) || audienceId <= 0) continue
    memberCountByAudienceId.set(audienceId, Number.isFinite(memberCount) ? memberCount : 0)
    childExpectedCountByAudienceId.set(audienceId, Math.max(0, Number(row.child_expected_count) || 0))
    childGroupCountByAudienceId.set(audienceId, Math.max(0, Number(row.child_group_count) || 0))
  }

  const items = rows.map((row: any) => mapAudienceSummaryFromBatch(
    row,
    groupsByAudienceId,
    sourcesByAudienceId,
    memberCountByAudienceId,
    new Map(),
    childExpectedCountByAudienceId,
    childGroupCountByAudienceId
  ))
  logListAudiencesTiming('total', totalStartedAt, {
    rows: rows.length,
    result: items.length,
    groups: groupsResult.recordset?.length ?? 0,
    sources: sourcesResult.recordset?.length ?? 0,
    counts: countsResult.recordset?.length ?? 0
  })

  return items
}

async function validateAudienceParts(executor: DbExecutor, audienceId: number | null, partAudienceIds: number[]): Promise<void> {
  const requestedIds = (partAudienceIds ?? [])
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0)
  const safePartAudienceIds = parseNumericArray(partAudienceIds)
  if (!safePartAudienceIds.length) return

  if (audienceId != null) {
    const parentResult = await requestOf(executor)
      .input('audience_id', sql.Int, audienceId)
      .query(`SELECT TOP 1 id FROM ${MSU_SCHED}.Audience WHERE id = @audience_id`)
    if (!parentResult.recordset?.length) {
      throw new AudienceValidationError(`Родительский состав ID ${audienceId} не найден`)
    }
  }

  const children = await requestOf(executor)
    .query(`
      WITH desired(id) AS (
        SELECT id FROM (VALUES ${numericValuesSql(safePartAudienceIds)}) AS v(id)
      )
      SELECT
        desired.id,
        audience.[AudienceType] AS audience_type,
        ISNULL(audience.is_active, 1) AS is_active
      FROM desired
      LEFT JOIN ${MSU_SCHED}.Audience AS audience ON audience.id = desired.id
    `)

  const validationError = validateAudiencePartSelection({
    parentAudienceId: audienceId,
    requestedChildIds: requestedIds,
    children: (children.recordset ?? []).map((row: any) => ({
      id: Number(row.id),
      type: row.audience_type == null ? null : String(row.audience_type),
      isActive: Boolean(row.is_active)
    }))
  })
  if (validationError) throw new AudienceValidationError(validationError)
}

async function replaceAudienceMembers(
  executor: DbExecutor,
  audienceId: number,
  memberIds: number[],
  membershipType: string,
  sourceGroupMemberIds?: number[],
  individualMemberIds?: number[]
): Promise<void> {
  await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`DELETE FROM ${MSU_SCHED}.AudienceMember WHERE audience_id = @audience_id`)

  const sourceGroupMemberIdSet = sourceGroupMemberIds ? new Set(sourceGroupMemberIds) : null
  const individualMemberIdSet = individualMemberIds ? new Set(individualMemberIds) : null
  for (const studentId of memberIds) {
    const includedThroughGroup = sourceGroupMemberIdSet?.has(studentId) ?? false
    const includedIndividually = individualMemberIdSet?.has(studentId) ?? false
    const resolvedMembershipType = resolveAudienceMembershipType({
      defaultMembershipType: membershipType,
      includedThroughGroup,
      includedIndividually,
      sourceGroupMembershipProvided: sourceGroupMemberIdSet != null
    })
    await requestOf(executor)
      .input('audience_id', sql.Int, audienceId)
      .input('student_id', sql.Int, studentId)
      .input('membership_type', sql.NVarChar(30), resolvedMembershipType)
      .query(`
        INSERT INTO ${MSU_SCHED}.AudienceMember (audience_id, student_id, membership_type)
        VALUES (@audience_id, @student_id, @membership_type)
      `)
  }
}

async function replaceAudienceParts(executor: DbExecutor, audienceId: number, partAudienceIds: number[]): Promise<void> {
  await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`DELETE FROM ${MSU_SCHED}.AudiencePart WHERE parent_audience_id = @audience_id`)

  for (let index = 0; index < partAudienceIds.length; index += 1) {
    await requestOf(executor)
      .input('parent_audience_id', sql.Int, audienceId)
      .input('child_audience_id', sql.Int, partAudienceIds[index])
      .input('part_role', sql.NVarChar(30), 'member')
      .input('sort_order', sql.Int, index)
      .query(`
        INSERT INTO ${MSU_SCHED}.AudiencePart (parent_audience_id, child_audience_id, part_role, sort_order)
        VALUES (@parent_audience_id, @child_audience_id, @part_role, @sort_order)
      `)
  }
}

async function replaceAudienceSources(
  executor: DbExecutor,
  audienceId: number,
  input: AudienceUpsertInput,
  resolvedSourceSystem: string | null,
  resolvedExternalId: string | null
): Promise<void> {
  await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`DELETE FROM ${MSU_SCHED}.AudienceSource WHERE audience_id = @audience_id`)

  const sourceGroupIds = parseNumericArray([
    ...(input.sourceGroupIds ?? []),
    input.sourceGroupId ?? input.baseGroupId ?? 0
  ])
  if (sourceGroupIds.length > 0) {
    for (const sourceGroupId of sourceGroupIds) {
      await requestOf(executor)
        .input('audience_id', sql.Int, audienceId)
        // AudienceSource describes provenance, not Audience identity. A manual
        // local group may therefore have a NewStud source without becoming a
        // canonical newstud Audience.
        .input('source_system', sql.NVarChar(40), 'newstud')
        .input('source_entity', sql.NVarChar(40), 'group')
        .input('source_key', sql.NVarChar(120), String(sourceGroupId))
        .query(`
          INSERT INTO ${MSU_SCHED}.AudienceSource (audience_id, source_system, source_entity, source_key, last_sync_at)
          VALUES (@audience_id, @source_system, @source_entity, @source_key, SYSUTCDATETIME())
        `)
    }
    return
  }

  if (resolvedSourceSystem && resolvedExternalId) {
    await requestOf(executor)
      .input('audience_id', sql.Int, audienceId)
      .input('source_system', sql.NVarChar(40), resolvedSourceSystem)
      .input('source_entity', sql.NVarChar(40), 'audience')
      .input('source_key', sql.NVarChar(120), resolvedExternalId)
      .query(`
        INSERT INTO ${MSU_SCHED}.AudienceSource (audience_id, source_system, source_entity, source_key, last_sync_at)
        VALUES (@audience_id, @source_system, @source_entity, @source_key, SYSUTCDATETIME())
      `)
  }
}

async function listAudiencesFromExecutor(
  executor: DbExecutor,
  args?: {
    facultyId?: number | null
    type?: AudienceType | 'all' | null
    query?: string | null
  }
): Promise<AudienceSummary[]> {
  const filters: string[] = []
  const facultyId = Number(args?.facultyId)
  const type = args?.type
  const query = String(args?.query ?? '').trim()

  const items = await getAudienceSummaryRows(
    executor,
    (() => {
      if (Number.isFinite(facultyId) && facultyId > 0) filters.push('(a.faculty_id = @faculty_id OR a.faculty_id IS NULL)')
      if (type && type !== 'all' && isAudienceType(type)) filters.push('a.[AudienceType] = @audience_type')
      if (query) {
        filters.push(`(
          a.[Name] LIKE N'%' + @query + N'%'
          OR a.[ShortName] LIKE N'%' + @query + N'%'
          OR a.[Code] LIKE N'%' + @query + N'%'
          OR EXISTS (
            SELECT 1
            FROM ${MSU_SCHED}.AudienceSource src
            WHERE src.audience_id = a.id
              AND src.source_key LIKE N'%' + @query + N'%'
          )
        )`)
      }
      return filters.length ? `WHERE ${filters.join(' AND ')}` : ''
    })(),
    (request) => {
      if (Number.isFinite(facultyId) && facultyId > 0) request.input('faculty_id', sql.Int, facultyId)
      if (type && type !== 'all' && isAudienceType(type)) request.input('audience_type', sql.NVarChar(20), type)
      if (query) request.input('query', sql.NVarChar(200), query)
    }
  )

  return items
}

async function getAudienceByIdFromExecutor(executor: DbExecutor, audienceId: number): Promise<AudienceDetail | null> {
  const result = await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`
      SELECT TOP 1
        a.id,
        a.[Name] AS name,
        a.[ShortName] AS short_name,
        a.[Code] AS code,
        a.[AudienceType] AS audience_type,
        a.faculty_id,
        a.course_no,
        a.education_form_id,
        education_form.[name] AS education_form_name,
        a.education_level_id,
        education_level.[name] AS education_level_name,
        (SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.group_id) END FROM ${MSU_SCHED}.AudienceGroup AS link WHERE link.audience_id = a.id) AS base_group_id,
        a.expected_count,
        a.scope_type,
        a.timetable_id,
        (
          SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.plan_id) END
          FROM ${MSU_SCHED}.AudiencePlan AS link
          WHERE link.audience_id = a.id
        ) AS educplan_id,
        (
          SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.subplan_id) END
          FROM ${MSU_SCHED}.AudienceSubplan AS link
          WHERE link.audience_id = a.id
        ) AS subplan_id,
        STUFF((
          SELECT N',' + CAST(link.subplan_id AS NVARCHAR(20))
          FROM ${MSU_SCHED}.AudienceSubplan AS link
          WHERE link.audience_id = a.id
          ORDER BY link.subplan_id
          FOR XML PATH(N''), TYPE
        ).value(N'.', N'NVARCHAR(MAX)'), 1, 1, N'') AS subplan_ids,
        a.subject_id,
        a.num_term,
        a.year_enter,
        a.parent_audience_id,
        a.source_system,
        a.external_id,
        a.is_active,
        a.valid_from,
        a.valid_to,
        a.[Comment] AS comment,
        a.created_at,
        a.updated_at
      FROM ${MSU_SCHED}.Audience a
      LEFT JOIN ${MSU_SCHED}.Educ_Form AS education_form
        ON education_form.id = a.education_form_id
      LEFT JOIN ${MSU_SCHED}.Educ_Level AS education_level
        ON education_level.id = a.education_level_id
      WHERE a.id = @audience_id
    `)

  const row = result.recordset?.[0]
  if (!row) return null

  const summary = await mapAudienceSummary(executor, row)

  const membersResult = await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`
      DECLARE @validation_time datetime2(7) = SYSUTCDATETIME();
      SELECT
        am.id,
        am.audience_id,
        am.student_id,
        am.membership_type,
        am.valid_from,
        am.valid_to,
        CASE WHEN (am.valid_from IS NULL OR am.valid_from <= @validation_time)
               AND (am.valid_to IS NULL OR am.valid_to >= @validation_time)
          THEN 1 ELSE 0 END AS is_current,
        am.created_at,
        am.updated_at,
        en.Studies_Num AS studies_num,
        NULLIF(LTRIM(RTRIM(CONCAT(
          LTRIM(RTRIM(p.Family)), N' ',
          LTRIM(RTRIM(p.First_Name)), N' ',
          LTRIM(RTRIM(COALESCE(p.Second_Name, N'')))
        ))), N'') AS full_name,
        gs.PrK_Group_Stud AS group_id,
        gs.Group_Name AS group_name
      FROM ${MSU_SCHED}.AudienceMember am
      LEFT JOIN dbo.Entrant en ON en.PrK_Entrant = am.student_id
      LEFT JOIN dbo.Person p ON p.PrK_Person = en.FK_Person
      LEFT JOIN dbo.Group_Stud gs ON gs.PrK_Group_Stud = en.FK_Group_Stud AND gs.Owner = en.Owner_Group AND gs.Nfirm = en.NFirm
      WHERE am.audience_id = @audience_id
      ORDER BY am.id
    `)

  const partsResult = await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`
      SELECT
        ap.id,
        ap.parent_audience_id,
        ap.child_audience_id,
        ap.part_role,
        ap.sort_order,
        ap.created_at,
        child.[Name] AS child_name,
        child.[AudienceType] AS child_type
      FROM ${MSU_SCHED}.AudiencePart ap
      JOIN ${MSU_SCHED}.Audience child ON child.id = ap.child_audience_id
      WHERE ap.parent_audience_id = @audience_id
      ORDER BY COALESCE(ap.sort_order, 2147483647), ap.id
    `)

  const members: AudienceMemberSummary[] = (membersResult.recordset || []).map((row: any) => {
    const studentLabel = buildStudentLabel(row)
    return {
      id: Number(row.id),
      audienceId: Number(row.audience_id),
      studentId: Number(row.student_id),
      entrantId: Number(row.student_id),
      label: studentLabel.label,
      studiesNum: studentLabel.studiesNum,
      fullName: studentLabel.fullName,
      membershipType: typeof row.membership_type === 'string' && row.membership_type.trim() ? row.membership_type.trim() : null,
      validFrom: toIsoDateTime(row.valid_from),
      validTo: toIsoDateTime(row.valid_to),
      createdAt: toIsoDateTime(row.created_at),
      updatedAt: toIsoDateTime(row.updated_at),
      sourceGroupId: row.group_id == null ? null : Number(row.group_id),
      sourceGroupName: typeof row.group_name === 'string' && row.group_name.trim() ? row.group_name.trim() : null,
      isManual: String(row.membership_type ?? '').trim().toLowerCase() !== 'source_group',
      isCurrent: Number(row.is_current) === 1
    }
  })

  const parts: AudiencePartSummary[] = (partsResult.recordset || []).map((row: any) => ({
    id: Number(row.id),
    parentAudienceId: Number(row.parent_audience_id),
    childAudienceId: Number(row.child_audience_id),
    childAudienceName: String(row.child_name ?? '').trim(),
    childAudienceType: normalizeAudienceType(row.child_type),
    partRole: typeof row.part_role === 'string' && row.part_role.trim() ? row.part_role.trim() : null,
    sortOrder: row.sort_order == null ? null : Number(row.sort_order),
    createdAt: toIsoDateTime(row.created_at)
  }))

  const educationContext = await deriveAudienceEducationContextFromExecutor(executor, audienceId)

  return {
    ...summary,
    members,
    parts,
    educationContext
  }
}

function buildPassiveChecks(audience: AudienceSummary): Omit<AudienceCheckSummary, 'id' | 'createdAt' | 'seriesId' | 'audienceId'>[] {
  const checks: Omit<AudienceCheckSummary, 'id' | 'createdAt' | 'seriesId' | 'audienceId'>[] = []

  if (!audience.isActive) {
    checks.push({
      checkType: 'audience_inactive',
      severity: 'warning',
      message: 'Состав помечен как неактивный',
      detailsJson: null
    })
  }

  if ((audience.effectiveMemberCount ?? 0) <= 0) {
    checks.push({
      checkType: 'audience_empty',
      severity: 'warning',
      message: 'Контингент не распределён; вместимость аудитории не может быть проверена',
      detailsJson: null
    })
  }

  if ((audience.type === 'stream' || audience.type === 'virtual') && !audience.groups.length && (audience.effectiveMemberCount ?? 0) <= 0) {
    checks.push({
      checkType: 'audience_without_parts',
      severity: 'warning',
      message: 'Состав не содержит дочерних составов, студентов или ожидаемой численности',
      detailsJson: null
    })
  }

  return checks
}

export async function searchSourceGroups(args: {
  facultyId: number
  query?: string | null
  limit?: number
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
}): Promise<SourceGroupSummary[]> {
  const facultyId = Number(args.facultyId)
  if (!Number.isFinite(facultyId) || facultyId <= 0) return []

  const limit = Number.isFinite(Number(args.limit)) && Number(args.limit) > 0 ? Math.min(100, Number(args.limit)) : 50
  const query = String(args.query ?? '').trim()
  const planId = normalizeOptionalId(args.planId)
  const subPlanId = normalizeOptionalId(args.subPlanId)
  const yearEnter = normalizeOptionalId(args.yearEnter)
  const pool = await getDbPool()
  const result = await pool.request()
    .input('Nfirm', sql.Int, facultyId)
    .input('Limit', sql.Int, limit)
    .input('Query', sql.NVarChar(120), query || null)
    .input('Plan_ID', sql.Int, planId)
    .input('Sub_Plan_ID', sql.Int, subPlanId)
    .input('Year_Enter', sql.Int, yearEnter)
    .query(`
      WITH latest_status AS (
        SELECT
          s.FK_Entrant,
          s.NFirm,
          s.FK_Status_Type,
          ROW_NUMBER() OVER (
            PARTITION BY s.FK_Entrant
            ORDER BY s.Status_Date DESC, s.PrK_Status DESC
          ) AS rn
        FROM dbo.Status s
        WHERE s.NFirm = @Nfirm
      )
      SELECT TOP (@Limit)
        gs.PrK_Group_Stud AS group_id,
        gs.Group_Name AS group_name,
        py.Year_Enter AS year_enter,
        py.FK_Plan AS plan_id,
        ep.Name_Plan AS plan_name,
        gs.FK_Sub_Plan AS sub_plan_id,
        sp.Sub_Plan_Name AS sub_plan_name,
        COUNT(CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN 1 END) AS student_count
      FROM dbo.Group_Stud gs
      LEFT JOIN dbo.Plan_Year_Enter py ON py.PrK_Plan_Year = gs.FK_Plan_Year AND py.Nfirm = gs.Nfirm
      LEFT JOIN dbo.Educ_Plan ep ON ep.PrK_Plan = py.FK_Plan AND ep.Nfirm = py.Nfirm
      LEFT JOIN dbo.Sub_Plan sp ON sp.PrK_Sub_Plan = gs.FK_Sub_Plan AND sp.Nfirm = gs.Nfirm
      LEFT JOIN dbo.Entrant en ON en.FK_Group_Stud = gs.PrK_Group_Stud AND en.Owner_Group = gs.Owner AND en.NFirm = gs.Nfirm
      LEFT JOIN latest_status ls ON ls.FK_Entrant = en.PrK_Entrant AND ls.rn = 1
      WHERE gs.Nfirm = @Nfirm
        AND (@Plan_ID IS NULL OR py.FK_Plan = @Plan_ID)
        AND (@Sub_Plan_ID IS NULL OR gs.FK_Sub_Plan = @Sub_Plan_ID)
        AND (@Year_Enter IS NULL OR py.Year_Enter = @Year_Enter)
        AND (
          @Query IS NULL
          OR gs.Group_Name LIKE N'%' + @Query + N'%'
          OR sp.Sub_Plan_Name LIKE N'%' + @Query + N'%'
          OR ep.Name_Plan LIKE N'%' + @Query + N'%'
        )
      GROUP BY gs.PrK_Group_Stud, gs.Group_Name, py.Year_Enter, py.FK_Plan, ep.Name_Plan, gs.FK_Sub_Plan, sp.Sub_Plan_Name
      HAVING COUNT(CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN 1 END) > 0
      ORDER BY gs.Group_Name
    `)

  return (result.recordset || []).map((row: any) => ({
    groupId: Number(row.group_id),
    groupName: String(row.group_name ?? '').trim(),
    facultyId,
    yearEnter: row.year_enter == null ? null : Number(row.year_enter),
    planId: row.plan_id == null ? null : Number(row.plan_id),
    planName: typeof row.plan_name === 'string' && row.plan_name.trim() ? row.plan_name.trim() : null,
    subPlanId: row.sub_plan_id == null ? null : Number(row.sub_plan_id),
    subPlanName: typeof row.sub_plan_name === 'string' && row.sub_plan_name.trim() ? row.sub_plan_name.trim() : null,
    studentCount: row.student_count == null ? null : Number(row.student_count)
  }))
}

export async function getAvailableGroupsForAudience(args: {
  facultyId: number
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}): Promise<SourceGroupSummary[]> {
  const facultyId = Number(args.facultyId)
  const planId = Number(args.planId)
  const subPlanId = Number(args.subPlanId)
  const yearEnter = Number(args.yearEnter)

  if (
    !Number.isFinite(facultyId) ||
    facultyId <= 0 ||
    !Number.isFinite(planId) ||
    planId <= 0 ||
    !Number.isFinite(subPlanId) ||
    subPlanId <= 0 ||
    !Number.isFinite(yearEnter) ||
    yearEnter <= 0
  ) {
    return []
  }

  const groupsResult = await getStudentGroupsForSubplan({
    facultyId,
    planId,
    subPlanId,
    yearEnter,
    onlyActive: true
  })

  if (!groupsResult.success || !Array.isArray(groupsResult.groups)) return []

  return groupsResult.groups
    .map((group) => ({
      groupId: Number(group.Group_ID),
      groupName: String(group.Group_Name ?? '').trim(),
      facultyId,
      yearEnter: group.Year_Enter ?? null,
      planId: group.Plan_ID ?? null,
      planName: group.Plan_Name ?? null,
      subPlanId: group.Sub_Plan_ID ?? null,
      subPlanName: group.Sub_Plan_Name ?? null,
      subPlanNum: group.Sub_Plan_Num ?? null,
      studentCount: group.Active_Students ?? null,
      specialityName: group.Speciality_Name ?? null,
      specialityCount: group.Speciality_Count ?? null,
      specializationName: group.Specialization_Name ?? null,
      specializationCount: group.Specialization_Count ?? null,
      sourceLabel: group.Source_Label ?? null
    }))
    .filter((group) => Number.isFinite(group.groupId) && group.groupId > 0 && group.groupName)
    .sort((left, right) => {
      const nameDelta = left.groupName.localeCompare(right.groupName, 'ru')
      if (nameDelta !== 0) return nameDelta
      return (right.studentCount ?? 0) - (left.studentCount ?? 0)
    })
}

export async function searchSourceGroupsForSeries(args: {
  facultyId: number
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}): Promise<SourceGroupSummary[]> {
  return getAvailableGroupsForAudience(args)
}

export async function getIndividualStudentsForAudience(args: {
  facultyId: number
  planId?: number | null
  yearEnter?: number | null
}): Promise<SourceStudentSummary[]> {
  const facultyId = Number(args.facultyId)
  const planId = Number(args.planId)
  const yearEnter = normalizeOptionalId(args.yearEnter)

  if (
    !Number.isFinite(facultyId) ||
    facultyId <= 0 ||
    !Number.isFinite(planId) ||
    planId <= 0
  ) {
    return []
  }

  const pool = await getDbPool()
  const result = await pool.request()
    .input('p_nfirm', sql.Int, facultyId)
    .input('p_plan_id', sql.Int, planId)
    .input('p_year_enter', sql.Int, yearEnter)
    .query(getFetchIndividualStudentsForAudienceSql())

  return (result.recordset || []).map((row: any) => {
    const studentLabel = buildStudentLabel(row)
    return {
      studentId: Number(row.student_id),
      entrantId: Number(row.student_id),
      label: studentLabel.label,
      studiesNum: studentLabel.studiesNum,
      fullName: studentLabel.fullName,
      groupId: row.group_id == null ? 0 : Number(row.group_id),
      groupName: String(row.group_name ?? '').trim(),
      personalSubPlanId: row.personal_sub_plan_id == null ? null : Number(row.personal_sub_plan_id),
      personalPlanId: row.personal_plan_id == null ? null : Number(row.personal_plan_id),
      personalSubPlanNum: row.personal_sub_plan_num == null ? null : Number(row.personal_sub_plan_num),
      personalSubPlanName: String(row.personal_sub_plan_name ?? '').trim() || null,
      memberSource: 'individual'
    }
  })
}

export async function searchStudentsForSeriesContext(args: {
  facultyId: number
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}): Promise<SourceStudentSummary[]> {
  return getIndividualStudentsForAudience({
    facultyId: args.facultyId,
    planId: args.planId,
    yearEnter: args.yearEnter
  })
}

export async function getSourceGroupStudents(args: {
  facultyId: number
  groupId: number
}): Promise<SourceStudentSummary[]> {
  return getSourceGroupsStudents({
    facultyId: args.facultyId,
    groupIds: [args.groupId]
  })
}

export async function getSourceGroupsStudents(args: {
  facultyId: number
  groupIds: number[]
}): Promise<SourceStudentSummary[]> {
  const facultyId = Number(args.facultyId)
  const groupIds = parseNumericArray(args.groupIds)
  if (!Number.isFinite(facultyId) || facultyId <= 0 || groupIds.length === 0) return []
  const groupValuesSql = numericValuesSql(groupIds)

  const pool = await getDbPool()
  const result = await pool.request()
    .input('Nfirm', sql.Int, facultyId)
    .query(`
      WITH requested_groups(group_id) AS (
        SELECT group_id
        FROM (VALUES ${groupValuesSql}) AS requested(group_id)
      ),
      latest_status AS (
        SELECT
          s.FK_Entrant,
          s.NFirm,
          s.FK_Status_Type,
          ROW_NUMBER() OVER (
            PARTITION BY s.FK_Entrant
            ORDER BY s.Status_Date DESC, s.PrK_Status DESC
          ) AS rn
        FROM dbo.Status s
        WHERE s.NFirm = @Nfirm
      )
      SELECT
        en.PrK_Entrant AS student_id,
        en.Studies_Num AS studies_num,
        NULLIF(LTRIM(RTRIM(CONCAT(
          LTRIM(RTRIM(p.Family)), N' ',
          LTRIM(RTRIM(p.First_Name)), N' ',
          LTRIM(RTRIM(COALESCE(p.Second_Name, N'')))
        ))), N'') AS full_name,
        gs.PrK_Group_Stud AS group_id,
        gs.Group_Name AS group_name
      FROM dbo.Entrant en
      JOIN dbo.Person p ON p.PrK_Person = en.FK_Person
      JOIN dbo.Group_Stud gs ON gs.PrK_Group_Stud = en.FK_Group_Stud AND gs.Owner = en.Owner_Group AND gs.Nfirm = en.NFirm
      LEFT JOIN latest_status ls ON ls.FK_Entrant = en.PrK_Entrant AND ls.rn = 1
      INNER JOIN requested_groups requested ON requested.group_id = gs.PrK_Group_Stud
      WHERE en.NFirm = @Nfirm
        AND (ls.FK_Status_Type IN (1,2,3,4,5,9) OR ls.FK_Status_Type IS NULL)
      ORDER BY gs.PrK_Group_Stud, en.PrK_Entrant
    `)

  return (result.recordset || []).map((row: any) => {
    const studentLabel = buildStudentLabel(row)
    return {
      studentId: Number(row.student_id),
      entrantId: Number(row.student_id),
      label: studentLabel.label,
      studiesNum: studentLabel.studiesNum,
      fullName: studentLabel.fullName,
      groupId: Number(row.group_id),
      groupName: String(row.group_name ?? '').trim()
    }
  })
}

export async function searchEligibleStudentsForAudienceSource(args: {
  facultyId: number
  query?: string | null
  groupId?: number | null
  limit?: number | null
}): Promise<SourceStudentSummary[]> {
  const facultyId = Number(args.facultyId)
  if (!Number.isFinite(facultyId) || facultyId <= 0) return []

  const groupId = normalizeOptionalId(args.groupId)
  const query = String(args.query ?? '').trim()
  const limit = Number.isFinite(Number(args.limit)) && Number(args.limit) > 0 ? Math.min(200, Number(args.limit)) : 100

  const pool = await getDbPool()
  const result = await pool.request()
    .input('Nfirm', sql.Int, facultyId)
    .input('Group_ID', sql.Int, groupId)
    .input('Query', sql.NVarChar(160), query || null)
    .input('Limit', sql.Int, limit)
    .query(`
      WITH latest_status AS (
        SELECT
          s.FK_Entrant,
          s.NFirm,
          s.FK_Status_Type,
          ROW_NUMBER() OVER (
            PARTITION BY s.FK_Entrant
            ORDER BY s.Status_Date DESC, s.PrK_Status DESC
          ) AS rn
        FROM dbo.Status s
        WHERE s.NFirm = @Nfirm
      )
      SELECT TOP (@Limit)
        en.PrK_Entrant AS student_id,
        en.Studies_Num AS studies_num,
        NULLIF(LTRIM(RTRIM(CONCAT(
          LTRIM(RTRIM(p.Family)), N' ',
          LTRIM(RTRIM(p.First_Name)), N' ',
          LTRIM(RTRIM(COALESCE(p.Second_Name, N'')))
        ))), N'') AS full_name,
        gs.PrK_Group_Stud AS group_id,
        gs.Group_Name AS group_name
      FROM dbo.Entrant en
      JOIN dbo.Person p ON p.PrK_Person = en.FK_Person
      JOIN dbo.Group_Stud gs ON gs.PrK_Group_Stud = en.FK_Group_Stud AND gs.Owner = en.Owner_Group AND gs.Nfirm = en.NFirm
      LEFT JOIN latest_status ls ON ls.FK_Entrant = en.PrK_Entrant AND ls.rn = 1
      WHERE en.NFirm = @Nfirm
        AND (@Group_ID IS NULL OR gs.PrK_Group_Stud = @Group_ID)
        AND (ls.FK_Status_Type IN (1,2,3,4,5,9) OR ls.FK_Status_Type IS NULL)
        AND (
          @Query IS NULL
          OR p.Family LIKE N'%' + @Query + N'%'
          OR p.First_Name LIKE N'%' + @Query + N'%'
          OR p.Second_Name LIKE N'%' + @Query + N'%'
          OR en.Studies_Num LIKE N'%' + @Query + N'%'
          OR gs.Group_Name LIKE N'%' + @Query + N'%'
        )
      ORDER BY p.Family, p.First_Name, p.Second_Name, en.PrK_Entrant
    `)

  return (result.recordset || []).map((row: any) => {
    const studentLabel = buildStudentLabel(row)
    return {
      studentId: Number(row.student_id),
      entrantId: Number(row.student_id),
      label: studentLabel.label,
      studiesNum: studentLabel.studiesNum,
      fullName: studentLabel.fullName,
      groupId: Number(row.group_id),
      groupName: String(row.group_name ?? '').trim()
    }
  })
}

export async function listAudiences(args?: {
  facultyId?: number | null
  type?: AudienceType | 'all' | null
  query?: string | null
}): Promise<AudienceSummary[]> {
  if (!(await hasAudienceTables())) return []
  const pool = await getDbPool()
  return listAudiencesFromExecutor(pool, args)
}

export async function listAudienceRegistry(args: {
  facultyId: number
  timetableId?: number | 'all' | 'unbound' | null
  yearEnter?: number | 'all' | 'unbound' | null
  query?: string | null
  educationLevelId?: number | null
  educationFormId?: number | null
  educPlanId?: number | null
  subPlanId?: number | null
  course?: number | null
  numTerm?: number | null
  type?: AudienceType | 'all' | null
  status?: 'all' | 'used' | 'unused' | 'empty' | null
  limit?: number | null
  offset?: number | null
}): Promise<AudienceRegistryPage> {
  const limit = Math.min(100, Math.max(1, Number(args.limit) || 50))
  const offset = Math.max(0, Number(args.offset) || 0)
  if (!(await hasAudienceTables())) return { items: [], totalCount: 0, limit, offset }

  const facultyId = normalizeOptionalId(args.facultyId)
  if (!facultyId) return { items: [], totalCount: 0, limit, offset }

  const query = String(args.query ?? '').trim().toLocaleLowerCase('ru')
  const timetableId = args.timetableId ?? 'all'
  const yearEnter = args.yearEnter ?? 'all'
  const educationLevelId = normalizeOptionalId(args.educationLevelId)
  const educationFormId = normalizeOptionalId(args.educationFormId)
  const educPlanId = normalizeOptionalId(args.educPlanId)
  const subPlanId = normalizeOptionalId(args.subPlanId)
  const course = normalizeOptionalId(args.course)
  const numTerm = normalizeOptionalId(args.numTerm)
  const status = args.status ?? 'all'
  const type = args.type ?? 'all'
  const pool = await getDbPool()
  const request = pool.request()
    .input('faculty_id', sql.Int, facultyId)
  if (timetableId !== 'all' && timetableId !== 'unbound' && timetableId != null) request.input('timetable_id', sql.Int, Number(timetableId))
  if (yearEnter !== 'all' && yearEnter !== 'unbound' && yearEnter != null) request.input('year_enter', sql.Int, Number(yearEnter))
  if (query) request.input('query', sql.NVarChar(200), `%${query}%`)
  if (educationLevelId) request.input('education_level_id', sql.Int, educationLevelId)
  if (educationFormId) request.input('education_form_id', sql.Int, educationFormId)
  if (educPlanId) request.input('educplan_id', sql.Int, educPlanId)
  if (subPlanId) request.input('subplan_id', sql.Int, subPlanId)
  if (course) request.input('course_no', sql.Int, course)
  if (numTerm) request.input('num_term', sql.Int, numTerm)
  request.input('limit', sql.Int, limit)
  request.input('offset', sql.Int, offset)

  const result = await request.query(`
      WITH AudienceTree AS (
        SELECT
          audience.id AS root_audience_id,
          audience.id AS audience_id,
          CAST(N',' + CAST(audience.id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
        FROM ${MSU_SCHED}.Audience AS audience

        UNION ALL

        SELECT
          tree.root_audience_id,
          part.child_audience_id,
          CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
        FROM AudienceTree AS tree
        INNER JOIN ${MSU_SCHED}.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
        WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
      ),
      all_members AS (
        SELECT tree.root_audience_id AS audience_id, member.student_id
        FROM AudienceTree AS tree
        INNER JOIN ${MSU_SCHED}.AudienceMember AS member ON member.audience_id = tree.audience_id
      ),
      member_counts AS (
        SELECT audience_id, COUNT(DISTINCT student_id) AS member_count
        FROM all_members
        GROUP BY audience_id
      ),
      child_group_summaries AS (
        SELECT
          part.parent_audience_id AS audience_id,
          COUNT(DISTINCT child.id) AS group_count,
          SUM(ISNULL(child.expected_count, 0)) AS expected_count
        FROM ${MSU_SCHED}.AudiencePart AS part
        INNER JOIN ${MSU_SCHED}.Audience AS child
          ON child.id = part.child_audience_id
         AND child.AudienceType = N'group'
         AND ISNULL(child.is_active, 1) = 1
        GROUP BY part.parent_audience_id
      ),
      group_counts AS (
        SELECT audience_id, COUNT(DISTINCT group_id) AS group_count
        FROM ${MSU_SCHED}.AudienceGroup
        GROUP BY audience_id
      ),
      plan_counts AS (
        SELECT audience_id, COUNT(DISTINCT plan_id) AS plan_count
        FROM ${MSU_SCHED}.AudiencePlan
        GROUP BY audience_id
      ),
      subplan_counts AS (
        SELECT audience_id, COUNT(DISTINCT subplan_id) AS subplan_count
        FROM ${MSU_SCHED}.AudienceSubplan
        GROUP BY audience_id
      ),
      raw_series_usage AS (
        SELECT xsa.audience_id, xsa.series_id
        FROM ${SERIES_AUDIENCE_TABLE} xsa
        UNION
        SELECT plan_load.audience_id, plan_load.series_id
        FROM ${MSU_SCHED}.x_Series_PlanLoad plan_load
        WHERE plan_load.audience_id IS NOT NULL
      ),
      series_usage AS (
        SELECT COALESCE(audience.parent_audience_id, rawUsage.audience_id) AS audience_id, rawUsage.series_id
        FROM raw_series_usage AS rawUsage
        INNER JOIN ${MSU_SCHED}.Audience AS audience ON audience.id = rawUsage.audience_id
      ),
      series_counts AS (
        SELECT usage_row.audience_id, COUNT(DISTINCT usage_row.series_id) AS usage_count
        FROM series_usage usage_row
        GROUP BY usage_row.audience_id
      )
      SELECT
        a.id,
        a.[Name] AS name,
        a.[ShortName] AS short_name,
        a.[Code] AS code,
        a.[AudienceType] AS audience_type,
        a.faculty_id,
        a.course_no,
        effective_context.education_form_id,
        education_form.[name] AS education_form_name,
        effective_context.education_level_id,
        education_level.[name] AS education_level_name,
        (SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.group_id) END FROM ${MSU_SCHED}.AudienceGroup AS link WHERE link.audience_id = a.id) AS base_group_id,
        a.expected_count,
        a.scope_type,
        a.timetable_id,
        (
          SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.plan_id) END
          FROM ${MSU_SCHED}.AudiencePlan AS link
          WHERE link.audience_id = a.id
        ) AS educplan_id,
        (
          SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.subplan_id) END
          FROM ${MSU_SCHED}.AudienceSubplan AS link
          WHERE link.audience_id = a.id
        ) AS subplan_id,
        STUFF((
          SELECT N',' + CAST(link.subplan_id AS NVARCHAR(20))
          FROM ${MSU_SCHED}.AudienceSubplan AS link
          WHERE link.audience_id = a.id
          ORDER BY link.subplan_id
          FOR XML PATH(N''), TYPE
        ).value(N'.', N'NVARCHAR(MAX)'), 1, 1, N'') AS subplan_ids,
        a.subject_id,
        a.num_term,
        a.year_enter,
        a.parent_audience_id,
        a.source_system,
        a.external_id,
        a.is_active,
        a.valid_from,
        a.valid_to,
        a.[Comment] AS comment,
        a.created_at,
        a.updated_at,
        COALESCE(mc.member_count, 0) AS actual_member_count,
        COALESCE(childSummary.expected_count, 0) AS child_expected_count,
        CASE
          WHEN a.AudienceType = N'stream' AND COALESCE(childSummary.group_count, 0) > 0
            THEN childSummary.group_count
          ELSE COALESCE(gc.group_count, 0)
        END AS group_count,
        COALESCE(pc.plan_count, 0) AS plan_count,
        COALESCE(spc.subplan_count, 0) AS subplan_count,
        COALESCE(sc.usage_count, 0) AS usage_count,
        COUNT(*) OVER() AS total_count
      FROM ${MSU_SCHED}.Audience a
      LEFT JOIN member_counts mc ON mc.audience_id = a.id
      LEFT JOIN child_group_summaries childSummary ON childSummary.audience_id = a.id
      LEFT JOIN group_counts gc ON gc.audience_id = a.id
      LEFT JOIN plan_counts pc ON pc.audience_id = a.id
      LEFT JOIN subplan_counts spc ON spc.audience_id = a.id
      LEFT JOIN series_counts sc ON sc.audience_id = a.id
      LEFT JOIN ${MSU_SCHED}.Audience AS parent_context
        ON a.AudienceType = N'subgroup'
       AND gc.audience_id IS NULL AND pc.audience_id IS NULL AND spc.audience_id IS NULL
       AND parent_context.id = a.parent_audience_id
       AND parent_context.AudienceType = N'group'
       AND parent_context.is_active = 1
       AND parent_context.faculty_id = a.faculty_id
       AND (parent_context.timetable_id = a.timetable_id
            OR (parent_context.timetable_id IS NULL AND a.timetable_id IS NULL))
      CROSS APPLY (VALUES (
        COALESCE(a.education_form_id, parent_context.education_form_id),
        COALESCE(a.education_level_id, parent_context.education_level_id)
      )) AS effective_context(education_form_id, education_level_id)
      LEFT JOIN ${MSU_SCHED}.Educ_Form AS education_form
        ON education_form.id = effective_context.education_form_id
      LEFT JOIN ${MSU_SCHED}.Educ_Level AS education_level
        ON education_level.id = effective_context.education_level_id
      WHERE a.faculty_id = @faculty_id
        ${yearEnter === 'unbound' ? 'AND a.year_enter IS NULL' : yearEnter !== 'all' && yearEnter != null ? 'AND a.year_enter = @year_enter' : ''}
        ${timetableId === 'unbound' ? 'AND a.timetable_id IS NULL' : timetableId !== 'all' && timetableId != null ? 'AND a.timetable_id = @timetable_id' : ''}
        ${query ? 'AND LOWER(a.[Name]) LIKE @query' : ''}
        ${educationLevelId ? 'AND effective_context.education_level_id = @education_level_id' : ''}
        ${educationFormId ? 'AND effective_context.education_form_id = @education_form_id' : ''}
        ${educPlanId ? `AND EXISTS (
          SELECT 1 FROM ${MSU_SCHED}.AudiencePlan planLink
          WHERE planLink.audience_id = COALESCE(parent_context.id, a.id)
            AND planLink.nfirm = @faculty_id AND planLink.plan_id = @educplan_id
        )` : ''}
        ${subPlanId ? `AND EXISTS (
          SELECT 1 FROM ${MSU_SCHED}.AudienceSubplan subplanLink
          WHERE subplanLink.audience_id = a.id AND subplanLink.nfirm = @faculty_id AND subplanLink.subplan_id = @subplan_id
        )` : ''}
        ${course ? 'AND (a.course_no = @course_no OR (a.course_no IS NULL AND CEILING(a.num_term / 2.0) = @course_no))' : ''}
        ${numTerm ? 'AND a.num_term = @num_term' : ''}
        ${type !== 'all' && isAudienceType(type) ? `AND a.[AudienceType] = N'${type}'` : ''}
        AND COALESCE(a.is_active, 1) = 1
        AND COALESCE(a.source_system, N'') <> N'plan_load_split'
        ${status === 'used' ? 'AND COALESCE(sc.usage_count, 0) > 0' : ''}
        ${status === 'unused' ? 'AND COALESCE(sc.usage_count, 0) = 0' : ''}
        ${status === 'empty' ? 'AND COALESCE(mc.member_count, 0) = 0 AND COALESCE(a.expected_count, 0) = 0 AND COALESCE(childSummary.expected_count, 0) = 0' : ''}
      ORDER BY COALESCE(sc.usage_count, 0) DESC, a.[Name]
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `)

  const emptyGroups = new Map<number, AudienceGroupBinding[]>()
  const emptySources = new Map<number, AudienceSourceSummary[]>()
  const rows = result.recordset || []
  const items = rows.map((row: any) => ({
    ...mapAudienceSummaryFromBatch(
      row,
      emptyGroups,
      emptySources,
      new Map([[Number(row.id), Number(row.actual_member_count) || 0]]),
      new Map(),
      new Map([[Number(row.id), Number(row.child_expected_count) || 0]])
    ),
    groupCount: Number(row.group_count) || 0,
    planCount: Number(row.plan_count) || 0,
    subPlanCount: Number(row.subplan_count) || 0,
    usageCount: Number(row.usage_count) || 0
  }))
  return { items, totalCount: Number(rows[0]?.total_count) || 0, limit, offset }
}

export async function listAudienceRegistryYears(facultyId: number): Promise<number[]> {
  if (!(await hasAudienceTables())) return []

  const normalizedFacultyId = normalizeOptionalId(facultyId)
  if (!normalizedFacultyId) return []

  const pool = await getDbPool()
  const result = await pool.request()
    .input('faculty_id', sql.Int, normalizedFacultyId)
    .query(`
      SELECT DISTINCT a.year_enter
      FROM ${MSU_SCHED}.Audience a
      WHERE a.faculty_id = @faculty_id
        AND a.year_enter IS NOT NULL
        AND COALESCE(a.is_active, 1) = 1
      ORDER BY a.year_enter DESC
    `)

  return (result.recordset || [])
    .map((row: any) => Number(row.year_enter))
    .filter((year) => Number.isFinite(year) && year > 0)
}

export async function listCompatibleAudiencesForSeries(args: {
  facultyId: number
  timetableId?: number | null
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
  subjectId?: number | null
  educationLevelId?: number | null
  educationLevelName?: string | null
  educationFormId?: number | null
  educationFormName?: string | null
  selectedAudienceId?: number | null
  includeAllFaculty?: boolean | null
  allowedSubPlanIds?: number[]
  allowAnySubPlanInPlan?: boolean | null
}): Promise<AudienceSummary[]> {
  const totalStartedAt = performance.now()
  try {
    if (!(await hasAudienceTables())) return []

    const facultyId = normalizeOptionalId(args.facultyId)
    if (!facultyId) return []

    const planId = normalizeOptionalId(args.planId)
    const timetableId = normalizeOptionalId(args.timetableId)
    const subPlanId = normalizeOptionalId(args.subPlanId)
    const yearEnter = normalizeOptionalId(args.yearEnter)
    const numTerm = normalizeOptionalId(args.numTerm)
    const educationLevelId = normalizeOptionalId(args.educationLevelId)
    const educationFormId = normalizeOptionalId(args.educationFormId)
    const selectedAudienceId = normalizeOptionalId(args.selectedAudienceId)
    const includeAllFaculty = Boolean(args.includeAllFaculty)
    const allowedSubPlanIds = parseNumericArray(args.allowedSubPlanIds)
    if (subPlanId && !allowedSubPlanIds.includes(subPlanId)) allowedSubPlanIds.push(subPlanId)
    const allowAnySubPlanInPlan = Boolean(args.allowAnySubPlanInPlan)
    const evaluateFactualCompatibility = Boolean(
      planId && yearEnter && numTerm && (allowAnySubPlanInPlan || allowedSubPlanIds.length > 0)
    )
    const pool = await getDbPool()
    const compatibilityFilters: string[] = []

    if (!includeAllFaculty) {
      if (timetableId) compatibilityFilters.push('a.timetable_id = @timetable_id')
      if (!evaluateFactualCompatibility && planId) compatibilityFilters.push(`EXISTS (
        SELECT 1 FROM ${MSU_SCHED}.AudiencePlan AS planLink
        WHERE planLink.audience_id = COALESCE(inherited_context.id, a.id)
          AND planLink.nfirm = @faculty_id AND planLink.plan_id = @plan_id
      )`)
      if (!evaluateFactualCompatibility && subPlanId) compatibilityFilters.push(`EXISTS (
        SELECT 1 FROM ${MSU_SCHED}.AudienceSubplan AS subplanLink
        LEFT JOIN dbo.Sub_Plan AS linked_subplan
          ON linked_subplan.NFirm = subplanLink.nfirm AND linked_subplan.PrK_Sub_Plan = subplanLink.subplan_id
        WHERE subplanLink.audience_id = COALESCE(inherited_context.id, a.id)
          AND subplanLink.nfirm = @faculty_id AND subplanLink.subplan_id = @subplan_id
          AND (inherited_context.id IS NULL OR linked_subplan.Sub_Plan_Num = 0)
      )`)
      if (!evaluateFactualCompatibility && yearEnter) compatibilityFilters.push('a.year_enter = @year_enter')
      if (!evaluateFactualCompatibility && numTerm) compatibilityFilters.push('a.num_term = @num_term')
      if (!evaluateFactualCompatibility && educationLevelId) compatibilityFilters.push('COALESCE(a.education_level_id, inherited_context.education_level_id) = @education_level_id')
      if (!evaluateFactualCompatibility && educationFormId) compatibilityFilters.push('COALESCE(a.education_form_id, inherited_context.education_form_id) = @education_form_id')
    }

    const mainStartedAt = performance.now()
    const mainRequest = pool.request().input('faculty_id', sql.Int, facultyId)
    if (timetableId) mainRequest.input('timetable_id', sql.Int, timetableId)
    if (planId) mainRequest.input('plan_id', sql.Int, planId)
    if (subPlanId) mainRequest.input('subplan_id', sql.Int, subPlanId)
    if (yearEnter) mainRequest.input('year_enter', sql.Int, yearEnter)
    if (numTerm) mainRequest.input('num_term', sql.Int, numTerm)
    if (educationLevelId) mainRequest.input('education_level_id', sql.Int, educationLevelId)
    if (educationFormId) mainRequest.input('education_form_id', sql.Int, educationFormId)
    if (selectedAudienceId) mainRequest.input('selected_audience_id', sql.Int, selectedAudienceId)

    const mainResult = await mainRequest.query(`
      -- Связи родительской группы проецируются только в список выбора.
      SELECT
        a.id,
        a.[Name] AS name,
        a.[ShortName] AS short_name,
        a.[Code] AS code,
        a.[AudienceType] AS audience_type,
        a.faculty_id,
        a.course_no,
        COALESCE(a.education_form_id, inherited_context.education_form_id) AS education_form_id,
        education_form.[name] AS education_form_name,
        COALESCE(a.education_level_id, inherited_context.education_level_id) AS education_level_id,
        education_level.[name] AS education_level_name,
        (SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.group_id) END FROM ${MSU_SCHED}.AudienceGroup AS link WHERE link.audience_id = a.id) AS base_group_id,
        a.expected_count,
        a.scope_type,
        a.timetable_id,
        (
          SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.plan_id) END
          FROM ${MSU_SCHED}.AudiencePlan AS link
          WHERE link.audience_id = COALESCE(inherited_context.id, a.id)
        ) AS educplan_id,
        (
          SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.subplan_id) END
          FROM ${MSU_SCHED}.AudienceSubplan AS link
          LEFT JOIN dbo.Sub_Plan AS linked_subplan
            ON linked_subplan.NFirm = link.nfirm AND linked_subplan.PrK_Sub_Plan = link.subplan_id
          WHERE link.audience_id = COALESCE(inherited_context.id, a.id)
            AND (inherited_context.id IS NULL OR linked_subplan.Sub_Plan_Num = 0)
        ) AS subplan_id,
        STUFF((
          SELECT N',' + CAST(link.subplan_id AS NVARCHAR(20))
          FROM ${MSU_SCHED}.AudienceSubplan AS link
          LEFT JOIN dbo.Sub_Plan AS linked_subplan
            ON linked_subplan.NFirm = link.nfirm AND linked_subplan.PrK_Sub_Plan = link.subplan_id
          WHERE link.audience_id = COALESCE(inherited_context.id, a.id)
            AND (inherited_context.id IS NULL OR linked_subplan.Sub_Plan_Num = 0)
          ORDER BY link.subplan_id
          FOR XML PATH(N''), TYPE
        ).value(N'.', N'NVARCHAR(MAX)'), 1, 1, N'') AS subplan_ids,
        a.subject_id,
        a.num_term,
        a.year_enter,
        a.parent_audience_id,
        parent_group.[Name] AS parent_audience_name,
        a.source_system,
        a.external_id,
        a.is_active,
        a.valid_from,
        a.valid_to,
        a.[Comment] AS comment,
        a.created_at,
        a.updated_at
      FROM ${MSU_SCHED}.Audience a
      ${joinSubgroupStudyContext('a')}
      LEFT JOIN ${MSU_SCHED}.Educ_Form AS education_form
        ON education_form.id = COALESCE(a.education_form_id, inherited_context.education_form_id)
      LEFT JOIN ${MSU_SCHED}.Educ_Level AS education_level
        ON education_level.id = COALESCE(a.education_level_id, inherited_context.education_level_id)
      WHERE (
        (
          a.faculty_id = @faculty_id
          AND COALESCE(a.is_active, 1) = 1
          ${compatibilityFilters.length ? `AND ${compatibilityFilters.join('\n          AND ')}` : ''}
        )
        ${selectedAudienceId ? `OR (a.id = @selected_audience_id${timetableId ? ' AND a.timetable_id = @timetable_id' : ''})` : ''}
      )
      ORDER BY a.[Name]
    `)
    const rows = mainResult.recordset || []
    logCompatibleAudiencesTiming('main audiences SQL', mainStartedAt, { count: rows.length })

    const audienceIds = parseNumericArray(rows.map((row: any) => row.id))
    if (!audienceIds.length) return []
    const desiredValues = numericValuesSql(audienceIds)

    const groupsStartedAt = performance.now()
    const groupsPromise = pool.request().query(`
      WITH desired(audience_id) AS (
        SELECT audience_id FROM (VALUES ${desiredValues}) AS ids(audience_id)
      ),
      all_groups AS (
        SELECT
          d.audience_id,
          link.group_id,
          COALESCE(gs.Group_Name, CAST(link.group_id AS NVARCHAR(30))) AS group_name,
          CAST(NULL AS INT) AS student_count
        FROM desired AS d
        INNER JOIN ${MSU_SCHED}.AudienceGroup AS link ON link.audience_id = d.audience_id
        LEFT JOIN dbo.Group_Stud AS gs
          ON gs.PrK_Group_Stud = link.group_id
         AND gs.Nfirm = link.nfirm
      )
      SELECT
        audience_id,
        group_id,
        group_name,
        MAX(student_count) AS student_count
      FROM all_groups
      GROUP BY audience_id, group_id, group_name
      ORDER BY audience_id, group_name
    `).finally(() => logCompatibleAudiencesTiming('groups batch SQL', groupsStartedAt))

    const sourcesStartedAt = performance.now()
    const sourcesPromise = pool.request().query(`
      WITH desired(audience_id) AS (
        SELECT audience_id FROM (VALUES ${desiredValues}) AS ids(audience_id)
      )
      SELECT
        src.id,
        src.audience_id,
        src.source_system,
        src.source_entity,
        src.source_key,
        src.last_sync_at,
        src.sync_hash
      FROM ${MSU_SCHED}.AudienceSource src
      JOIN desired d ON d.audience_id = src.audience_id
      ORDER BY src.audience_id, src.id
    `).finally(() => logCompatibleAudiencesTiming('sources batch SQL', sourcesStartedAt))

    const countsStartedAt = performance.now()
    const compositionPromise = readAudienceComposition(pool, audienceIds, evaluateFactualCompatibility ? {
      facultyId,
      planId,
      yearEnter,
      numTerm,
      allowAnySubPlanInPlan,
      allowedSubPlanIds
    } : undefined).finally(() => logCompatibleAudiencesTiming('composition batch SQL', countsStartedAt))

    const [groupsResult, sourcesResult, { composition, compatibility }] = await Promise.all([
      groupsPromise,
      sourcesPromise,
      compositionPromise
    ])

    const mappingStartedAt = performance.now()
    const groupsByAudienceId = new Map<number, AudienceGroupBinding[]>()
    for (const row of groupsResult.recordset || []) {
      const audienceId = Number(row.audience_id)
      const groupId = Number(row.group_id)
      const groupName = String(row.group_name ?? '').trim()
      if (!Number.isFinite(audienceId) || !Number.isFinite(groupId) || groupId <= 0 || !groupName) continue

      const groups = groupsByAudienceId.get(audienceId) ?? []
      groups.push({
        groupId,
        groupName,
        studentCount: row.student_count == null ? null : Number(row.student_count)
      })
      groupsByAudienceId.set(audienceId, groups)
    }

    const sourcesByAudienceId = new Map<number, AudienceSourceSummary[]>()
    for (const row of sourcesResult.recordset || []) {
      const audienceId = Number(row.audience_id)
      if (!Number.isFinite(audienceId) || audienceId <= 0) continue

      const sources = sourcesByAudienceId.get(audienceId) ?? []
      sources.push({
        id: Number(row.id),
        audienceId,
        sourceSystem: String(row.source_system ?? '').trim(),
        sourceEntity: String(row.source_entity ?? '').trim(),
        sourceKey: String(row.source_key ?? '').trim(),
        lastSyncAt: toIsoDateTime(row.last_sync_at),
        syncHash: typeof row.sync_hash === 'string' && row.sync_hash.trim() ? row.sync_hash.trim() : null
      })
      sourcesByAudienceId.set(audienceId, sources)
    }

    const memberCountByAudienceId = new Map<number, number>()
    const manualMemberCountByAudienceId = new Map<number, number>()
    const childExpectedCountByAudienceId = new Map<number, number>()
    const childGroupCountByAudienceId = new Map<number, number>()
    for (const row of composition) {
      memberCountByAudienceId.set(row.audience_id, row.member_count)
      manualMemberCountByAudienceId.set(row.audience_id, row.manual_member_count)
      childExpectedCountByAudienceId.set(row.audience_id, row.child_expected_count)
      childGroupCountByAudienceId.set(row.audience_id, row.child_group_count)
    }

    const compatibilityByAudienceId = new Map<number, { compatible: boolean; reason: string | null }>()
    for (const row of compatibility) {
      const audienceId = Number(row.audience_id)
      if (!Number.isFinite(audienceId) || audienceId <= 0) continue
      compatibilityByAudienceId.set(audienceId, {
        compatible: Number(row.is_compatible) === 1,
        reason: normalizeOptionalText(row.compatibility_reason)
      })
    }

    let items = rows.map((row: any) => {
      const summary = mapAudienceSummaryFromBatch(
        row,
        groupsByAudienceId,
        sourcesByAudienceId,
        memberCountByAudienceId,
        manualMemberCountByAudienceId,
        childExpectedCountByAudienceId,
        childGroupCountByAudienceId
      )
      const item: AudienceSummary = summary.type === 'subgroup'
        ? { ...summary, parentAudienceName: normalizeOptionalText(row.parent_audience_name) }
        : summary
      const compatibility = compatibilityByAudienceId.get(item.id)
      return compatibility
        ? {
            ...item,
            seriesCompatible: compatibility.compatible,
            seriesCompatibilityReason: compatibility.reason
          }
        : item
    })

    const legacyItems = items.filter((item) => item.type !== 'subgroup' && item.groups.length === 0 && (item.actualMemberCount ?? 0) > 0)
    if (legacyItems.length > 0 && args.planId && args.subPlanId && args.yearEnter) {
      const legacyValues = legacyItems.map((item) => `(${item.id})`).join(',')
      const [contextGroups, legacyMemberGroupsResult] = await Promise.all([
        searchSourceGroupsForSeries({
          facultyId: args.facultyId,
          planId: args.planId,
          subPlanId: args.subPlanId,
          yearEnter: args.yearEnter,
          numTerm: args.numTerm
        }),
        pool.request().query(`
          WITH desired(audience_id) AS (
            SELECT audience_id FROM (VALUES ${legacyValues}) AS ids(audience_id)
          )
          SELECT
            am.audience_id,
            en.FK_Group_Stud AS group_id,
            COUNT(DISTINCT am.student_id) AS member_count
          FROM desired d
          JOIN ${MSU_SCHED}.AudienceMember am ON am.audience_id = d.audience_id
          JOIN ${MSU_SCHED}.Audience a ON a.id = am.audience_id
          JOIN dbo.Entrant en
            ON en.PrK_Entrant = am.student_id
           AND en.NFirm = a.faculty_id
          WHERE en.FK_Group_Stud IS NOT NULL
          GROUP BY am.audience_id, en.FK_Group_Stud
        `)
      ])
      const contextGroupById = new Map(contextGroups.map((group) => [group.groupId, group]))
      const memberGroupsByAudienceId = new Map<number, Array<{ groupId: number; memberCount: number }>>()
      for (const row of legacyMemberGroupsResult.recordset || []) {
        const audienceId = Number(row.audience_id)
        const groupId = Number(row.group_id)
        const memberCount = Math.max(0, Number(row.member_count) || 0)
        const memberGroups = memberGroupsByAudienceId.get(audienceId) ?? []
        memberGroups.push({ groupId, memberCount })
        memberGroupsByAudienceId.set(audienceId, memberGroups)
      }
      items = items.map((item) => {
        if (item.type === 'subgroup' || item.groups.length > 0) return item
        const inferredGroups = (memberGroupsByAudienceId.get(item.id) ?? [])
          .map(({ groupId, memberCount }) => ({ contextGroup: contextGroupById.get(groupId), memberCount }))
          .filter(({ contextGroup, memberCount }) => {
            const expectedCount = Math.max(0, Number(contextGroup?.studentCount) || 0)
            return Boolean(contextGroup && expectedCount > 0 && memberCount >= expectedCount)
          })
        if (inferredGroups.length === 0) return item
        return {
          ...item,
          groups: inferredGroups.map(({ contextGroup }) => ({
            groupId: contextGroup!.groupId,
            groupName: contextGroup!.groupName,
            studentCount: contextGroup!.studentCount
          })),
          sourceGroupId: inferredGroups[0].contextGroup!.groupId,
          sourceGroupName: inferredGroups[0].contextGroup!.groupName
        }
      })
    }
    logCompatibleAudiencesTiming('mapping', mappingStartedAt, { count: items.length })
    return items
  } finally {
    logCompatibleAudiencesTiming('total', totalStartedAt)
  }
}

async function replaceNormalizedAudienceRelations(
  executor: DbExecutor,
  audienceId: number,
  input: AudienceUpsertInput,
  structure?: AudienceStructurePreview | null
): Promise<void> {
  const nfirm = normalizeOptionalId(input.facultyId)
  const isStream = normalizeAudienceType(input.type) === 'stream'
  const groupIds = isStream ? [] : parseNumericArray([
    ...(input.sourceGroupIds ?? []),
    input.sourceGroupId ?? input.baseGroupId ?? 0
  ])
  const planId = isStream ? null : normalizeOptionalId(input.educPlanId)
  const subplanId = isStream ? null : normalizeOptionalId(input.subPlanId)
  const subplanIds = isStream ? [] : parseNumericArray([
    ...(input.subPlanIds ?? []),
    subplanId ?? 0
  ])

  await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`
      DELETE FROM ${MSU_SCHED}.AudienceGroup WHERE audience_id = @audience_id;
      DELETE FROM ${MSU_SCHED}.AudiencePlan WHERE audience_id = @audience_id;
      DELETE FROM ${MSU_SCHED}.AudienceSubplan WHERE audience_id = @audience_id;
    `)

  if (!nfirm) return

  for (const groupId of groupIds) {
    await requestOf(executor)
      .input('audience_id', sql.Int, audienceId)
      .input('nfirm', sql.Int, nfirm)
      .input('group_id', sql.Int, groupId)
      .query(`
        INSERT INTO ${MSU_SCHED}.AudienceGroup (audience_id, nfirm, group_id)
        VALUES (@audience_id, @nfirm, @group_id);
      `)
  }

  const relationRequest = requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .input('nfirm', sql.Int, nfirm)
    .input('plan_id', sql.Int, planId)
    .input('subplan_id', sql.Int, subplanId)

  // Базовая нормализация выполняется всегда. Предварительно рассчитанная structure
  // только дополняет связи и не может заменить обязательные AudiencePlan и
  // AudienceSubplan для основного подплана (Sub_Plan_Num = 0).
  await relationRequest.query(`
    IF @plan_id IS NOT NULL
    BEGIN
      INSERT INTO ${MSU_SCHED}.AudiencePlan (audience_id, nfirm, plan_id)
      VALUES (@audience_id, @nfirm, @plan_id);
    END;

    IF @subplan_id IS NOT NULL
    BEGIN
      INSERT INTO ${MSU_SCHED}.AudienceSubplan (audience_id, nfirm, subplan_id)
      VALUES (@audience_id, @nfirm, @subplan_id);
    END;

    INSERT INTO ${MSU_SCHED}.AudiencePlan (audience_id, nfirm, plan_id)
    SELECT DISTINCT @audience_id, groupLink.nfirm, planYear.FK_Plan
    FROM ${MSU_SCHED}.AudienceGroup AS groupLink
    INNER JOIN dbo.Group_Stud AS studentGroup
      ON studentGroup.Nfirm = groupLink.nfirm
     AND studentGroup.PrK_Group_Stud = groupLink.group_id
    INNER JOIN dbo.Plan_Year_Enter AS planYear
      ON planYear.Nfirm = studentGroup.Nfirm
     AND planYear.PrK_Plan_Year = studentGroup.FK_Plan_Year
    WHERE groupLink.audience_id = @audience_id
      AND NOT EXISTS
      (
        SELECT 1 FROM ${MSU_SCHED}.AudiencePlan AS existing
        WHERE existing.audience_id = @audience_id
          AND existing.nfirm = groupLink.nfirm
          AND existing.plan_id = planYear.FK_Plan
      );

    -- Нулевой подплан задаёт общий контингент всего учебного плана. Он должен
    -- сохраняться вместе с подпланами выбранных групп, даже если ни одна
    -- Group_Stud напрямую на него не ссылается.
    INSERT INTO ${MSU_SCHED}.AudienceSubplan (audience_id, nfirm, subplan_id)
    SELECT DISTINCT @audience_id, planLink.nfirm, mainSubplan.PrK_Sub_Plan
    FROM ${MSU_SCHED}.AudiencePlan AS planLink
    INNER JOIN dbo.Sub_Plan AS mainSubplan
      ON mainSubplan.NFirm = planLink.nfirm
     AND mainSubplan.FK_Plan = planLink.plan_id
     AND mainSubplan.Sub_Plan_Num = 0
    WHERE planLink.audience_id = @audience_id
      AND NOT EXISTS
      (
        SELECT 1 FROM ${MSU_SCHED}.AudienceSubplan AS existing
        WHERE existing.audience_id = @audience_id
          AND existing.nfirm = planLink.nfirm
          AND existing.subplan_id = mainSubplan.PrK_Sub_Plan
      );

    INSERT INTO ${MSU_SCHED}.AudienceSubplan (audience_id, nfirm, subplan_id)
    SELECT DISTINCT @audience_id, groupLink.nfirm, studentGroup.FK_Sub_Plan
    FROM ${MSU_SCHED}.AudienceGroup AS groupLink
    INNER JOIN dbo.Group_Stud AS studentGroup
      ON studentGroup.Nfirm = groupLink.nfirm
     AND studentGroup.PrK_Group_Stud = groupLink.group_id
    WHERE groupLink.audience_id = @audience_id
      AND studentGroup.FK_Sub_Plan IS NOT NULL
      AND NOT EXISTS
      (
        SELECT 1 FROM ${MSU_SCHED}.AudienceSubplan AS existing
        WHERE existing.audience_id = @audience_id
          AND existing.nfirm = groupLink.nfirm
          AND existing.subplan_id = studentGroup.FK_Sub_Plan
      );

    -- Контекст потока является объединением контекстов его локальных групп.
    -- Он используется для поиска и представления, но не ограничивает композицию.
    INSERT INTO ${MSU_SCHED}.AudiencePlan (audience_id, nfirm, plan_id)
    SELECT DISTINCT @audience_id, childPlan.nfirm, childPlan.plan_id
    FROM ${MSU_SCHED}.AudiencePart AS part
    INNER JOIN ${MSU_SCHED}.AudiencePlan AS childPlan
      ON childPlan.audience_id = part.child_audience_id
    WHERE part.parent_audience_id = @audience_id
      AND NOT EXISTS (
        SELECT 1
        FROM ${MSU_SCHED}.AudiencePlan AS existing
        WHERE existing.audience_id = @audience_id
          AND existing.nfirm = childPlan.nfirm
          AND existing.plan_id = childPlan.plan_id
      );

    INSERT INTO ${MSU_SCHED}.AudienceSubplan (audience_id, nfirm, subplan_id)
    SELECT DISTINCT @audience_id, childSubplan.nfirm, childSubplan.subplan_id
    FROM ${MSU_SCHED}.AudiencePart AS part
    INNER JOIN ${MSU_SCHED}.AudienceSubplan AS childSubplan
      ON childSubplan.audience_id = part.child_audience_id
    WHERE part.parent_audience_id = @audience_id
      AND NOT EXISTS (
        SELECT 1
        FROM ${MSU_SCHED}.AudienceSubplan AS existing
        WHERE existing.audience_id = @audience_id
          AND existing.nfirm = childSubplan.nfirm
          AND existing.subplan_id = childSubplan.subplan_id
      );
  `)

  for (const selectedSubplanId of subplanIds) {
    await requestOf(executor)
      .input('audience_id', sql.Int, audienceId)
      .input('nfirm', sql.Int, nfirm)
      .input('plan_id', sql.Int, planId)
      .input('subplan_id', sql.Int, selectedSubplanId)
      .query(`
        IF @plan_id IS NULL OR NOT EXISTS
        (
          SELECT 1
          FROM dbo.Sub_Plan
          WHERE NFirm = @nfirm
            AND FK_Plan = @plan_id
            AND PrK_Sub_Plan = @subplan_id
        )
        BEGIN
          ;THROW 51220, N'Выбранный подплан не относится к учебному плану группы.', 1;
        END;

        IF NOT EXISTS
        (
          SELECT 1
          FROM ${MSU_SCHED}.AudienceSubplan
          WHERE audience_id = @audience_id
            AND nfirm = @nfirm
            AND subplan_id = @subplan_id
        )
        BEGIN
          INSERT INTO ${MSU_SCHED}.AudienceSubplan (audience_id, nfirm, subplan_id)
          VALUES (@audience_id, @nfirm, @subplan_id);
        END;
      `)
  }

  if (structure) {
    const planPairs = new Map<string, { nfirm: number; planId: number }>()
    const subplanPairs = new Map<string, { nfirm: number; subplanId: number }>()
    for (const item of structure.educationContext.plans) {
      if (item.nfirm > 0 && item.planId > 0) {
        planPairs.set(`${item.nfirm}:${item.planId}`, { nfirm: item.nfirm, planId: item.planId })
      }
      if (item.nfirm > 0 && item.subplanId && item.subplanId > 0) {
        subplanPairs.set(`${item.nfirm}:${item.subplanId}`, { nfirm: item.nfirm, subplanId: item.subplanId })
      }
    }
    for (const pair of planPairs.values()) {
      await requestOf(executor)
        .input('audience_id', sql.Int, audienceId)
        .input('nfirm', sql.Int, pair.nfirm)
        .input('plan_id', sql.Int, pair.planId)
        .query(`
          IF NOT EXISTS (
            SELECT 1 FROM ${MSU_SCHED}.AudiencePlan
            WHERE audience_id = @audience_id AND nfirm = @nfirm AND plan_id = @plan_id
          )
          INSERT INTO ${MSU_SCHED}.AudiencePlan (audience_id, nfirm, plan_id)
          VALUES (@audience_id, @nfirm, @plan_id);
        `)
    }
    for (const pair of subplanPairs.values()) {
      await requestOf(executor)
        .input('audience_id', sql.Int, audienceId)
        .input('nfirm', sql.Int, pair.nfirm)
        .input('subplan_id', sql.Int, pair.subplanId)
        .query(`
          IF NOT EXISTS (
            SELECT 1 FROM ${MSU_SCHED}.AudienceSubplan
            WHERE audience_id = @audience_id AND nfirm = @nfirm AND subplan_id = @subplan_id
          )
          INSERT INTO ${MSU_SCHED}.AudienceSubplan (audience_id, nfirm, subplan_id)
          VALUES (@audience_id, @nfirm, @subplan_id);
        `)
    }
  }
}

const deriveAudienceEducationContextSql = `
WITH AudienceTree AS
(
  SELECT
    audience.id AS audience_id,
    CAST(N',' + CAST(audience.id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
  FROM ${MSU_SCHED}.Audience AS audience
  WHERE audience.id = @audience_id

  UNION ALL

  SELECT
    part.child_audience_id AS audience_id,
    CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
  FROM AudienceTree AS tree
  INNER JOIN ${MSU_SCHED}.AudiencePart AS part
    ON part.parent_audience_id = tree.audience_id
  WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
),
PlanLinks AS
(
  SELECT
    N'plan' AS source_type,
    link.id AS source_id,
    tree.audience_id,
    link.nfirm,
    educ_plan.PrK_Plan AS plan_id,
    educ_plan.Name_Plan AS plan_name,
    educ_plan.FK_Type AS plan_type_id,
    main_subplan.PrK_Sub_Plan AS subplan_id,
    main_subplan.Sub_Plan_Name AS subplan_name,
    main_subplan.Sub_Plan_Num AS subplan_num,
    educ_plan.Fk_Form_Educ AS form_source_id
  FROM AudienceTree AS tree
  INNER JOIN ${MSU_SCHED}.AudiencePlan AS link
    ON link.audience_id = tree.audience_id
  INNER JOIN dbo.Educ_Plan AS educ_plan
    ON educ_plan.Nfirm = link.nfirm
   AND educ_plan.PrK_Plan = link.plan_id
  LEFT JOIN dbo.Sub_Plan AS main_subplan
    ON main_subplan.NFirm = educ_plan.Nfirm
   AND main_subplan.FK_Plan = educ_plan.PrK_Plan
   AND main_subplan.Sub_Plan_Num = 0
),
SubplanLinks AS
(
  SELECT
    N'subplan' AS source_type,
    link.id AS source_id,
    tree.audience_id,
    link.nfirm,
    educ_plan.PrK_Plan AS plan_id,
    educ_plan.Name_Plan AS plan_name,
    educ_plan.FK_Type AS plan_type_id,
    subplan.PrK_Sub_Plan AS subplan_id,
    subplan.Sub_Plan_Name AS subplan_name,
    subplan.Sub_Plan_Num AS subplan_num,
    educ_plan.Fk_Form_Educ AS form_source_id
  FROM AudienceTree AS tree
  INNER JOIN ${MSU_SCHED}.AudienceSubplan AS link
    ON link.audience_id = tree.audience_id
  INNER JOIN dbo.Sub_Plan AS subplan
    ON subplan.NFirm = link.nfirm
   AND subplan.PrK_Sub_Plan = link.subplan_id
  INNER JOIN dbo.Educ_Plan AS educ_plan
    ON educ_plan.Nfirm = subplan.NFirm
   AND educ_plan.PrK_Plan = subplan.FK_Plan
),
GroupLinks AS
(
  SELECT
    N'group' AS source_type,
    link.id AS source_id,
    tree.audience_id,
    link.nfirm,
    educ_plan.PrK_Plan AS plan_id,
    educ_plan.Name_Plan AS plan_name,
    educ_plan.FK_Type AS plan_type_id,
    COALESCE(group_subplan.PrK_Sub_Plan, main_subplan.PrK_Sub_Plan) AS subplan_id,
    COALESCE(group_subplan.Sub_Plan_Name, main_subplan.Sub_Plan_Name) AS subplan_name,
    COALESCE(group_subplan.Sub_Plan_Num, main_subplan.Sub_Plan_Num) AS subplan_num,
    educ_plan.Fk_Form_Educ AS form_source_id
  FROM AudienceTree AS tree
  INNER JOIN ${MSU_SCHED}.AudienceGroup AS link
    ON link.audience_id = tree.audience_id
  INNER JOIN dbo.Group_Stud AS student_group
    ON student_group.Nfirm = link.nfirm
   AND student_group.PrK_Group_Stud = link.group_id
  INNER JOIN dbo.Plan_Year_Enter AS plan_year
    ON plan_year.Nfirm = student_group.Nfirm
   AND plan_year.PrK_Plan_Year = student_group.FK_Plan_Year
  INNER JOIN dbo.Educ_Plan AS educ_plan
    ON educ_plan.Nfirm = plan_year.Nfirm
   AND educ_plan.PrK_Plan = plan_year.FK_Plan
  LEFT JOIN dbo.Sub_Plan AS group_subplan
    ON group_subplan.NFirm = student_group.Nfirm
   AND group_subplan.PrK_Sub_Plan = student_group.FK_Sub_Plan
  LEFT JOIN dbo.Sub_Plan AS main_subplan
    ON main_subplan.NFirm = educ_plan.Nfirm
   AND main_subplan.FK_Plan = educ_plan.PrK_Plan
   AND main_subplan.Sub_Plan_Num = 0
),
RawContext AS
(
  SELECT * FROM PlanLinks
  UNION ALL
  SELECT * FROM SubplanLinks
  UNION ALL
  SELECT * FROM GroupLinks
),
PlanLevelCandidates AS
(
  SELECT DISTINCT
    raw_context.nfirm,
    raw_context.plan_id,
    raw_context.plan_type_id,
    CASE
      WHEN raw_context.plan_type_id IN (1, 3)
       AND specialty.FK_Type_Spec = 1 THEN 1
      WHEN raw_context.plan_type_id IN (1, 3)
       AND specialty.FK_Type_Spec = 2 THEN 2
      WHEN raw_context.plan_type_id = 2
       AND specialty.FK_Type_Spec = 2 THEN 3
      ELSE NULL
    END AS refined_level_id
  FROM RawContext AS raw_context
  LEFT JOIN dbo.Sub_Plan_Spec AS subplan_specialty
    ON subplan_specialty.NFirm = raw_context.nfirm
   AND subplan_specialty.FK_Sub_Plan = raw_context.subplan_id
  LEFT JOIN dbo.Spec AS specialty
    ON specialty.PrK_Spec = subplan_specialty.FK_Spec
),
ResolvedPlanLevels AS
(
  SELECT
    candidate.nfirm,
    candidate.plan_id,
    COUNT(DISTINCT candidate.refined_level_id) AS refined_level_count,
    MAX(candidate.refined_level_id) AS refined_level_id
  FROM PlanLevelCandidates AS candidate
  GROUP BY candidate.nfirm, candidate.plan_id
)
SELECT DISTINCT
  raw_context.source_type,
  raw_context.source_id,
  raw_context.audience_id,
  raw_context.nfirm,
  raw_context.plan_id,
  raw_context.plan_name,
  raw_context.subplan_id,
  raw_context.subplan_name,
  raw_context.subplan_num,
  form_dictionary.id AS education_form_id,
  COALESCE(form_dictionary.[name], form_source.Name_Form_Educ) AS education_form_name,
  CASE
    WHEN resolved_level.refined_level_count > 1 THEN NULL
    ELSE COALESCE(refined_level.id, fallback_level.id)
  END AS education_level_id,
  CASE
    WHEN resolved_level.refined_level_count > 1 THEN NULL
    ELSE COALESCE(refined_level.[name], fallback_level.[name])
  END AS education_level_name
FROM RawContext AS raw_context
LEFT JOIN dbo.Form_Education AS form_source
  ON form_source.PrK_Form_Educ = raw_context.form_source_id
LEFT JOIN ${MSU_SCHED}.Educ_Form AS form_dictionary
  ON form_dictionary.id = raw_context.form_source_id
LEFT JOIN ResolvedPlanLevels AS resolved_level
  ON resolved_level.nfirm = raw_context.nfirm
 AND resolved_level.plan_id = raw_context.plan_id
LEFT JOIN ${MSU_SCHED}.Educ_Level AS refined_level
  ON refined_level.id = resolved_level.refined_level_id
 AND resolved_level.refined_level_count = 1
LEFT JOIN ${MSU_SCHED}.Educ_Level AS fallback_level
  ON fallback_level.code_1c = raw_context.plan_type_id
ORDER BY raw_context.plan_name, raw_context.subplan_name
OPTION (MAXRECURSION 50);
`

async function deriveAudienceEducationContextFromExecutor(
  executor: DbExecutor,
  audienceId: number
): Promise<DerivedAudienceEducationContext> {
  const result = await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(deriveAudienceEducationContextSql)

  return buildDerivedAudienceEducationContext((result.recordset ?? []) as AudienceEducationContextRow[])
}

export async function deriveAudienceEducationContext(audienceId: number): Promise<DerivedAudienceEducationContext> {
  const normalizedId = Number(audienceId)
  if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
    return buildDerivedAudienceEducationContext([])
  }

  const pool = await getDbPool()
  return deriveAudienceEducationContextFromExecutor(pool, Math.trunc(normalizedId))
}

async function syncAudienceEducationContext(
  executor: DbExecutor,
  audienceId: number
): Promise<DerivedAudienceEducationContext> {
  const context = await deriveAudienceEducationContextFromExecutor(executor, audienceId)
  await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .input('education_form_id', sql.Int, context.educationFormId)
    .input('education_level_id', sql.Int, context.educationLevelId)
    .query(`
      UPDATE ${MSU_SCHED}.Audience
      SET education_form_id = @education_form_id,
          education_level_id = @education_level_id,
          updated_at = SYSUTCDATETIME()
      WHERE id = @audience_id
        AND (
          ISNULL(education_form_id, -1) <> ISNULL(@education_form_id, -1)
          OR ISNULL(education_level_id, -1) <> ISNULL(@education_level_id, -1)
        )
    `)
  return context
}

async function syncAudienceAndParentEducationContexts(
  executor: DbExecutor,
  audienceId: number,
  syncCurrentAudience = true
): Promise<void> {
  if (syncCurrentAudience) await syncAudienceEducationContext(executor, audienceId)

  const parentsResult = await requestOf(executor)
    .input('audience_id', sql.Int, audienceId)
    .query(`
      WITH ParentTree AS
      (
        SELECT
          part.parent_audience_id AS audience_id,
          CAST(N',' + CAST(part.parent_audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
        FROM ${MSU_SCHED}.AudiencePart AS part
        WHERE part.child_audience_id = @audience_id

        UNION ALL

        SELECT
          part.parent_audience_id AS audience_id,
          CAST(tree.visited_path + CAST(part.parent_audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
        FROM ParentTree AS tree
        INNER JOIN ${MSU_SCHED}.AudiencePart AS part
          ON part.child_audience_id = tree.audience_id
        WHERE CHARINDEX(N',' + CAST(part.parent_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
      )
      SELECT DISTINCT audience_id
      FROM ParentTree
      OPTION (MAXRECURSION 50);
    `)

  for (const parent of parentsResult.recordset ?? []) {
    const parentId = normalizeOptionalId(parent.audience_id)
    if (parentId) await syncAudienceEducationContext(executor, parentId)
  }
}

export async function getAudienceById(audienceId: number): Promise<AudienceDetail | null> {
  if (!(await hasAudienceTables())) return null
  const normalizedId = Number(audienceId)
  if (!Number.isFinite(normalizedId) || normalizedId <= 0) return null
  const pool = await getDbPool()
  return getAudienceByIdFromExecutor(pool, normalizedId)
}

class AudienceValidationError extends Error {}

interface AudienceSaveOptions {
  canonicalNewStudGroupId?: number | null
  automatedCreateIdentity?: {
    code: string | null
    sourceSystem: string
    externalId: string | null
  } | null
}

export async function saveAudienceResult(
  input: AudienceUpsertInput,
  options: AudienceSaveOptions = {}
): Promise<AudienceSaveResult> {
  if (!(await hasAudienceTables())) {
    throw new Error('Схема составов слушателей не создана. Сначала выполните sql/create_audience_tables.sql')
  }

  const name = String(input.name ?? '').trim()
  if (!name) return { ok: false, code: 'AUDIENCE_VALIDATION', message: 'Название состава обязательно' }

  const requestedType = normalizeAudienceType(input.type)
  const facultyId = Number(input.facultyId)
  const normalizedFacultyId = Number.isFinite(facultyId) && facultyId > 0 ? facultyId : null
  const audienceId = Number(input.id)
  const normalizedAudienceId = Number.isFinite(audienceId) && audienceId > 0 ? audienceId : null
  const baseGroupId = Number(input.baseGroupId ?? input.sourceGroupId)
  const normalizedBaseGroupId = Number.isFinite(baseGroupId) && baseGroupId > 0 ? baseGroupId : null
  const partAudienceIds = parseNumericArray(input.partAudienceIds)
  let memberIds = parseNumericArray(input.memberIds)
  const sourceGroupMemberIds = input.sourceGroupMemberIds == null ? undefined : parseNumericArray(input.sourceGroupMemberIds)
  const individualMemberIds = input.individualMemberIds == null ? undefined : parseNumericArray(input.individualMemberIds)
  if (requestedType === 'stream' && sourceGroupMemberIds != null) {
    const sourceMembers = new Set(sourceGroupMemberIds)
    memberIds = individualMemberIds != null
      ? [...individualMemberIds]
      : memberIds.filter((studentId) => !sourceMembers.has(studentId))
  }
  const expectedCountInput = input.expectedCount
  const expectedCountWasProvided = expectedCountInput != null && String(expectedCountInput).trim() !== ''
  const expectedCount = normalizeExpectedCount(expectedCountInput)
  if (expectedCountWasProvided && expectedCount == null) {
    return { ok: false, code: 'AUDIENCE_VALIDATION', message: 'Количество студентов должно быть целым неотрицательным числом' }
  }
  const scopeType = normalizeScopeType(input.scopeType)
  const timetableId = normalizeOptionalId(input.timetableId)
  const educPlanId = normalizeOptionalId(input.educPlanId)
  const subPlanId = normalizeOptionalId(input.subPlanId)
  const subjectId = normalizeOptionalId(input.subjectId)
  const numTerm = normalizeOptionalId(input.numTerm)
  const yearEnter = normalizeOptionalId(input.yearEnter)
  const parentAudienceId = normalizeOptionalId(input.parentAudienceId)
  let courseNo = normalizeOptionalId(input.courseNo)
  const lockEducationToPlan = input.lockEducationToPlan === true && requestedType !== 'stream'
  const lockedEducationFormId = normalizeOptionalId(input.educationFormId)
  const lockedEducationLevelId = normalizeOptionalId(input.educationLevelId)
  let educationFormIdForWrite = lockedEducationFormId
  let educationLevelIdForWrite = lockedEducationLevelId
  const type = requestedType
  const effectiveBaseGroupId = normalizedBaseGroupId
  const requestedSourceGroupIds = parseNumericArray([
    ...(input.sourceGroupIds ?? []),
    input.sourceGroupId ?? input.baseGroupId ?? 0
  ])
  const plannedManualGroup = isPlannedManualGroup({
    type,
    educPlanId,
    baseGroupId: effectiveBaseGroupId,
    sourceGroupIds: requestedSourceGroupIds
  })

  if (type === 'group' && effectiveBaseGroupId == null && !plannedManualGroup) {
    return { ok: false, code: 'AUDIENCE_VALIDATION', message: 'Для учебной группы выберите исходную группу NewStud или учебный план' }
  }
  if (type === 'group' && requestedSourceGroupIds.length !== 1 && !plannedManualGroup) {
    return { ok: false, code: 'AUDIENCE_VALIDATION', message: 'Для локальной учебной группы нужно выбрать ровно одну исходную группу NewStud' }
  }
  if (type === 'subgroup' && !parentAudienceId) {
    return { ok: false, code: 'AUDIENCE_VALIDATION', message: 'Выберите родительскую учебную группу или создайте индивидуальный состав из нескольких групп' }
  }
  if (type === 'subgroup' && !memberIds.length && !(expectedCount != null && expectedCount > 0)) {
    return { ok: false, code: 'AUDIENCE_VALIDATION', message: 'Выберите студентов подгруппы или укажите её плановую численность' }
  }
  if (type === 'stream' && partAudienceIds.length === 0 && memberIds.length === 0 && (expectedCount == null || expectedCount <= 0)) {
    return { ok: false, code: 'AUDIENCE_VALIDATION', message: 'Для потока добавьте группы, студентов, дочерний состав или укажите ожидаемую численность' }
  }
  if (type !== 'stream' && partAudienceIds.length > 0) {
    return { ok: false, code: 'AUDIENCE_VALIDATION', message: 'Дочерние учебные группы можно включать только в поток' }
  }
  if (type === 'virtual' && normalizedAudienceId == null && !input.allowEmpty && memberIds.length === 0 && partAudienceIds.length === 0 && (expectedCount == null || expectedCount <= 0)) {
    return { ok: false, code: 'AUDIENCE_VALIDATION', message: 'Для произвольного состава добавьте студентов, дочерний состав или ожидаемую численность' }
  }

  const pool = await getDbPool()
  const transaction = new sql.Transaction(pool)
  await transaction.begin()

  try {
    let existingIdentity: {
      code: string | null
      sourceSystem: string | null
      externalId: string | null
    } | null = null
    if (normalizedAudienceId != null) {
      const existingResult = await requestOf(transaction)
        .input('audience_id', sql.Int, normalizedAudienceId)
        .query(`
          SELECT
            audience.[Code] AS code,
            audience.source_system,
            audience.external_id,
            CASE WHEN EXISTS (
              SELECT 1 FROM ${MSU_SCHED}.Audience AS child
              WHERE child.parent_audience_id = audience.id AND child.AudienceType = N'subgroup'
            ) THEN 1 ELSE 0 END AS has_subgroups
          FROM ${MSU_SCHED}.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
          WHERE audience.id = @audience_id;
        `)
      const existingRow = existingResult.recordset?.[0]
      if (!existingRow) throw new AudienceValidationError(`Состав ID ${normalizedAudienceId} не найден`)
      if (type !== 'group' && existingRow.has_subgroups) {
        throw new AudienceValidationError('У этой группы есть подгруппы. Сначала назначьте им другого родителя')
      }
      existingIdentity = {
        code: String(existingRow.code ?? '').trim() || null,
        sourceSystem: String(existingRow.source_system ?? '').trim() || null,
        externalId: String(existingRow.external_id ?? '').trim() || null
      }

      if (type === 'stream') {
        const legacyGroupsResult = await requestOf(transaction)
          .input('audience_id', sql.Int, normalizedAudienceId)
          .query(`
            SELECT COUNT(*) AS group_count
            FROM ${MSU_SCHED}.AudienceGroup
            WHERE audience_id = @audience_id;
          `)
        if (Number(legacyGroupsResult.recordset?.[0]?.group_count) > 0) {
          throw new AudienceValidationError(
            'Этот поток хранит прямые группы NewStud по старой модели. Сначала явно сопоставьте их с локальными учебными группами; автоматическое сопоставление по названию запрещено.'
          )
        }
      }
    }
    if (type === 'subgroup' && parentAudienceId) {
      if (parentAudienceId === normalizedAudienceId) {
        throw new AudienceValidationError('Состав не может быть родителем самому себе')
      }
      const parentResult = await requestOf(transaction)
        .input('parent_id', sql.Int, parentAudienceId)
        .input('audience_id', sql.Int, normalizedAudienceId)
        .input('faculty_id', sql.Int, normalizedFacultyId)
        .input('timetable_id', sql.Int, timetableId)
        .query(`
          SELECT parent.course_no,
            CASE WHEN EXISTS (
              SELECT 1 FROM ${MSU_SCHED}.AudiencePart
              WHERE child_audience_id = @audience_id
            ) THEN 1 ELSE 0 END AS is_stream_part
          FROM ${MSU_SCHED}.Audience AS parent WITH (HOLDLOCK)
          WHERE parent.id = @parent_id AND parent.AudienceType = N'group' AND parent.is_active = 1
            AND parent.faculty_id = @faculty_id
            AND (parent.timetable_id = @timetable_id OR (parent.timetable_id IS NULL AND @timetable_id IS NULL));
        `)
      const parent = parentResult.recordset?.[0]
      if (!parent) throw new AudienceValidationError('Родителем должна быть активная учебная группа этого факультета и расписания')
      if (parent.is_stream_part) throw new AudienceValidationError('Перед преобразованием в подгруппу исключите эту учебную группу из потоков')
      const parentCourseNo = normalizeOptionalId(parent.course_no)
      if (courseNo && parentCourseNo && courseNo !== parentCourseNo) {
        throw new AudienceValidationError('Курс подгруппы должен совпадать с курсом родительской группы')
      }
      courseNo ??= parentCourseNo
      if (memberIds.length) {
        const membersResult = await requestOf(transaction)
          .input('parent_id', sql.Int, parentAudienceId)
          .query<{ student_id: number }>(`
            DECLARE @validation_time datetime2(7) = SYSUTCDATETIME();
            SELECT member.student_id
            FROM ${MSU_SCHED}.AudienceMember AS member WITH (HOLDLOCK)
            WHERE member.audience_id = @parent_id
              AND (member.valid_from IS NULL OR member.valid_from <= @validation_time)
              AND (member.valid_to IS NULL OR member.valid_to >= @validation_time);
          `)
        const parentMembers = new Set(membersResult.recordset.map((member) => member.student_id))
        if (memberIds.some((id) => !parentMembers.has(id))) {
          throw new AudienceValidationError('Все студенты подгруппы должны входить в родительскую группу')
        }
      }
    }

    const canonicalNewStudGroupId = normalizeOptionalId(options.canonicalNewStudGroupId)
    const writeIdentity = resolveAudienceWriteIdentity({
      requestedType,
      existingIdentity,
      canonicalNewStudGroupId,
      automatedCreateIdentity: options.automatedCreateIdentity
    })

    await validateAudienceParts(transaction, normalizedAudienceId, partAudienceIds)

    if (type === 'group' && normalizedFacultyId != null && effectiveBaseGroupId != null && memberIds.length === 0) {
      const groupStudents = await getSourceGroupStudents({ facultyId: normalizedFacultyId, groupId: effectiveBaseGroupId })
      memberIds = groupStudents.map((student) => student.studentId)
    }

    let structure: AudienceStructurePreview | null = null
    if (lockEducationToPlan) {
      if (!normalizedFacultyId || !timetableId || !educPlanId || !lockedEducationFormId || !lockedEducationLevelId) {
        throw new AudienceValidationError('Не удалось определить уровень и форму обучения по текущему учебному плану занятия')
      }
      structure = await previewAudienceStructureFromExecutor(transaction, {
        audienceId: normalizedAudienceId,
        facultyId: normalizedFacultyId,
        timetableId,
        educPlanId,
        educationFormId: lockedEducationFormId,
        educationFormName: input.educationFormName,
        educationLevelId: lockedEducationLevelId,
        educationLevelName: input.educationLevelName,
        memberIds,
        partAudienceIds
      })
      if (!structure.isCompatible) {
        throw new AudienceValidationError(structure.incompatibilityReason ?? 'Планы участников несовместимы с текущим учебным планом занятия')
      }
      educationFormIdForWrite = normalizeOptionalId(structure.educationContext.educationFormId)
      educationLevelIdForWrite = normalizeOptionalId(structure.educationContext.educationLevelId)
      if (!educationFormIdForWrite || !educationLevelIdForWrite) {
        throw new AudienceValidationError('Не удалось получить канонический уровень или форму обучения текущего учебного плана')
      }
    }

    const comment = String(input.comment ?? input.note ?? '').trim() || null
    const shortName = String(input.shortName ?? '').trim() || name
    const code = writeIdentity.code
    const sourceSystem = writeIdentity.sourceSystem
    const externalId = writeIdentity.externalId
    const isActive = input.isActive ?? true

    let persistedId = normalizedAudienceId
    let reusedCanonicalGroup = false

    if (persistedId == null && canonicalNewStudGroupId != null) {
      const existingGroupResult = await requestOf(transaction)
        .input('code', sql.NVarChar(80), code)
        .query(`
          SELECT TOP 1 audience.id
          FROM ${MSU_SCHED}.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
          WHERE audience.[Code] = @code;
        `)
      const existingGroupId = Number(existingGroupResult.recordset?.[0]?.id)
      if (Number.isInteger(existingGroupId) && existingGroupId > 0) {
        persistedId = existingGroupId
        reusedCanonicalGroup = true
      }
    }

    if (persistedId == null) {
      const duplicateCandidates = await requestOf(transaction)
        .input('faculty_id', sql.Int, normalizedFacultyId)
        .input('scope_type', sql.NVarChar(30), scopeType)
        .input('timetable_id', sql.Int, timetableId)
        .query(`
          SELECT
            audience.id,
            audience.[Name] AS name,
            COUNT(DISTINCT member.student_id) AS member_count
          FROM ${MSU_SCHED}.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
          LEFT JOIN ${MSU_SCHED}.AudienceMember AS member ON member.audience_id = audience.id
          WHERE (audience.faculty_id = @faculty_id OR (audience.faculty_id IS NULL AND @faculty_id IS NULL))
            AND (audience.scope_type = @scope_type OR (audience.scope_type IS NULL AND @scope_type IS NULL))
            AND (audience.timetable_id = @timetable_id OR (audience.timetable_id IS NULL AND @timetable_id IS NULL))
            AND ISNULL(audience.is_active, 1) = 1
          GROUP BY audience.id, audience.[Name];
        `)
      const duplicate = (duplicateCandidates.recordset ?? []).find((row: any) => (
        normalizeAudienceName(row.name) === normalizeAudienceName(name)
      ))
      if (duplicate) {
        const existingAudienceId = Number(duplicate.id)
        const existingMemberCount = Number(duplicate.member_count) || 0
        await transaction.rollback()
        return {
          ok: false,
          code: 'AUDIENCE_DUPLICATE',
          message: `Состав «${String(duplicate.name).trim()}» уже существует`,
          existingAudienceId,
          existingMemberCount
        }
      }

      const insertResult = await requestOf(transaction)
        .input('name', sql.NVarChar(200), name)
        .input('short_name', sql.NVarChar(120), shortName)
        .input('code', sql.NVarChar(80), code)
        .input('audience_type', sql.NVarChar(20), type)
        .input('faculty_id', sql.Int, normalizedFacultyId)
        .input('course_no', sql.Int, courseNo)
        .input('education_form_id', sql.Int, lockEducationToPlan ? educationFormIdForWrite : null)
        .input('education_level_id', sql.Int, lockEducationToPlan ? educationLevelIdForWrite : null)
        .input('expected_count', sql.Int, expectedCount)
        .input('scope_type', sql.NVarChar(30), scopeType)
        .input('timetable_id', sql.Int, timetableId)
        .input('subject_id', sql.Int, subjectId)
        .input('num_term', sql.Int, numTerm)
        .input('year_enter', sql.Int, yearEnter)
        .input('parent_audience_id', sql.Int, parentAudienceId)
        .input('source_system', sql.NVarChar(40), sourceSystem)
        .input('external_id', sql.NVarChar(120), externalId)
        .input('is_active', sql.Bit, isActive ? 1 : 0)
        .input('valid_from', sql.DateTime2, toSqlDateTime(input.validFrom))
        .input('valid_to', sql.DateTime2, toSqlDateTime(input.validTo))
        .input('comment', sql.NVarChar(500), comment)
        .query(`
          INSERT INTO ${MSU_SCHED}.Audience (
            [Name], [ShortName], [Code], [AudienceType], faculty_id, course_no,
            education_form_id, education_level_id, expected_count, scope_type,
            timetable_id, subject_id, num_term, year_enter, parent_audience_id, source_system,
            external_id, is_active, valid_from, valid_to, [Comment]
          )
          OUTPUT INSERTED.id
          VALUES (
            @name, @short_name, @code, @audience_type, @faculty_id, @course_no,
            @education_form_id, @education_level_id, @expected_count, @scope_type,
            @timetable_id, @subject_id, @num_term, @year_enter, @parent_audience_id, @source_system,
            @external_id, @is_active, @valid_from, @valid_to, @comment
          )
        `)
      persistedId = Number(insertResult.recordset?.[0]?.id)
    } else if (!reusedCanonicalGroup) {
      await requestOf(transaction)
        .input('id', sql.Int, persistedId)
        .input('name', sql.NVarChar(200), name)
        .input('short_name', sql.NVarChar(120), shortName)
        .input('code', sql.NVarChar(80), code)
        .input('audience_type', sql.NVarChar(20), type)
        .input('faculty_id', sql.Int, normalizedFacultyId)
        .input('course_no', sql.Int, courseNo)
        .input('education_form_id', sql.Int, lockEducationToPlan ? educationFormIdForWrite : null)
        .input('education_level_id', sql.Int, lockEducationToPlan ? educationLevelIdForWrite : null)
        .input('expected_count', sql.Int, expectedCount)
        .input('scope_type', sql.NVarChar(30), scopeType)
        .input('timetable_id', sql.Int, timetableId)
        .input('subject_id', sql.Int, subjectId)
        .input('num_term', sql.Int, numTerm)
        .input('year_enter', sql.Int, yearEnter)
        .input('parent_audience_id', sql.Int, parentAudienceId)
        .input('source_system', sql.NVarChar(40), sourceSystem)
        .input('external_id', sql.NVarChar(120), externalId)
        .input('is_active', sql.Bit, isActive ? 1 : 0)
        .input('valid_from', sql.DateTime2, toSqlDateTime(input.validFrom))
        .input('valid_to', sql.DateTime2, toSqlDateTime(input.validTo))
        .input('comment', sql.NVarChar(500), comment)
        .query(`
          UPDATE ${MSU_SCHED}.Audience
          SET [Name] = @name,
              [ShortName] = @short_name,
              [Code] = @code,
              [AudienceType] = @audience_type,
              faculty_id = @faculty_id,
              course_no = @course_no,
              education_form_id = @education_form_id,
              education_level_id = @education_level_id,
              expected_count = @expected_count,
              scope_type = @scope_type,
              timetable_id = @timetable_id,
              subject_id = @subject_id,
              num_term = @num_term,
              year_enter = @year_enter,
              parent_audience_id = @parent_audience_id,
              source_system = @source_system,
              external_id = @external_id,
              is_active = @is_active,
              valid_from = @valid_from,
              valid_to = @valid_to,
              [Comment] = @comment,
              updated_at = SYSUTCDATETIME()
          WHERE id = @id
        `)
    }

    if (!persistedId) {
      throw new Error('Не удалось сохранить состав слушателей')
    }

    await replaceAudienceMembers(
      transaction,
      persistedId,
      type === 'stream' || type === 'virtual' ? memberIds : memberIds,
      sourceSystem === 'newstud' || type === 'group' ? 'source_group' : 'manual',
      sourceGroupMemberIds,
      individualMemberIds
    )
    await replaceAudienceParts(transaction, persistedId, partAudienceIds)
    const relationInput = type === 'stream'
      ? {
          ...input,
          baseGroupId: null,
          sourceGroupId: null,
          sourceGroupIds: [],
          educPlanId: null,
          subPlanId: null
        }
      : input
    await replaceAudienceSources(transaction, persistedId, relationInput, sourceSystem, externalId)
    await replaceNormalizedAudienceRelations(transaction, persistedId, relationInput, structure)
    await syncAudienceAndParentEducationContexts(transaction, persistedId, !lockEducationToPlan)

    await transaction.commit()

    const detail = await getAudienceById(persistedId)
    if (!detail) throw new Error('Не удалось загрузить сохраненный состав слушателей')
    return { ok: true, audience: detail }
  } catch (error) {
    await transaction.rollback()
    if (error instanceof AudienceValidationError) {
      return { ok: false, code: 'AUDIENCE_VALIDATION', message: error.message }
    }
    throw error
  }
}

export async function saveAudience(
  input: AudienceUpsertInput,
  options: AudienceSaveOptions = {}
): Promise<AudienceDetail> {
  const result = await saveAudienceResult(input, options)
  if (result.ok) return result.audience
  if (result.code === 'AUDIENCE_DUPLICATE') {
    throw new AudienceValidationError(`${result.message}: ${result.existingMemberCount} участника(ов) (ID ${result.existingAudienceId})`)
  }
  throw new AudienceValidationError(result.message)
}

export async function deleteAudience(audienceId: number): Promise<void> {
  if (!(await hasAudienceTables())) return
  const normalizedId = Number(audienceId)
  if (!Number.isFinite(normalizedId) || normalizedId <= 0) return

  const pool = await getDbPool()
  const transaction = new sql.Transaction(pool)
  await transaction.begin()
  try {
    const usageResult = await transaction.request()
      .input('audience_id', sql.Int, normalizedId)
      .query(`
        SELECT COUNT(DISTINCT series_id) AS usage_count
        FROM ${SERIES_AUDIENCE_TABLE} WITH (UPDLOCK, HOLDLOCK)
        WHERE audience_id = @audience_id
      `)
    const usageCount = Number(usageResult.recordset?.[0]?.usage_count) || 0
    if (usageCount > 0) {
      throw new Error(`Состав используется в ${usageCount} занятиях и не может быть удалён`)
    }

    await transaction.request()
      .input('audience_id', sql.Int, normalizedId)
      .query(`DELETE FROM ${MSU_SCHED}.Audience WHERE id = @audience_id`)
    await transaction.commit()
  } catch (error) {
    await transaction.rollback()
    throw error
  }
}

async function getAudienceByCode(code: string): Promise<AudienceDetail | null> {
  const normalizedCode = String(code ?? '').trim()
  if (!normalizedCode) return null

  const pool = await getDbPool()
  const result = await pool.request()
    .input('code', sql.NVarChar(80), normalizedCode)
    .query(`
      SELECT TOP 1 a.id
      FROM ${MSU_SCHED}.Audience AS a
      WHERE a.[Code] = @code;
    `)
  const id = Number(result.recordset?.[0]?.id)
  return Number.isInteger(id) && id > 0 ? getAudienceById(id) : null
}

export async function ensureGroupAudience(args: {
  facultyId: number
  groupId: number
  groupName: string
  studentCount?: number | null
}): Promise<AudienceSummary> {
  const facultyId = Number(args.facultyId)
  const groupId = Number(args.groupId)
  const groupName = String(args.groupName ?? '').trim()
  if (!Number.isFinite(facultyId) || facultyId <= 0 || !Number.isFinite(groupId) || groupId <= 0 || !groupName) {
    throw new Error('Некорректные параметры группы для создания состава')
  }

  const code = `group:${groupId}`
  const existing = await getAudienceByCode(code)
  if (existing) return existing

  try {
    return await saveAudience({
      name: groupName,
      shortName: groupName,
      code,
      type: 'group',
      facultyId,
      courseNo: null,
      sourceSystem: 'newstud',
      externalId: String(groupId),
      sourceGroupId: groupId,
      sourceGroupName: groupName,
      baseGroupId: groupId,
      expectedCount: args.studentCount,
      note: 'Создан автоматически из исходной группы'
    }, { canonicalNewStudGroupId: groupId })
  } catch (error) {
    if (isSqlUniqueConstraintError(error)) {
      const raced = await getAudienceByCode(code)
      if (raced) return raced
    }
    throw error
  }
}

function normalizeCreateGroupSeed(group: AudienceGroupSeed | CreateAudienceFromGroupInput): CreateAudienceFromGroupInput | null {
  const facultyId = Number((group as CreateAudienceFromGroupInput).facultyId)
  const groupId = Number(group.groupId)
  const groupName = String(group.groupName ?? '').trim()

  if (!Number.isFinite(groupId) || groupId <= 0 || !groupName) return null

  return {
    facultyId: Number.isFinite(facultyId) && facultyId > 0 ? facultyId : 0,
    groupId,
    groupName,
    studentCount: group.studentCount ?? null
  }
}

function buildPlanSuggestionOrigin(group: {
  planName?: string | null
  subPlanName?: string | null
  yearEnter?: number | null
  numTerm?: number | null
}): string {
  return [
    group.subPlanName ? `подплан: ${group.subPlanName}` : null,
    group.planName ? `план: ${group.planName}` : null,
    group.yearEnter != null ? `набор ${group.yearEnter}` : null,
    group.numTerm != null ? `семестр ${group.numTerm}` : null
  ]
    .filter(Boolean)
    .join(', ')
}

export async function suggestAudiencesFromPlan(args: {
  facultyId: number
  subjectId?: number | null
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}): Promise<AudiencePlanSuggestion[]> {
  const facultyId = Number(args.facultyId)
  if (!Number.isFinite(facultyId) || facultyId <= 0) return []

  const stored = await listAudiences({ facultyId, type: 'group', query: null })
  const existingGroupIds = new Set(
    stored
      .map((item) => item.baseGroupId)
      .filter((value): value is number => Number.isFinite(Number(value)) && Number(value) > 0)
  )

  const groupsResult = await getGroupsBySubject({
    facultyId,
    subjectId: args.subjectId ?? undefined,
    yearEnter: args.yearEnter ?? undefined,
    planId: args.planId ?? undefined,
    subPlanId: args.subPlanId ?? undefined,
    numTerm: args.numTerm ?? undefined,
    onlyActive: true
  })

  if (!groupsResult.success || !Array.isArray(groupsResult.groups)) return []

  return groupsResult.groups
    .filter((group) => !existingGroupIds.has(group.Group_ID))
    .map((group) => ({
      groupId: group.Group_ID,
      groupName: group.Group_Name,
      facultyId,
      memberCount: group.Active_Students ?? null,
      planId: group.Plan_ID ?? null,
      planName: group.Plan_Name ?? null,
      subPlanId: group.Sub_Plan_ID ?? null,
      subPlanName: group.Sub_Plan_Name ?? null,
      yearEnter: group.Year_Enter ?? null,
      numTerm: group.Num_Term ?? (args.numTerm ?? null)
    }))
    .sort((left, right) => {
      const sizeDelta = (right.memberCount ?? 0) - (left.memberCount ?? 0)
      if (sizeDelta !== 0) return sizeDelta
      return left.groupName.localeCompare(right.groupName, 'ru')
    })
}

export async function createAudienceFromGroup(input: CreateAudienceFromGroupInput): Promise<AudienceSummary> {
  const normalized = normalizeCreateGroupSeed(input)
  const facultyId = Number(input.facultyId)

  if (!normalized || !Number.isFinite(facultyId) || facultyId <= 0) {
    throw new Error('Некорректные параметры для создания состава из группы')
  }

  return ensureGroupAudience({
    facultyId,
    groupId: normalized.groupId,
    groupName: normalized.groupName,
    studentCount: normalized.studentCount ?? null
  })
}

export async function createAudienceFromGroups(input: CreateAudienceFromGroupsInput): Promise<AudienceSummary> {
  const facultyId = Number(input.facultyId)
  if (!Number.isFinite(facultyId) || facultyId <= 0) {
    throw new Error('Некорректный факультет для создания потока')
  }

  const normalizedGroups = input.groups
    .map((group) => normalizeCreateGroupSeed({ ...group, facultyId }))
    .filter((group): group is CreateAudienceFromGroupInput => group != null)

  if (normalizedGroups.length < 2) {
    throw new Error('Для создания потока нужно выбрать минимум две группы')
  }

  const ensuredGroups: AudienceSummary[] = []
  for (const group of normalizedGroups) {
    ensuredGroups.push(await createAudienceFromGroup(group))
  }

  const uniqueChildren = Array.from(new Set(ensuredGroups.map((group) => group.id)))
  const resolvedName = String(input.name ?? '').trim() || normalizedGroups.map((group) => group.groupName).join(' + ')
  const aggregatedCount = ensuredGroups.reduce((sum, group) => sum + (group.plannedMemberCount ?? group.expectedCount ?? 0), 0)
  const noteParts = [
    String(input.note ?? '').trim() || null,
    `Собран из групп: ${normalizedGroups.map((group) => group.groupName).join(', ')}`
  ].filter(Boolean)

  const detail = await saveAudience({
    name: resolvedName,
    shortName: resolvedName,
    type: 'stream',
    facultyId,
    note: noteParts.join('. '),
    sourceSystem: 'manual',
    expectedCount: aggregatedCount > 0 ? aggregatedCount : null,
    memberIds: [],
    partAudienceIds: uniqueChildren
  })

  return detail
}

type AudienceContextKey = {
  timetableId: number | null
  planId: number | null
  subPlanId: number | null
  yearEnter: number | null
  numTerm: number | null
  subjectId: number | null
}

async function findAudienceByExactSourceGroups(
  facultyId: number,
  groupIds: number[],
  context: AudienceContextKey
): Promise<number | null> {
  const safeGroupIds = parseNumericArray(groupIds)
  if (!safeGroupIds.length) return null

  const pool = await getDbPool()
  const result = await pool.request()
    .input('faculty_id', sql.Int, facultyId)
    .input('group_count', sql.Int, safeGroupIds.length)
    .input('timetable_id', sql.Int, context.timetableId)
    .query(`
      WITH desired AS (
        SELECT DISTINCT group_id
        FROM (VALUES ${numericValuesSql(safeGroupIds)}) AS v(group_id)
      ),
      matched AS (
        SELECT groupLink.audience_id
        FROM ${MSU_SCHED}.AudienceGroup AS groupLink
        JOIN ${MSU_SCHED}.Audience a ON a.id = groupLink.audience_id
        JOIN desired d ON d.group_id = groupLink.group_id
        WHERE groupLink.nfirm = @faculty_id
          AND (a.faculty_id = @faculty_id OR a.faculty_id IS NULL)
          AND a.AudienceType = N'stream'
          AND a.source_system = N'manual'
          AND a.[Code] IS NULL
          AND (
            (@timetable_id IS NULL AND a.timetable_id IS NULL)
            OR a.timetable_id = @timetable_id
          )
        GROUP BY groupLink.audience_id
        HAVING COUNT(DISTINCT groupLink.group_id) = @group_count
          AND NOT EXISTS (
            SELECT 1
            FROM ${MSU_SCHED}.AudienceGroup AS otherGroup
            WHERE otherGroup.audience_id = groupLink.audience_id
              AND otherGroup.group_id NOT IN (SELECT group_id FROM desired)
          )
      )
      SELECT TOP 1 a.id
      FROM matched m
      JOIN ${MSU_SCHED}.Audience a ON a.id = m.audience_id
      ORDER BY a.updated_at DESC, a.id DESC
    `)

  const id = Number(result.recordset?.[0]?.id)
  return Number.isFinite(id) && id > 0 ? id : null
}

async function replaceAudienceGroupSources(audienceId: number, groupIds: number[]): Promise<void> {
  const uniqueGroupIds = Array.from(new Set(groupIds.filter((id) => Number.isFinite(id) && id > 0)))
  const pool = await getDbPool()
  const transaction = new sql.Transaction(pool)
  await transaction.begin()

  try {
    await requestOf(transaction)
      .input('audience_id', sql.Int, audienceId)
      .query(`DELETE FROM ${MSU_SCHED}.AudienceSource WHERE audience_id = @audience_id`)

    for (const groupId of uniqueGroupIds) {
      await requestOf(transaction)
        .input('audience_id', sql.Int, audienceId)
        .input('source_key', sql.NVarChar(120), String(groupId))
        .query(`
          INSERT INTO ${MSU_SCHED}.AudienceSource (audience_id, source_system, source_entity, source_key, last_sync_at)
          VALUES (@audience_id, N'newstud', N'group', @source_key, SYSUTCDATETIME())
        `)
    }

    await transaction.commit()
  } catch (error) {
    await transaction.rollback()
    throw error
  }
}

export async function createAudienceFromSourceGroups(input: CreateAudienceFromSourceGroupsInput): Promise<AudienceSummary> {
  const facultyId = Number(input.facultyId)
  if (!Number.isFinite(facultyId) || facultyId <= 0) {
    throw new Error('Некорректный факультет для создания состава слушателей')
  }

  const normalizedGroups = input.groups
    .map((group) => normalizeCreateGroupSeed({ ...group, facultyId }))
    .filter((group): group is CreateAudienceFromGroupInput => group != null)

  const uniqueGroups = Array.from(
    new Map(normalizedGroups.map((group) => [group.groupId, group])).values()
  ).sort((left, right) => left.groupName.localeCompare(right.groupName, 'ru'))

  if (!uniqueGroups.length) {
    throw new Error('Выберите хотя бы одну группу слушателей')
  }

  const groupIds = uniqueGroups.map((group) => group.groupId)
  const exactMemberIds = parseNumericArray(input.memberIds ?? [])
  let memberIds = exactMemberIds
  if (memberIds.length === 0) {
    const sourceStudents: SourceStudentSummary[] = []
    for (const group of uniqueGroups) {
      sourceStudents.push(...await getSourceGroupStudents({ facultyId, groupId: group.groupId }))
    }

    memberIds = Array.from(
      new Set(
        sourceStudents
          .map((student) => Number(student.studentId))
          .filter((studentId) => Number.isFinite(studentId) && studentId > 0)
      )
    )
  }
  const expectedCount = memberIds.length || uniqueGroups.reduce((sum, group) => sum + Math.max(0, Number(group.studentCount ?? 0)), 0)
  const resolvedName = String(input.name ?? '').trim() || uniqueGroups.map((group) => group.groupName).join(' + ')
  const planId = normalizeOptionalId(input.planId)
  const subPlanId = normalizeOptionalId(input.subPlanId)
  const yearEnter = normalizeOptionalId(input.yearEnter)
  const numTerm = normalizeOptionalId(input.numTerm)
  const subjectId = normalizeOptionalId(input.subjectId)
  const timetableId = normalizeOptionalId(input.timetableId)
  const scopeType = input.scopeType ?? 'plan'
  const audienceContext = { timetableId, planId, subPlanId, yearEnter, numTerm, subjectId }
  const existingId = await findAudienceByExactSourceGroups(facultyId, groupIds, audienceContext)

  if (expectedCount <= 0) {
    throw new Error('В выбранных группах нет активных студентов')
  }

  const saved = await saveAudience({
    id: existingId,
    name: resolvedName,
    shortName: resolvedName,
    code: null,
    type: 'stream',
    facultyId,
    sourceSystem: 'manual',
    externalId: null,
    baseGroupId: null,
    sourceGroupId: null,
    sourceGroupIds: groupIds,
    sourceGroupName: null,
    expectedCount: expectedCount > 0 ? expectedCount : null,
    scopeType,
    timetableId,
    educPlanId: planId,
    subPlanId,
    subjectId,
    numTerm,
    yearEnter,
    note: String(input.note ?? '').trim() || `Создано из групп АИС Студент: ${uniqueGroups.map((group) => group.groupName).join(', ')}`,
    memberIds,
    partAudienceIds: []
  })

  await replaceAudienceGroupSources(saved.id, groupIds)

  const detail = await getAudienceById(saved.id)
  if (!detail) {
    throw new Error('Не удалось загрузить созданный состав слушателей')
  }
  return detail
}

function splitKindLabel(kind: AudienceSplitKind): string {
  switch (kind) {
    case 'lecture_stream':
      return 'Лекционный поток'
    case 'seminar_group':
      return 'Семинарская группа'
    case 'lab_group':
      return 'Лабораторная группа'
    case 'subgroup':
      return 'Подгруппа'
    case 'small_group':
      return 'Малый состав'
    case 'elective_group':
      return 'Состав дисциплины по выбору'
    default:
      return 'Расписочный состав'
  }
}

function mapAudienceSummaryFromBatch(
  row: any,
  groupsByAudienceId: Map<number, AudienceGroupBinding[]>,
  sourcesByAudienceId: Map<number, AudienceSourceSummary[]>,
  memberCountByAudienceId: Map<number, number>,
  manualMemberCountByAudienceId: Map<number, number> = new Map(),
  childExpectedCountByAudienceId: Map<number, number> = new Map(),
  childGroupCountByAudienceId: Map<number, number> = new Map()
): AudienceSummary {
  const id = Number(row.id)
  const groups = groupsByAudienceId.get(id) ?? []
  const sources = sourcesByAudienceId.get(id) ?? []
  const actualMemberCount = memberCountByAudienceId.get(id) ?? 0
  const expectedCount = normalizeExpectedCount(row.expected_count)
  const childExpectedCount = childExpectedCountByAudienceId.get(id) ?? 0
  const childGroupCount = childGroupCountByAudienceId.get(id) ?? 0
  const count = calculateAudienceCount({
    type: normalizeAudienceType(row.audience_type),
    expectedCount,
    actualMemberCount,
    childExpectedCount
  })
  const effectiveMemberCount = count.effectiveCount ?? 0
  const sourceGroup = groups[0] ?? null
  const sourceSystem = normalizeOptionalText(row.source_system)
  const comment = normalizeOptionalText(row.comment)

  return {
    id,
    name: String(row.name ?? '').trim(),
    shortName: typeof row.short_name === 'string' && row.short_name.trim() ? row.short_name.trim() : null,
    code: typeof row.code === 'string' && row.code.trim() ? row.code.trim() : null,
    type: normalizeAudienceType(row.audience_type),
    facultyId: row.faculty_id == null ? null : Number(row.faculty_id),
    courseNo: row.course_no == null ? null : Number(row.course_no),
    educationFormId: row.education_form_id == null ? null : Number(row.education_form_id),
    educationFormName: normalizeOptionalText(row.education_form_name),
    educationLevelId: row.education_level_id == null ? null : Number(row.education_level_id),
    educationLevelName: normalizeOptionalText(row.education_level_name),
    sourceSystem,
    externalId: typeof row.external_id === 'string' && row.external_id.trim() ? row.external_id.trim() : null,
    isActive: row.is_active == null ? true : Boolean(row.is_active),
    validFrom: toIsoDateTime(row.valid_from),
    validTo: toIsoDateTime(row.valid_to),
    comment,
    createdAt: toIsoDateTime(row.created_at),
    updatedAt: toIsoDateTime(row.updated_at),
    sourceGroupId: sourceGroup?.groupId ?? (row.base_group_id == null ? null : Number(row.base_group_id)),
    sourceGroupName: sourceGroup?.groupName ?? null,
    baseGroupId: row.base_group_id == null ? null : Number(row.base_group_id),
    memberCount: effectiveMemberCount,
    expectedCount,
    plannedMemberCount: count.plannedCount,
    childGroupCount,
    actualMemberCount,
    effectiveMemberCount,
    manualMemberCount: manualMemberCountByAudienceId.get(id) ?? null,
    scopeType: normalizeScopeType(row.scope_type),
    timetableId: normalizeOptionalId(row.timetable_id),
    educPlanId: normalizeOptionalId(row.educplan_id),
    subPlanId: normalizeOptionalId(row.subplan_id),
    subPlanIds: parseNumericCsv(row.subplan_ids).concat(normalizeOptionalId(row.subplan_id) ?? []).filter((value, index, values) => values.indexOf(value) === index),
    subjectId: normalizeOptionalId(row.subject_id),
    numTerm: normalizeOptionalId(row.num_term),
    yearEnter: normalizeOptionalId(row.year_enter),
    parentAudienceId: normalizeOptionalId(row.parent_audience_id),
    groups,
    sources,
    note: comment,
    isSystem: sourceSystem != null && sourceSystem !== 'manual'
  }
}

function logCompatibleAudiencesTiming(stage: string, startedAt: number, details?: Record<string, unknown>): void {
  if (process.env.NODE_ENV !== 'development') return

  console.log(
    `[listCompatibleAudiencesForSeries] ${stage}: ${(performance.now() - startedAt).toFixed(1)} ms`,
    details ?? ''
  )
}

export async function createAudienceFromStudentSplit(input: CreateAudienceFromStudentSplitInput): Promise<{
  parent: AudienceSummary
  children: AudienceSummary[]
}> {
  const facultyId = Number(input.facultyId)
  if (!Number.isFinite(facultyId) || facultyId <= 0) {
    throw new Error('Некорректный факультет для создания расписочных составов')
  }

  const buckets = (input.buckets ?? [])
    .map((bucket) => ({
      name: String(bucket.name ?? '').trim(),
      kind: bucket.kind,
      memberIds: parseNumericArray(bucket.memberIds)
    }))
    .filter((bucket) => bucket.name && bucket.memberIds.length > 0)

  if (!buckets.length) {
    throw new Error('Нет данных для создания расписочных составов')
  }

  const allMemberIds = parseNumericArray(buckets.flatMap((bucket) => bucket.memberIds))
  if (!allMemberIds.length) {
    throw new Error('Для персонального расписания нужен список студентов')
  }

  const planId = normalizeOptionalId(input.planId)
  const subPlanId = normalizeOptionalId(input.subPlanId)
  const yearEnter = normalizeOptionalId(input.yearEnter)
  const numTerm = normalizeOptionalId(input.numTerm)
  const subjectId = normalizeOptionalId(input.subjectId)
  const timetableId = normalizeOptionalId(input.timetableId)
  const scopeType = input.scopeType ?? 'plan'
  const subjectName = String(input.subjectName ?? '').trim()
  const parentName = String(input.name ?? '').trim()
    || (subjectName ? `${subjectName}: поток` : `Расписочный поток ${yearEnter ?? ''}`.trim())

  const children: AudienceSummary[] = []
  for (let index = 0; index < buckets.length; index += 1) {
    const bucket = buckets[index]
    const kindLabel = splitKindLabel(bucket.kind)
    const childExternalId = `${bucket.kind}:${Date.now()}:${index + 1}`
    const child = await saveAudience({
      name: bucket.name,
      shortName: bucket.name,
      type: 'virtual',
      facultyId,
      sourceSystem: 'virtual_plan_split',
      externalId: childExternalId,
      expectedCount: bucket.memberIds.length,
      scopeType,
      timetableId,
      educPlanId: planId,
      subPlanId,
      subjectId,
      numTerm,
      yearEnter,
      note: `${kindLabel}. Создано из списка активных студентов АИС Студент.`,
      memberIds: bucket.memberIds,
      partAudienceIds: []
    }, {
      automatedCreateIdentity: {
        code: null,
        sourceSystem: 'virtual_plan_split',
        externalId: childExternalId
      }
    })
    children.push(child)
  }

  const parentExternalId = `parent:${Date.now()}`
  const parent = await saveAudience({
    name: parentName,
    shortName: parentName,
    type: 'stream',
    facultyId,
    sourceSystem: 'virtual_plan_split',
    externalId: parentExternalId,
    expectedCount: allMemberIds.length,
    scopeType,
    timetableId,
    educPlanId: planId,
    subPlanId,
    subjectId,
    numTerm,
    yearEnter,
    note: `Родительский поток. Создано дочерних составов: ${children.length}.`,
    memberIds: allMemberIds,
    partAudienceIds: children.map((child) => child.id)
  }, {
    automatedCreateIdentity: {
      code: null,
      sourceSystem: 'virtual_plan_split',
      externalId: parentExternalId
    }
  })

  const linkedChildren: AudienceSummary[] = []
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]
    const bucket = buckets[index]
    const linked = await saveAudience({
      id: child.id,
      name: child.name,
      shortName: child.shortName ?? child.name,
      type: child.type,
      facultyId,
      sourceSystem: 'virtual_plan_split',
      externalId: child.externalId,
      expectedCount: bucket.memberIds.length,
      scopeType,
      timetableId,
      educPlanId: planId,
      subPlanId,
      subjectId,
      numTerm,
      yearEnter,
      parentAudienceId: parent.id,
      note: child.note,
      memberIds: bucket.memberIds,
      partAudienceIds: []
    })
    linkedChildren.push(linked)
  }

  return { parent, children: linkedChildren }
}

export async function createSmallAudienceFromStudents(input: CreateSmallAudienceFromStudentsInput): Promise<AudienceSummary> {
  const facultyId = Number(input.facultyId)
  const name = String(input.name ?? '').trim()
  const memberIds = parseNumericArray(input.memberIds)

  if (!Number.isFinite(facultyId) || facultyId <= 0 || !name) {
    throw new Error('Некорректные параметры для создания малого состава')
  }

  if (!memberIds.length || memberIds.length > 3) {
    throw new Error('Малый состав можно создать только для списка от 1 до 3 студентов')
  }

  const kind = input.kind === 'elective_group' ? 'elective_group' : 'small_group'
  const planId = normalizeOptionalId(input.planId)
  const subPlanId = normalizeOptionalId(input.subPlanId)
  const yearEnter = normalizeOptionalId(input.yearEnter)
  const numTerm = normalizeOptionalId(input.numTerm)
  const subjectId = normalizeOptionalId(input.subjectId)
  const timetableId = normalizeOptionalId(input.timetableId)
  const scopeType = input.scopeType ?? 'plan'
  const kindLabel = splitKindLabel(kind)
  const externalId = `${kind}:${Date.now()}`

  return saveAudience({
    name,
    shortName: name,
    type: 'virtual',
    facultyId,
    sourceSystem: 'virtual_plan_split',
    externalId,
    expectedCount: memberIds.length,
    scopeType,
    timetableId,
    educPlanId: planId,
    subPlanId,
    subjectId,
    numTerm,
    yearEnter,
    note: `${kindLabel}. Создано из списка активных студентов АИС Студент.`,
    memberIds,
    partAudienceIds: []
  }, {
    automatedCreateIdentity: {
      code: null,
      sourceSystem: 'virtual_plan_split',
      externalId
    }
  })
}

export async function createAudienceManual(input: CreateAudienceManualInput): Promise<AudienceSummary> {
  const facultyId = Number(input.facultyId)
  const name = String(input.name ?? '').trim()
  const type = input.type === 'stream' ? 'stream' : 'virtual'

  if (!Number.isFinite(facultyId) || facultyId <= 0 || !name) {
    throw new Error('Некорректные параметры для ручного создания состава')
  }

  const expectedCount = input.expectedCount == null ? null : Number(input.expectedCount)
  const detail = await saveAudience({
    name,
    shortName: name,
    type,
    facultyId,
    note: String(input.note ?? '').trim() || null,
    sourceSystem: 'manual',
    expectedCount,
    memberIds: [],
    partAudienceIds: []
  })

  return detail
}

export async function searchAudienceOptions(args: {
  facultyId: number
  query?: string | null
  type?: 'all' | 'group' | 'subgroup' | 'stream' | 'virtual' | null
  subjectId?: number | null
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}): Promise<AudienceOption[]> {
  const facultyId = Number(args.facultyId)
  if (!Number.isFinite(facultyId) || facultyId <= 0) return []

  const stored = await listAudiences({ facultyId, type: args.type ?? 'all', query: args.query ?? null })
  const options: AudienceOption[] = stored.map((item) => ({ ...item, isSyntheticGroupCandidate: false }))
  if (!args.type || args.type === 'all' || args.type === 'group') {
    const suggestions = await suggestAudiencesFromPlan({
      facultyId,
      subjectId: args.subjectId ?? undefined,
      yearEnter: args.yearEnter ?? undefined,
      planId: args.planId ?? undefined,
      subPlanId: args.subPlanId ?? undefined,
      numTerm: args.numTerm ?? undefined
    })

    for (const suggestion of suggestions) {
      options.push({
        id: -suggestion.groupId,
        name: suggestion.groupName,
        shortName: suggestion.groupName,
        code: `group:${suggestion.groupId}`,
        type: 'group',
        facultyId,
        courseNo: null,
        educationFormId: null,
        educationFormName: null,
        educationLevelId: null,
        educationLevelName: null,
        sourceSystem: 'newstud',
        externalId: String(suggestion.groupId),
        isActive: true,
        validFrom: null,
        validTo: null,
        comment: buildPlanSuggestionOrigin(suggestion) || 'Рекомендация из плана',
        createdAt: null,
        updatedAt: null,
        sourceGroupId: suggestion.groupId,
        sourceGroupName: suggestion.groupName,
        baseGroupId: suggestion.groupId,
        memberCount: suggestion.memberCount,
        expectedCount: null,
        plannedMemberCount: suggestion.memberCount,
        actualMemberCount: suggestion.memberCount,
        effectiveMemberCount: suggestion.memberCount ?? 0,
        scopeType: null,
        timetableId: null,
        educPlanId: suggestion.planId,
        subPlanId: suggestion.subPlanId,
        subPlanIds: suggestion.subPlanId ? [suggestion.subPlanId] : [],
        subjectId: null,
        numTerm: suggestion.numTerm,
        yearEnter: suggestion.yearEnter,
        parentAudienceId: null,
        groups: [{ groupId: suggestion.groupId, groupName: suggestion.groupName, studentCount: suggestion.memberCount }],
        sources: [],
        note: 'Рекомендация из плана',
        isSystem: true,
        isSyntheticGroupCandidate: true
      })
    }
  }

  return options.sort((left, right) => left.name.localeCompare(right.name, 'ru'))
}

export async function getSeriesAudiences(seriesId: number): Promise<AudienceSummary[]> {
  if (!(await hasAudienceTables())) return []
  const normalizedSeriesId = Number(seriesId)
  if (!Number.isFinite(normalizedSeriesId) || normalizedSeriesId <= 0) return []

  const pool = await getDbPool()
  const result = await pool.request()
    .input('series_id', sql.Int, normalizedSeriesId)
    .query(`
      SELECT
        a.id,
        a.[Name] AS name,
        a.[ShortName] AS short_name,
        a.[Code] AS code,
        a.[AudienceType] AS audience_type,
        a.faculty_id,
        a.course_no,
        a.education_form_id,
        a.education_level_id,
        (SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.group_id) END FROM ${MSU_SCHED}.AudienceGroup AS link WHERE link.audience_id = a.id) AS base_group_id,
        a.expected_count,
        a.scope_type,
        a.timetable_id,
        (
          SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.plan_id) END
          FROM ${MSU_SCHED}.AudiencePlan AS link
          WHERE link.audience_id = a.id
        ) AS educplan_id,
        (
          SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.subplan_id) END
          FROM ${MSU_SCHED}.AudienceSubplan AS link
          WHERE link.audience_id = a.id
        ) AS subplan_id,
        a.subject_id,
        a.num_term,
        a.year_enter,
        a.parent_audience_id,
        a.source_system,
        a.external_id,
        a.is_active,
        a.valid_from,
        a.valid_to,
        a.[Comment] AS comment,
        a.created_at,
        a.updated_at,
        sa.role_type
      FROM ${SERIES_AUDIENCE_TABLE} sa
      JOIN ${MSU_SCHED}.Audience a ON a.id = sa.audience_id
      WHERE sa.series_id = @series_id
      ORDER BY CASE WHEN sa.role_type = N'primary' THEN 0 ELSE 1 END, a.[Name]
    `)

  const items: AudienceSummary[] = []
  for (const row of result.recordset || []) {
    items.push(await mapAudienceSummary(pool, row))
  }
  return items
}

export async function getSeriesAudienceSelections(seriesId: number): Promise<AudienceSummary[]> {
  if (!(await hasAudienceTables())) return []
  const normalizedSeriesId = Number(seriesId)
  if (!Number.isFinite(normalizedSeriesId) || normalizedSeriesId <= 0) return []

  const pool = await getDbPool()
  const result = await pool.request()
    .input('series_id', sql.Int, normalizedSeriesId)
    .query(getFetchSeriesAudienceSelectionsSql())

  const rows = result.recordset || []
  const memberCounts = new Map<number, number>(rows.map((row: any) => [
    Number(row.id),
    Math.max(0, Number(row.actual_member_count) || 0)
  ]))

  return rows.map((row: any) => mapAudienceSummaryFromBatch(
    row,
    new Map(),
    new Map(),
    memberCounts
  ))
}

async function validateSeriesAudienceEducationCompatibility(
  executor: DbExecutor,
  seriesId: number,
  audienceIds: number[]
): Promise<void> {
  const ids = parseNumericArray(audienceIds)
  if (!ids.length) return

  const metadataColumns = await getSeriesMetadataColumns()
  const seriesEducation = await resolveSeriesEducationLevel(seriesId, executor)
  if (seriesEducation.status !== 'resolved' && !metadataColumns.formEducId) return

  const desiredValues = numericValuesSql(ids)
  const result = await requestOf(executor)
    .input('series_id', sql.Int, seriesId)
    .query(`
      WITH desired(audience_id) AS (
        SELECT audience_id FROM (VALUES ${desiredValues}) AS ids(audience_id)
      )
      SELECT
        ${metadataColumns.formEducId ? 's.form_educ_id' : 'CAST(NULL AS INT)'} AS series_form_id,
        series_form.[name] AS series_form_name,
        audience.id AS audience_id,
        audience.[Name] AS audience_name,
        audience.[AudienceType] AS audience_type,
        parent_group.id AS valid_parent_group_id,
        COALESCE(audience.education_level_id, inherited_context.education_level_id) AS audience_level_id,
        audience_level.[name] AS audience_level_name,
        COALESCE(audience.education_form_id, inherited_context.education_form_id) AS audience_form_id,
        audience_form.[name] AS audience_form_name
      FROM desired
      INNER JOIN ${MSU_SCHED}.Series AS s
        ON s.id = @series_id
      INNER JOIN ${MSU_SCHED}.Audience AS audience
        ON audience.id = desired.audience_id
      ${joinSubgroupStudyContext('audience')}
      LEFT JOIN ${MSU_SCHED}.Educ_Form AS series_form
        ON series_form.id = ${metadataColumns.formEducId ? 's.form_educ_id' : 'NULL'}
      LEFT JOIN ${MSU_SCHED}.Educ_Level AS audience_level
        ON audience_level.id = COALESCE(audience.education_level_id, inherited_context.education_level_id)
      LEFT JOIN ${MSU_SCHED}.Educ_Form AS audience_form
        ON audience_form.id = COALESCE(audience.education_form_id, inherited_context.education_form_id)
      ORDER BY audience.[Name]
    `)

  for (const row of result.recordset || []) {
    // Поток является объединением фактических групп и закономерно может иметь
    // mixed-контекст. Уровень/форма здесь являются описанием участников, а не
    // запретом на привязку потока к занятию.
    if (String(row.audience_type) === 'stream') continue
    if (row.audience_type === 'subgroup' && row.valid_parent_group_id == null) {
      throw new Error(`У подгруппы «${row.audience_name}» нет активной родительской группы в этом расписании.`)
    }
    const compatibility = evaluateSeriesAudienceEducationCompatibility({
      seriesLevel: { id: seriesEducation.educationLevelId, name: seriesEducation.educationLevelName },
      seriesForm: { id: row.series_form_id == null ? null : Number(row.series_form_id), name: normalizeOptionalText(row.series_form_name) },
      audienceLevel: { id: row.audience_level_id == null ? null : Number(row.audience_level_id), name: normalizeOptionalText(row.audience_level_name) },
      audienceForm: { id: row.audience_form_id == null ? null : Number(row.audience_form_id), name: normalizeOptionalText(row.audience_form_name) }
    })

    if (!compatibility.compatible) {
      const audienceName = normalizeOptionalText(row.audience_name) ?? `ID ${row.audience_id}`
      throw new Error(`Несовместимый состав "${audienceName}": ${compatibility.label}`)
    }
  }
}

export async function syncSeriesAudiences(executor: DbExecutor, args: SyncSeriesAudienceArgs): Promise<void> {
  if (!(await hasAudienceTables())) return

  const seriesId = Number(args.seriesId)
  if (!Number.isFinite(seriesId) || seriesId <= 0) return

  const audienceIds = parseNumericArray(args.audienceIds)
  const fallbackGroups = audienceIds.length > 0 ? [] : (args.fallbackGroups ?? []).filter((group) => {
    const groupId = Number(group.groupId)
    const facultyId = Number(group.facultyId)
    return Number.isFinite(groupId) && groupId > 0 && Number.isFinite(facultyId) && facultyId > 0 && String(group.groupName ?? '').trim()
  })

  const resolvedAudienceIds = [...audienceIds]
  for (const fallbackGroup of fallbackGroups) {
    const ensured = await ensureGroupAudience(fallbackGroup)
    if (!resolvedAudienceIds.includes(ensured.id)) {
      resolvedAudienceIds.push(ensured.id)
    }
  }

  await validateSeriesAudienceEducationCompatibility(executor, seriesId, resolvedAudienceIds)

  await requestOf(executor)
    .input('series_id', sql.Int, seriesId)
    .query(`
      DELETE FROM ${SERIES_AUDIENCE_CHECK_TABLE} WHERE series_id = @series_id;
      DELETE FROM ${SERIES_AUDIENCE_TABLE} WHERE series_id = @series_id;
    `)

  for (let index = 0; index < resolvedAudienceIds.length; index += 1) {
    await requestOf(executor)
      .input('series_id', sql.Int, seriesId)
      .input('audience_id', sql.Int, resolvedAudienceIds[index])
      .input('role_type', sql.NVarChar(30), index === 0 ? 'primary' : 'secondary')
      .query(`
        INSERT INTO ${SERIES_AUDIENCE_TABLE} (series_id, audience_id, role_type)
        VALUES (@series_id, @audience_id, @role_type)
      `)
  }

  for (const audienceId of resolvedAudienceIds) {
    const audience = await getAudienceById(audienceId)
    if (!audience) continue

    const checks = buildPassiveChecks(audience)
    for (const check of checks) {
      await requestOf(executor)
        .input('series_id', sql.Int, seriesId)
        .input('audience_id', sql.Int, audienceId)
        .input('check_type', sql.NVarChar(80), check.checkType)
        .input('severity', sql.NVarChar(20), check.severity as AudienceSeverity)
        .input('CheckMessage', sql.NVarChar(500), check.message)
        .input('details_json', sql.NVarChar(sql.MAX), check.detailsJson)
        .query(`
          INSERT INTO ${SERIES_AUDIENCE_CHECK_TABLE} (series_id, audience_id, check_type, severity, CheckMessage, details_json)
          VALUES (@series_id, @audience_id, @check_type, @severity, @CheckMessage, @details_json)
        `)
    }
  }
}

/**
 * For a PlanLoad-backed series x_Series_Audience stores canonical compositions.
 * Technical per-load projections are folded into their parent Audience, while
 * x_Series_PlanLoad keeps the per-subplan projection required for coverage.
 */
export async function syncSeriesAudiencesFromPlanLoads(
  executor: DbExecutor,
  seriesIdValue: number
): Promise<void> {
  if (!(await hasAudienceTables())) return
  const seriesId = Number(seriesIdValue)
  if (!Number.isFinite(seriesId) || seriesId <= 0) return

  await requestOf(executor)
    .input('series_id', sql.Int, seriesId)
    .query(`
      SET NOCOUNT ON;

      DELETE FROM ${SERIES_AUDIENCE_CHECK_TABLE}
      WHERE series_id = @series_id;

      DELETE FROM ${SERIES_AUDIENCE_TABLE}
      WHERE series_id = @series_id;

      ;WITH CanonicalAudiences AS
      (
        SELECT
          COALESCE(audience.parent_audience_id, link.audience_id) AS audience_id
        FROM ${MSU_SCHED}.x_Series_PlanLoad AS link
        INNER JOIN ${MSU_SCHED}.Audience AS audience ON audience.id = link.audience_id
        WHERE link.series_id = @series_id
          AND link.audience_id IS NOT NULL
        GROUP BY COALESCE(audience.parent_audience_id, link.audience_id)
      ),
      OrderedAudiences AS
      (
        SELECT
          audience_id,
          ROW_NUMBER() OVER (ORDER BY audience_id) AS audience_order
        FROM CanonicalAudiences
      )
      INSERT INTO ${SERIES_AUDIENCE_TABLE} (series_id, audience_id, role_type)
      SELECT
        @series_id,
        audience_id,
        CASE WHEN audience_order = 1 THEN N'primary' ELSE N'secondary' END
      FROM OrderedAudiences;

      IF EXISTS
      (
        SELECT COALESCE(audience.parent_audience_id, link.audience_id)
        FROM ${MSU_SCHED}.x_Series_PlanLoad AS link
        INNER JOIN ${MSU_SCHED}.Audience AS audience ON audience.id = link.audience_id
        WHERE link.series_id = @series_id AND link.audience_id IS NOT NULL
        EXCEPT
        SELECT xsa.audience_id
        FROM ${SERIES_AUDIENCE_TABLE} AS xsa
        WHERE xsa.series_id = @series_id
      )
      OR EXISTS
      (
        SELECT xsa.audience_id
        FROM ${SERIES_AUDIENCE_TABLE} AS xsa
        WHERE xsa.series_id = @series_id
        EXCEPT
        SELECT COALESCE(audience.parent_audience_id, link.audience_id)
        FROM ${MSU_SCHED}.x_Series_PlanLoad AS link
        INNER JOIN ${MSU_SCHED}.Audience AS audience ON audience.id = link.audience_id
        WHERE link.series_id = @series_id AND link.audience_id IS NOT NULL
      )
      BEGIN
        THROW 51001, N'x_Series_Audience is not synchronized with canonical PlanLoad compositions.', 1;
      END;
    `)

  const linkedAudiences = await requestOf(executor)
    .input('series_id', sql.Int, seriesId)
    .query(`
      SELECT audience_id
      FROM ${SERIES_AUDIENCE_TABLE}
      WHERE series_id = @series_id
    `)
  await validateSeriesAudienceEducationCompatibility(
    executor,
    seriesId,
    parseNumericArray((linkedAudiences.recordset || []).map((row: any) => row.audience_id))
  )
}
