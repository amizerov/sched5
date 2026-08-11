'use server'

import { readFile } from 'fs/promises'
import path from 'path'
import { getSessionFromCookies } from '@/lib/auth/session'
import { getDbPool, sql } from '@/lib/db'

const EMBEDDING_SERVICE_URL = (process.env.EMBEDDING_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')
const DEFAULT_UNMATCHED_PAGE_SIZE = 20
const MAX_UNMATCHED_PAGE_SIZE = 100

export type SemanticHealth = {
  ok: boolean
  status?: string
  model?: string
  device?: string
  title_count?: number
  vector_count?: number
  dimension?: number
  error?: string
  details?: string
}

export type SemanticSubjectRef = {
  subject_id: number
  nfirm: number | null
}

export type SemanticSearchResult = {
  rank: number
  name: string
  normalized_name: string
  match_type: 'exact' | 'semantic'
  semantic_score: number | null
  part: number | null
  part_relation: 'same' | 'conflict' | 'candidate_unspecified' | 'query_unspecified'
  subject_count: number
  nfirm_count: number
  subjects: SemanticSubjectRef[]
}

export type SemanticSearchResponse = {
  query: string
  normalized_query: string
  query_part: number | null
  exact_found: boolean
  semantic_searched: boolean
  result_count: number
  results: SemanticSearchResult[]
}

export type SemanticSearchActionResult =
  | { ok: true; data: SemanticSearchResponse; elapsedMs: number }
  | { ok: false; error: string; details?: string; elapsedMs: number }

export type UnmatchedSubjectSortColumn = 'faculty' | 'subject'
export type UnmatchedSubjectSortDirection = 'asc' | 'desc'

export type UnmatchedSubjectRow = {
  facultyId: number | null
  facultyName: string | null
  facultyShortName: string | null
  subjectName: string
}

export type UnmatchedSubjectFaculty = {
  id: number
  shortName: string | null
}

export type GetUnmatchedSubjectsInput = {
  search?: string
  facultyId?: number | null
  sortColumn?: UnmatchedSubjectSortColumn
  sortDirection?: UnmatchedSubjectSortDirection
  page?: number
  pageSize?: number
}

export type GetUnmatchedSubjectsResponse = {
  rows: UnmatchedSubjectRow[]
  faculties: UnmatchedSubjectFaculty[]
  total: number
  page: number
  pageSize: number
  pageCount: number
}

export type GetUnmatchedSubjectsActionResult =
  | { ok: true; data: GetUnmatchedSubjectsResponse }
  | { ok: false; error: string; details?: string }

export type SubjectUsagePair = {
  subjectId: number
  nfirm: number
}

export type SubjectUsageTargetFaculty = {
  id: number | null
  name: string | null
  lastYear: number | null
  activityCount: number
}

export type SubjectUsageTeacher = {
  id: number
  name: string | null
  lastYear: number | null
  activityCount: number
}

export type SubjectUsageSummary = {
  subjectId: number
  nfirm: number
  subjectName: string | null
  lastYear: number | null
  lastEducYear: string | null
  lastTargetFacultyId: number | null
  lastTargetFacultyName: string | null
  activityCount: number
  teacherCount: number
  targetFacultyCount: number
  educYearCount: number
  usedOnSourceFaculty: boolean | null
  targetFaculties: SubjectUsageTargetFaculty[]
  teachers: SubjectUsageTeacher[]
}

export type SubjectUsageDetailRow = {
  subjectId: number
  nfirm: number
  subjectName: string | null
  educYearId: number | null
  educYear: string | null
  startYear: number | null
  teacherId: number | null
  teacherName: string | null
  sourceFacultyId: number | null
  sourceFacultyName: string | null
  targetFacultyId: number | null
  targetFacultyName: string | null
  activityTypeId: number | null
  activityName: string | null
  course: number | null
  term: number | null
  hoursPerWeek: number | null
  hoursPerTerm: number | null
  budgetStudents: number | null
  paidStudents: number | null
  groupCount: number | null
  planFact: number | null
}

export type GetSubjectUsageSummariesActionResult =
  | { ok: true; data: SubjectUsageSummary[] }
  | { ok: false; error: string; details?: string }

export type GetSubjectUsageDetailsActionResult =
  | { ok: true; data: SubjectUsageDetailRow[] }
  | { ok: false; error: string; details?: string }

const sqlFilePromises = new Map<string, Promise<string>>()

async function requireSession() {
  const session = await getSessionFromCookies()
  if (!session?.userId) {
    throw new Error('Требуется войти в систему.')
  }
}

async function readResponseJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null

  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function errorDetails(payload: unknown): string | undefined {
  if (!payload) return undefined
  if (typeof payload === 'string') return payload
  if (typeof payload === 'object') {
    try {
      return JSON.stringify(payload, null, 2)
    } catch {
      return String(payload)
    }
  }
  return String(payload)
}

async function loadSqlFile(filename: string): Promise<string> {
  if (process.env.NODE_ENV === 'development') {
    return readFile(path.join(process.cwd(), 'sql', filename), 'utf8')
  }

  const existing = sqlFilePromises.get(filename)
  if (existing) return existing

  const promise = readFile(path.join(process.cwd(), 'sql', filename), 'utf8')
  sqlFilePromises.set(filename, promise)
  return promise
}

function stripTrailingOrderBy(source: string): string {
  const trimmed = source.trim().replace(/;+$/g, '')
  const marker = '\nORDER BY'
  const upper = trimmed.toUpperCase()
  const index = upper.lastIndexOf(marker)

  return index >= 0 ? trimmed.slice(0, index).trim() : trimmed
}

function escapeLike(value: string): string {
  return value.replace(/([~%_\[\]])/g, '~$1')
}

function normalizePageSize(value: number | undefined): number {
  const parsed = Math.trunc(Number(value))
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_UNMATCHED_PAGE_SIZE
  return Math.min(MAX_UNMATCHED_PAGE_SIZE, parsed)
}

function normalizePage(value: number | undefined): number {
  const parsed = Math.trunc(Number(value))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
}

function normalizeFacultyId(value: number | null | undefined): number | null {
  const parsed = Math.trunc(Number(value))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function nullableNumber(value: unknown): number | null {
  if (value == null) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function nullableString(value: unknown): string | null {
  if (value == null) return null
  const text = String(value).trim()
  return text || null
}

function nullableBoolean(value: unknown): boolean | null {
  if (value == null) return null
  return Boolean(value)
}

function normalizeSubjectUsagePairs(pairs: SubjectUsagePair[] | undefined): SubjectUsagePair[] {
  const unique = new Map<string, SubjectUsagePair>()

  for (const pair of pairs ?? []) {
    const subjectId = Math.trunc(Number(pair.subjectId))
    const nfirm = Math.trunc(Number(pair.nfirm))
    if (!Number.isFinite(subjectId) || subjectId <= 0) continue
    if (!Number.isFinite(nfirm) || nfirm <= 0) continue
    unique.set(`${subjectId}:${nfirm}`, { subjectId, nfirm })
  }

  return Array.from(unique.values()).slice(0, 100)
}

function subjectUsagePairsXml(pairs: SubjectUsagePair[]): string {
  return `<pairs>${pairs.map((pair) => (
    `<pair subjectId="${pair.subjectId}" nfirm="${pair.nfirm}" />`
  )).join('')}</pairs>`
}

function unmatchedSubjectsOrderBy(
  column: UnmatchedSubjectSortColumn | undefined,
  direction: UnmatchedSubjectSortDirection | undefined
): string {
  const dir = direction === 'desc' ? 'DESC' : 'ASC'

  if (column === 'faculty') {
    return `CASE WHEN faculty_id IS NULL THEN 1 ELSE 0 END, faculty_id ${dir}, subject_name ASC`
  }

  return `subject_name ${dir}, CASE WHEN faculty_id IS NULL THEN 1 ELSE 0 END, faculty_id ASC`
}

export async function getUnmatchedSubjects(input: GetUnmatchedSubjectsInput = {}): Promise<GetUnmatchedSubjectsActionResult> {
  await requireSession()

  const baseSql = stripTrailingOrderBy(await loadSqlFile('get_unmatched_subjects.sql'))
  const search = escapeLike(String(input.search ?? '').trim().slice(0, 400))
  const facultyId = normalizeFacultyId(input.facultyId)
  const page = normalizePage(input.page)
  const pageSize = normalizePageSize(input.pageSize)
  const offset = (page - 1) * pageSize
  const orderBy = unmatchedSubjectsOrderBy(input.sortColumn, input.sortDirection)

  try {
    const pool = await getDbPool()
    const result = await pool.request()
      .input('search', sql.NVarChar(400), search)
      .input('faculty_id', sql.Int, facultyId)
      .input('offset', sql.Int, offset)
      .input('page_size', sql.Int, pageSize)
      .query(`
        SELECT source.faculty_id, source.faculty_name, source.faculty_short_name, source.subject_name
        INTO #unmatched_subjects
        FROM (
          ${baseSql}
        ) AS source;

        SELECT COUNT_BIG(1) AS total_count
        FROM #unmatched_subjects
        WHERE (@search = N'' OR subject_name LIKE N'%' + @search + N'%' ESCAPE N'~')
          AND (@faculty_id IS NULL OR faculty_id = @faculty_id);

        SELECT DISTINCT faculty_id, faculty_short_name
        FROM #unmatched_subjects
        WHERE faculty_id IS NOT NULL
          AND (@search = N'' OR subject_name LIKE N'%' + @search + N'%' ESCAPE N'~')
        ORDER BY faculty_id;

        SELECT faculty_id, faculty_name, faculty_short_name, subject_name
        FROM #unmatched_subjects
        WHERE (@search = N'' OR subject_name LIKE N'%' + @search + N'%' ESCAPE N'~')
          AND (@faculty_id IS NULL OR faculty_id = @faculty_id)
        ORDER BY ${orderBy}
        OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
      `)

    const recordsets = result.recordsets as any[]
    const totalRaw = recordsets[0]?.[0]?.total_count
    const total = Number(totalRaw ?? 0)
    const rowsRaw: any[] = recordsets[2] ?? []
    const facultyRowsRaw: any[] = recordsets[1] ?? []
    const rows = rowsRaw.map((row: any): UnmatchedSubjectRow => ({
      facultyId: Number.isFinite(Number(row.faculty_id)) ? Number(row.faculty_id) : null,
      facultyName: String(row.faculty_name ?? '').trim() || null,
      facultyShortName: String(row.faculty_short_name ?? '').trim() || null,
      subjectName: String(row.subject_name ?? '').trim()
    })).filter((row: UnmatchedSubjectRow) => row.subjectName)
    const faculties = facultyRowsRaw
      .map((row: any): UnmatchedSubjectFaculty | null => {
        const id = Number(row.faculty_id)
        if (!Number.isFinite(id) || id <= 0) return null
        return {
          id,
          shortName: String(row.faculty_short_name ?? '').trim() || null
        }
      })
      .filter((value): value is UnmatchedSubjectFaculty => value != null)

    return {
      ok: true,
      data: {
        rows,
        faculties,
        total,
        page,
        pageSize,
        pageCount: Math.max(1, Math.ceil(total / pageSize))
      }
    }
  } catch (error) {
    return {
      ok: false,
      error: 'Не удалось загрузить предметы без точного соответствия.',
      details: error instanceof Error ? error.message : String(error)
    }
  }
}

export async function getSubjectUsageSummaries(input: {
  pairs: SubjectUsagePair[]
  sourceFacultyId?: number | null
}): Promise<GetSubjectUsageSummariesActionResult> {
  await requireSession()

  const pairs = normalizeSubjectUsagePairs(input.pairs)
  if (!pairs.length) return { ok: true, data: [] }

  try {
    const pool = await getDbPool()
    const query = await loadSqlFile('get_subject_usage_summary.sql')
    const result = await pool.request()
      .input('pairs_xml', sql.NVarChar(sql.MAX), subjectUsagePairsXml(pairs))
      .input('subject_id', sql.Int, null)
      .input('nfirm', sql.Int, null)
      .input('source_nfirm', sql.Int, normalizeFacultyId(input.sourceFacultyId))
      .query(query)

    const recordsets = result.recordsets as any[]
    const summaryRows: any[] = recordsets[0] ?? []
    const targetRows: any[] = recordsets[1] ?? []
    const teacherRows: any[] = recordsets[2] ?? []

    const summaries = new Map<string, SubjectUsageSummary>()
    for (const row of summaryRows) {
      const subjectId = Number(row.subject_id)
      const nfirm = Number(row.nfirm)
      if (!Number.isFinite(subjectId) || !Number.isFinite(nfirm)) continue

      summaries.set(`${subjectId}:${nfirm}`, {
        subjectId,
        nfirm,
        subjectName: nullableString(row.subject_name),
        lastYear: nullableNumber(row.last_year),
        lastEducYear: nullableString(row.last_educ_year),
        lastTargetFacultyId: nullableNumber(row.last_target_faculty_id),
        lastTargetFacultyName: nullableString(row.last_target_faculty_name),
        activityCount: Number(row.activity_count ?? 0),
        teacherCount: Number(row.teacher_count ?? 0),
        targetFacultyCount: Number(row.target_faculty_count ?? 0),
        educYearCount: Number(row.educ_year_count ?? 0),
        usedOnSourceFaculty: nullableBoolean(row.used_on_source_faculty),
        targetFaculties: [],
        teachers: []
      })
    }

    for (const row of targetRows) {
      const key = `${Number(row.subject_id)}:${Number(row.nfirm)}`
      const summary = summaries.get(key)
      if (!summary) continue

      summary.targetFaculties.push({
        id: nullableNumber(row.target_faculty_id),
        name: nullableString(row.target_faculty_name),
        lastYear: nullableNumber(row.last_year),
        activityCount: Number(row.activity_count ?? 0)
      })
    }

    for (const row of teacherRows) {
      const key = `${Number(row.subject_id)}:${Number(row.nfirm)}`
      const summary = summaries.get(key)
      const teacherId = Number(row.teacher_id)
      if (!summary || !Number.isFinite(teacherId)) continue

      summary.teachers.push({
        id: teacherId,
        name: nullableString(row.teacher_name),
        lastYear: nullableNumber(row.last_year),
        activityCount: Number(row.activity_count ?? 0)
      })
    }

    return { ok: true, data: Array.from(summaries.values()) }
  } catch (error) {
    return {
      ok: false,
      error: 'Не удалось загрузить контекст использования предметов в Педнагрузке.',
      details: error instanceof Error ? error.message : String(error)
    }
  }
}

export async function getSubjectUsageDetails(input: SubjectUsagePair): Promise<GetSubjectUsageDetailsActionResult> {
  await requireSession()

  const [pair] = normalizeSubjectUsagePairs([input])
  if (!pair) {
    return {
      ok: false,
      error: 'Некорректная пара Subject_ID/NFirm для загрузки истории.'
    }
  }

  try {
    const pool = await getDbPool()
    const query = await loadSqlFile('get_subject_usage_details.sql')
    const result = await pool.request()
      .input('subject_id', sql.Int, pair.subjectId)
      .input('nfirm', sql.Int, pair.nfirm)
      .query(query)

    const rows = result.recordset.map((row: any): SubjectUsageDetailRow => ({
      subjectId: Number(row.subject_id),
      nfirm: Number(row.subject_nfirm),
      subjectName: nullableString(row.subject_name),
      educYearId: nullableNumber(row.educ_year_id),
      educYear: nullableString(row.educ_year),
      startYear: nullableNumber(row.start_year),
      teacherId: nullableNumber(row.teacher_id),
      teacherName: nullableString(row.teacher_name),
      sourceFacultyId: nullableNumber(row.source_faculty_id),
      sourceFacultyName: nullableString(row.source_faculty_name),
      targetFacultyId: nullableNumber(row.target_faculty_id),
      targetFacultyName: nullableString(row.target_faculty_name),
      activityTypeId: nullableNumber(row.activity_type_id),
      activityName: nullableString(row.activity_name),
      course: nullableNumber(row.Course),
      term: nullableNumber(row.Term),
      hoursPerWeek: nullableNumber(row.Quan_Hour_Week),
      hoursPerTerm: nullableNumber(row.Quan_Hour_Term),
      budgetStudents: nullableNumber(row.Quan_Budget_Stud),
      paidStudents: nullableNumber(row.Quan_Pay_Stud),
      groupCount: nullableNumber(row.Quan_Group),
      planFact: nullableNumber(row.Plan_Fact)
    }))

    return { ok: true, data: rows }
  } catch (error) {
    return {
      ok: false,
      error: 'Не удалось загрузить историю использования предмета в Педнагрузке.',
      details: error instanceof Error ? error.message : String(error)
    }
  }
}

export async function getSemanticSearchHealth(): Promise<SemanticHealth> {
  await requireSession()

  try {
    const response = await fetch(`${EMBEDDING_SERVICE_URL}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000)
    })
    const payload = await readResponseJson(response)

    if (!response.ok || !payload || typeof payload !== 'object') {
      return {
        ok: false,
        error: `Embedding service недоступен (HTTP ${response.status}).`,
        details: errorDetails(payload)
      }
    }

    const health = payload as Omit<SemanticHealth, 'ok'>
    return { ok: true, ...health }
  } catch (error) {
    return {
      ok: false,
      error: 'Не удалось подключиться к embedding-service.',
      details: error instanceof Error ? error.message : String(error)
    }
  }
}

export async function searchSemanticSubjects(input: {
  query: string
  topK?: number
  forceSemantic?: boolean
}): Promise<SemanticSearchActionResult> {
  await requireSession()

  const startedAt = performance.now()
  const query = input.query.trim()
  const topK = Math.min(100, Math.max(1, Math.trunc(input.topK ?? 20)))

  if (!query) {
    return {
      ok: false,
      error: 'Введите название предмета.',
      elapsedMs: performance.now() - startedAt
    }
  }

  if (query.length > 1000) {
    return {
      ok: false,
      error: 'Название слишком длинное: максимум 1000 символов.',
      elapsedMs: performance.now() - startedAt
    }
  }

  try {
    const response = await fetch(`${EMBEDDING_SERVICE_URL}/search-subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        top_k: topK,
        force_semantic: Boolean(input.forceSemantic)
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(30000)
    })

    const payload = await readResponseJson(response)
    const elapsedMs = performance.now() - startedAt

    if (!response.ok || !payload || typeof payload !== 'object') {
      return {
        ok: false,
        error: `Поиск завершился ошибкой (HTTP ${response.status}).`,
        details: errorDetails(payload),
        elapsedMs
      }
    }

    return {
      ok: true,
      data: payload as SemanticSearchResponse,
      elapsedMs
    }
  } catch (error) {
    return {
      ok: false,
      error: 'Не удалось выполнить поиск через embedding-service.',
      details: error instanceof Error ? error.message : String(error),
      elapsedMs: performance.now() - startedAt
    }
  }
}
