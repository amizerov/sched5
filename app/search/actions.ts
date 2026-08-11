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

let unmatchedSubjectsSqlPromise: Promise<string> | null = null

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

async function loadUnmatchedSubjectsSql(): Promise<string> {
  if (!unmatchedSubjectsSqlPromise) {
    unmatchedSubjectsSqlPromise = readFile(
      path.join(process.cwd(), 'sql', 'get_unmatched_subjects.sql'),
      'utf8'
    )
  }

  return unmatchedSubjectsSqlPromise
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

  const baseSql = stripTrailingOrderBy(await loadUnmatchedSubjectsSql())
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
        SELECT source.faculty_id, source.faculty_short_name, source.subject_name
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

        SELECT faculty_id, faculty_short_name, subject_name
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
