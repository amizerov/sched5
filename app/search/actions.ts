'use server'

import { getSessionFromCookies } from '@/lib/auth/session'

const EMBEDDING_SERVICE_URL = (process.env.EMBEDDING_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '')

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
