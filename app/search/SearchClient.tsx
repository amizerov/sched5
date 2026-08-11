'use client'

import { FormEvent, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FlaskConical,
  Loader2,
  RefreshCw,
  Search,
  Server,
  Sparkles
} from 'lucide-react'

import {
  getSubjectUsageDetails,
  getSubjectUsageSummaries,
  getSemanticSearchHealth,
  searchSemanticSubjects,
  type SemanticHealth,
  type SemanticSearchActionResult,
  type SemanticSearchResult,
  type SubjectUsageDetailRow,
  type SubjectUsagePair,
  type SubjectUsageSummary,
  type UnmatchedSubjectRow
} from './actions'
import UnmatchedSubjectsDialog from './UnmatchedSubjectsDialog'

const SAMPLE_QUERY = 'морфологическое и систематическое разнообразие позвоночных. часть 1'
const BGE_M3_MODEL_URL = 'https://huggingface.co/BAAI/bge-m3'
const SEMANTIC_FLOW_STEPS = [
  'Учебный план',
  'нормализация названия',
  'BGE-M3',
  'поиск по векторам',
  'TOP-N кандидатов',
  'Subject_ID',
  'ПЛАН → ФАКТ преподавателей'
]

type SearchSourceSubject = {
  subjectName: string
  facultyId: number | null
  facultyName: string | null
}

type UsageSummaryMap = Record<string, SubjectUsageSummary>

function formatScore(score: number | null) {
  return score == null ? '—' : score.toFixed(6)
}

function scoreTone(score: number | null) {
  if (score == null) return 'bg-slate-100 text-slate-600'
  if (score >= 0.9) return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
  if (score >= 0.85) return 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
  if (score >= 0.75) return 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
  return 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
}

function subjectKey(subjectId: number, nfirm: number) {
  return `${subjectId}:${nfirm}`
}

function subjectRefKey(subject: { subject_id: number; nfirm: number | null }) {
  return subject.nfirm == null ? null : subjectKey(subject.subject_id, subject.nfirm)
}

function pluralRu(value: number, one: string, few: string, many: string) {
  const mod10 = Math.abs(value) % 10
  const mod100 = Math.abs(value) % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

function formatEducYear(label: string | null, startYear: number | null) {
  if (label) return label
  return startYear ? `${startYear}/${startYear + 1}` : 'Учебный год не указан'
}

function formatFaculty(id: number | null, name: string | null) {
  if (name) return name
  return id == null ? 'Факультет не указан' : `Факультет ${id}`
}

function formatNumber(value: number | null) {
  if (value == null) return null
  return Number.isInteger(value) ? String(value) : value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
}

function usageMetrics(summary: SubjectUsageSummary) {
  const years = `${summary.educYearCount} ${pluralRu(summary.educYearCount, 'учебный год', 'учебных года', 'учебных лет')}`
  const teachers = `${summary.teacherCount} ${pluralRu(summary.teacherCount, 'преподаватель', 'преподавателя', 'преподавателей')}`
  const activities = `${summary.activityCount} ${pluralRu(summary.activityCount, 'запись нагрузки', 'записи нагрузки', 'записей нагрузки')}`
  return [years, teachers, activities].join(' · ')
}

function uniquePairsFromResults(results: SemanticSearchResult[]): SubjectUsagePair[] {
  const pairs = new Map<string, SubjectUsagePair>()

  for (const result of results) {
    for (const subject of result.subjects) {
      if (subject.nfirm == null) continue
      pairs.set(subjectKey(subject.subject_id, subject.nfirm), {
        subjectId: subject.subject_id,
        nfirm: subject.nfirm
      })
    }
  }

  return Array.from(pairs.values())
}

function choosePrimarySubject(result: SemanticSearchResult, summaries: UsageSummaryMap) {
  const withNfirm = result.subjects.filter((subject) => subject.nfirm != null)
  if (!withNfirm.length) return result.subjects[0] ?? null

  return withNfirm.reduce((best, subject) => {
    if (subject.nfirm == null || best.nfirm == null) return best

    const currentSummary = summaries[subjectKey(subject.subject_id, subject.nfirm)]
    const bestSummary = summaries[subjectKey(best.subject_id, best.nfirm)]
    const currentScore = [
      currentSummary?.activityCount ? 1 : 0,
      currentSummary?.lastYear ?? 0,
      currentSummary?.activityCount ?? 0
    ]
    const bestScore = [
      bestSummary?.activityCount ? 1 : 0,
      bestSummary?.lastYear ?? 0,
      bestSummary?.activityCount ?? 0
    ]

    if (currentScore[0] !== bestScore[0]) return currentScore[0] > bestScore[0] ? subject : best
    if (currentScore[1] !== bestScore[1]) return currentScore[1] > bestScore[1] ? subject : best
    return currentScore[2] > bestScore[2] ? subject : best
  }, withNfirm[0])
}

function partRelationLabel(result: SemanticSearchResult) {
  switch (result.part_relation) {
    case 'same':
      return { label: `Часть ${result.part ?? ''} совпадает`.trim(), className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' }
    case 'conflict':
      return { label: `Другая часть${result.part ? `: ${result.part}` : ''}`, className: 'bg-rose-50 text-rose-700 ring-rose-200' }
    case 'candidate_unspecified':
      return { label: 'Часть не указана', className: 'bg-amber-50 text-amber-700 ring-amber-200' }
    default:
      return null
  }
}

function HealthPill({ health }: { health: SemanticHealth }) {
  if (health.ok) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        embedding-service готов
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
      <span className="h-2 w-2 rounded-full bg-rose-500" />
      сервис недоступен
    </span>
  )
}

function detailMeta(row: SubjectUsageDetailRow) {
  const parts = [
    row.activityName,
    row.course == null ? null : `${row.course} курс`,
    row.term == null ? null : `${row.term} семестр`
  ]
  const hoursPerTerm = formatNumber(row.hoursPerTerm)
  const hoursPerWeek = formatNumber(row.hoursPerWeek)
  const groups = formatNumber(row.groupCount)
  if (hoursPerTerm) parts.push(`${hoursPerTerm} ч./сем.`)
  if (hoursPerWeek) parts.push(`${hoursPerWeek} ч./нед.`)
  if (groups) parts.push(`${groups} гр.`)
  return parts.filter(Boolean).join(' · ')
}

function groupedDetails(rows: SubjectUsageDetailRow[]) {
  const years = new Map<string, {
    label: string
    sortYear: number
    faculties: Map<string, {
      id: number | null
      name: string | null
      items: Array<{
        key: string
        teacherName: string
        sourceFaculty: string
        meta: string
        recordCount: number
      }>
    }>
  }>()

  for (const row of rows) {
    const yearLabel = formatEducYear(row.educYear, row.startYear)
    const yearKey = `${row.startYear ?? 'none'}:${yearLabel}`
    let year = years.get(yearKey)
    if (!year) {
      year = {
        label: yearLabel,
        sortYear: row.startYear ?? 0,
        faculties: new Map()
      }
      years.set(yearKey, year)
    }

    const facultyKey = `${row.targetFacultyId ?? 'none'}:${row.targetFacultyName ?? ''}`
    let faculty = year.faculties.get(facultyKey)
    if (!faculty) {
      faculty = {
        id: row.targetFacultyId,
        name: row.targetFacultyName,
        items: []
      }
      year.faculties.set(facultyKey, faculty)
    }

    const teacherName = row.teacherName ?? (row.teacherId == null ? 'Преподаватель не указан' : `Преподаватель ${row.teacherId}`)
    const sourceFaculty = formatFaculty(row.sourceFacultyId, row.sourceFacultyName)
    const meta = detailMeta(row) || 'Вид работы не указан'
    const itemKey = [
      row.teacherId ?? teacherName,
      sourceFaculty,
      meta
    ].join('|')
    const existing = faculty.items.find((item) => item.key === itemKey)
    if (existing) {
      existing.recordCount += 1
    } else {
      faculty.items.push({
        key: itemKey,
        teacherName,
        sourceFaculty,
        meta,
        recordCount: 1
      })
    }
  }

  return Array.from(years.values())
    .sort((left, right) => right.sortYear - left.sortYear)
    .map((year) => ({
      ...year,
      faculties: Array.from(year.faculties.values())
    }))
}

function ResultCard({
  result,
  summaries,
  usageLoading,
  usageError,
  sourceFacultyId
}: {
  result: SemanticSearchResult
  summaries: UsageSummaryMap
  usageLoading: boolean
  usageError: string
  sourceFacultyId: number | null
}) {
  const part = partRelationLabel(result)
  const primarySubject = choosePrimarySubject(result, summaries)
  const primaryKey = primarySubject ? subjectRefKey(primarySubject) : null
  const summary = primaryKey ? summaries[primaryKey] : null
  const [expanded, setExpanded] = useState(false)
  const [details, setDetails] = useState<SubjectUsageDetailRow[] | null>(null)
  const [detailsError, setDetailsError] = useState('')
  const [isDetailsPending, startDetailsTransition] = useTransition()
  const detailGroups = useMemo(() => groupedDetails(details ?? []), [details])

  useEffect(() => {
    setExpanded(false)
    setDetails(null)
    setDetailsError('')
  }, [primaryKey])

  const canLoadDetails = primarySubject?.nfirm != null
  const hiddenSubjectCount = Math.max(0, result.subjects.length - 1)

  const toggleDetails = () => {
    if (!canLoadDetails || !primarySubject || primarySubject.nfirm == null) return
    if (expanded) {
      setExpanded(false)
      return
    }

    setExpanded(true)
    if (details || detailsError) return

    const subjectId = primarySubject.subject_id
    const nfirm = primarySubject.nfirm

    startDetailsTransition(async () => {
      const response = await getSubjectUsageDetails({
        subjectId,
        nfirm
      })

      if (response.ok) {
        setDetails(response.data)
        setDetailsError('')
      } else {
        setDetails(null)
        setDetailsError(response.details ? `${response.error} ${response.details}` : response.error)
      }
    })
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-200 hover:shadow-md">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 px-2 text-xs font-semibold text-white">
              {result.rank}
            </span>
            <h3 className="min-w-0 text-[18px] font-semibold leading-7 text-slate-950">{result.name}</h3>
          </div>

          <div className="shrink-0 self-start rounded-xl bg-slate-50 px-3 py-2 text-right text-slate-700 ring-1 ring-inset ring-slate-200">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">cosine</div>
            <div className="font-mono text-base font-bold tabular-nums">{formatScore(result.semantic_score)}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Использование в Педнагрузке
          </div>

          {summary ? (
            summary.activityCount > 0 ? (
              <div className="mt-2 space-y-2">
                <div className="text-sm font-semibold text-slate-900">
                  {formatEducYear(summary.lastEducYear, summary.lastYear)} · {formatFaculty(summary.lastTargetFacultyId, summary.lastTargetFacultyName)}
                </div>
                {summary.teachers.length ? (
                  <div className="text-sm text-slate-600">
                    {summary.teachers.slice(0, 3).map((teacher) => teacher.name ?? `Преподаватель ${teacher.id}`).join(', ')}
                    {summary.teachers.length > 3 ? ' и др.' : ''}
                  </div>
                ) : null}
                <div className="text-xs font-medium text-slate-500">{usageMetrics(summary)}</div>
                {sourceFacultyId != null && summary.usedOnSourceFaculty != null ? (
                  <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                    summary.usedOnSourceFaculty ? 'text-emerald-700' : 'text-slate-500'
                  }`}>
                    {summary.usedOnSourceFaculty ? <CheckCircle2 size={14} aria-hidden="true" /> : null}
                    {summary.usedOnSourceFaculty ? 'Читался на исходном факультете' : 'На исходном факультете не найден'}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-2 text-sm text-slate-500">В Педнагрузке история использования не найдена.</div>
            )
          ) : usageLoading ? (
            <div className="mt-2 inline-flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Загружаем контекст Педнагрузки...
            </div>
          ) : usageError ? (
            <div className="mt-2 text-sm text-rose-700">
              Контекст Педнагрузки не загрузился: {usageError}
            </div>
          ) : (
            <div className="mt-2 text-sm text-slate-500">Контекст Педнагрузки не найден.</div>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {part ? (
              <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${part.className}`}>
                {part.label}
              </span>
            ) : null}
            {primarySubject ? (
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Database size={13} aria-hidden="true" />
                Subject_ID={primarySubject.subject_id} · NFirm={primarySubject.nfirm ?? '—'}
              </span>
            ) : null}
            {hiddenSubjectCount > 0 ? <span>ещё {hiddenSubjectCount}</span> : null}
          </div>

          <button
            type="button"
            onClick={toggleDetails}
            disabled={!canLoadDetails}
            className="inline-flex items-center justify-center gap-1.5 self-start rounded-lg px-2.5 py-1.5 text-sm font-semibold text-sky-700 hover:bg-sky-50 hover:text-sky-900 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent sm:self-auto"
          >
            {expanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
            Подробнее
          </button>
        </div>

        {expanded ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            {isDetailsPending ? (
              <div className="inline-flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Загружаем историю...
              </div>
            ) : detailsError ? (
              <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-inset ring-rose-200">
                {detailsError}
              </div>
            ) : details && details.length === 0 ? (
              <div className="text-sm text-slate-500">В Педнагрузке история использования не найдена.</div>
            ) : (
              <div className="space-y-4">
                {detailGroups.map((year) => (
                  <div key={year.label} className="space-y-3">
                    <div className="text-sm font-bold text-slate-900">{year.label}</div>
                    {year.faculties.map((faculty) => (
                      <div key={`${faculty.id ?? 'none'}:${faculty.name ?? ''}`} className="space-y-2 pl-3">
                        <div className="text-sm font-semibold text-slate-700">
                          {formatFaculty(faculty.id, faculty.name)}
                        </div>
                        <div className="space-y-2">
                          {faculty.items.map((item) => (
                            <div key={item.key} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                              <div className="font-medium text-slate-900">
                                {item.teacherName}
                                {item.recordCount > 1 ? <span className="ml-2 text-xs font-normal text-slate-400">x{item.recordCount}</span> : null}
                              </div>
                              <div className="mt-0.5 text-slate-600">{item.meta}</div>
                              <div className="mt-0.5 text-xs text-slate-400">Факультет преподавателя: {item.sourceFaculty}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </article>
  )
}

export default function SearchClient({ initialHealth }: { initialHealth: SemanticHealth }) {
  const [query, setQuery] = useState(SAMPLE_QUERY)
  const [topK, setTopK] = useState(20)
  const [health, setHealth] = useState(initialHealth)
  const [result, setResult] = useState<SemanticSearchActionResult | null>(null)
  const [sourceSubject, setSourceSubject] = useState<SearchSourceSubject | null>(null)
  const [searchContext, setSearchContext] = useState<SearchSourceSubject | null>(null)
  const [usageSummaries, setUsageSummaries] = useState<UsageSummaryMap>({})
  const [usageLoading, setUsageLoading] = useState(false)
  const [usageError, setUsageError] = useState('')
  const [isUnmatchedDialogOpen, setIsUnmatchedDialogOpen] = useState(false)
  const [isSearching, startSearch] = useTransition()
  const [isRefreshing, startRefresh] = useTransition()
  const usageRequestIdRef = useRef(0)

  useEffect(() => {
    if (!result?.ok) {
      setUsageSummaries({})
      setUsageLoading(false)
      setUsageError('')
      return
    }

    const pairs = uniquePairsFromResults(result.data.results)
    if (!pairs.length) {
      setUsageSummaries({})
      setUsageLoading(false)
      setUsageError('')
      return
    }

    const requestId = ++usageRequestIdRef.current
    setUsageSummaries({})
    setUsageLoading(true)
    setUsageError('')

    getSubjectUsageSummaries({
      pairs,
      sourceFacultyId: searchContext?.facultyId ?? null
    }).then((response) => {
      if (requestId !== usageRequestIdRef.current) return

      if (!response.ok) {
        setUsageSummaries({})
        setUsageError(response.details ? `${response.error} ${response.details}` : response.error)
        return
      }

      const next: UsageSummaryMap = {}
      for (const summary of response.data) {
        next[subjectKey(summary.subjectId, summary.nfirm)] = summary
      }
      setUsageSummaries(next)
    }).catch((error: unknown) => {
      if (requestId !== usageRequestIdRef.current) return
      setUsageSummaries({})
      setUsageError(error instanceof Error ? error.message : String(error))
    }).finally(() => {
      if (requestId === usageRequestIdRef.current) setUsageLoading(false)
    })
  }, [result, searchContext?.facultyId])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const searchText = query.trim()
    const nextContext = sourceSubject?.subjectName.trim() === searchText
      ? sourceSubject
      : {
          subjectName: searchText,
          facultyId: null,
          facultyName: null
        }

    setSearchContext(nextContext)
    usageRequestIdRef.current += 1
    setResult(null)
    setUsageSummaries({})
    setUsageError('')

    startSearch(async () => {
      const response = await searchSemanticSubjects({ query, topK, forceSemantic: true })
      setResult(response)
    })
  }

  function refreshHealth() {
    startRefresh(async () => {
      setHealth(await getSemanticSearchHealth())
    })
  }

  function handleQueryChange(value: string) {
    setQuery(value)
    if (sourceSubject && value.trim() !== sourceSubject.subjectName.trim()) {
      setSourceSubject(null)
    }
  }

  function handleUnmatchedSubjectSelect(row: UnmatchedSubjectRow) {
    setQuery(row.subjectName)
    setSourceSubject({
      subjectName: row.subjectName,
      facultyId: row.facultyId,
      facultyName: row.facultyName ?? row.facultyShortName
    })
    setSearchContext(null)
    setResult(null)
    setUsageSummaries({})
    setUsageError('')
  }

  const subjectFacultyContext =
    sourceSubject?.facultyId != null && sourceSubject.subjectName.trim() === query.trim()
      ? sourceSubject
      : searchContext?.facultyId != null && searchContext.subjectName.trim() === query.trim()
        ? searchContext
        : null

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-gradient-to-r from-slate-950 via-slate-900 to-sky-950 px-6 py-7 text-white md:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="mb-3 flex items-center gap-2 text-sm font-medium text-sky-200">
                <FlaskConical size={17} aria-hidden="true" />
                Лаборатория семантического поиска
              </div>
              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl lg:whitespace-nowrap">Поиск соответствий предметов в Учебном плане → Педнагрузка</h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <HealthPill health={health} />
              <button
                type="button"
                onClick={refreshHealth}
                disabled={isRefreshing}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-inset ring-white/15 transition hover:bg-white/15 disabled:opacity-50"
                title="Обновить состояние сервиса"
              >
                <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid gap-5 p-6 md:p-8 xl:grid-cols-[minmax(0,1fr)_280px]">
          <form onSubmit={submit} className="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <label htmlFor="semantic-query" className="shrink-0 text-sm font-semibold text-slate-800">
                  Название предмета в Учебном плане
                </label>
                {subjectFacultyContext ? (
                  <div className="min-w-0 truncate text-right text-xs font-semibold text-slate-500">
                    <span>{subjectFacultyContext.facultyName ?? `Факультет ${subjectFacultyContext.facultyId}`}</span>
                    <span className="mx-1 text-slate-300">·</span>
                    <span className="tabular-nums">NFirm={subjectFacultyContext.facultyId}</span>
                  </div>
                ) : null}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} aria-hidden="true" />
                <input
                  id="semantic-query"
                  type="text"
                  value={query}
                  onChange={(event) => handleQueryChange(event.target.value)}
                  maxLength={1000}
                  placeholder="Например: Морфологическое и систематическое разнообразие позвоночных. Часть 1"
                  className="h-12 w-full rounded-2xl border border-slate-300 bg-white py-0 pl-12 pr-4 text-[15px] leading-none text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                />
              </div>
              <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-3 text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={() => setIsUnmatchedDialogOpen(true)}
                    className="shrink-0 font-medium text-sky-700 hover:text-sky-900"
                  >
                    Выбрать предмет без точного соответствия
                  </button>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:justify-end">
                  <button
                    type="submit"
                    disabled={isSearching || !query.trim() || !health.ok}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    {isSearching ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
                    {isSearching ? 'Ищем…' : 'Найти похожие предметы'}
                  </button>

                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <span>TOP</span>
                    <select
                      value={topK}
                      onChange={(event) => setTopK(Number(event.target.value))}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-sky-400"
                    >
                      {[5, 10, 20, 50].map((value) => (
                        <option key={value} value={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>
          </form>

          <aside className="rounded-2xl border border-slate-200 bg-slate-50 p-4">


            {health.ok ? (
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Модель</dt>
                  <dd className="font-medium text-slate-800">
                    <a
                      href={BGE_M3_MODEL_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-700 underline-offset-4 hover:text-sky-900 hover:underline"
                    >
                      {health.model ?? 'BGE-M3'}
                    </a>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Устройство</dt>
                  <dd className="font-mono text-xs font-semibold text-slate-700">{health.device ?? '—'}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Названий</dt>
                  <dd className="font-semibold tabular-nums text-slate-800">{health.title_count?.toLocaleString('ru-RU') ?? '—'}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Размерность</dt>
                  <dd className="font-semibold tabular-nums text-slate-800">{health.dimension ?? '—'}</dd>
                </div>
              </dl>
            ) : (
              <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-inset ring-rose-200">
                <div className="font-semibold">{health.error}</div>
                {health.details ? <div className="mt-1 break-words text-xs opacity-80">{health.details}</div> : null}
              </div>
            )}
          </aside>
        </div>
      </section>

      {result && !result.ok ? (
        <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 shrink-0" size={20} aria-hidden="true" />
            <div>
              <div className="font-semibold">{result.error}</div>
              {result.details ? <pre className="mt-2 whitespace-pre-wrap break-words text-xs text-rose-700">{result.details}</pre> : null}
            </div>
          </div>
        </section>
      ) : null}

      {result?.ok ? (
        <section className="space-y-3">
          {result.data.results.length ? (
            result.data.results.map((item) => (
              <ResultCard
                key={`${item.rank}-${item.name}`}
                result={item}
                summaries={usageSummaries}
                usageLoading={usageLoading}
                usageError={usageError}
                sourceFacultyId={searchContext?.facultyId ?? null}
              />
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Совпадений не найдено.
            </div>
          )}
        </section>
      ) : null}

      {!result ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
          <h2 className="text-lg font-semibold text-slate-950">Модель и архитектура семантического поиска</h2>

          <div className="mt-4 grid gap-6 text-sm leading-6 text-slate-600 lg:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Модель</h3>
              <a
                href={BGE_M3_MODEL_URL}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex font-mono text-sm font-semibold text-sky-700 underline-offset-4 hover:text-sky-900 hover:underline"
              >
                BAAI/bge-m3
              </a>
              <p className="mt-2">
                Мультиязычная embedding-модель хорошо работает с русскими названиями дисциплин. Название предмета
                преобразуется в вектор размерности <span className="font-semibold tabular-nums text-slate-900">{health.dimension ?? 1024}</span>,
                после чего выполняется поиск наиболее близких названий в подготовленном индексе Педнагрузки.
              </p>
              <p className="mt-2">
                Сейчас в поисковом индексе: <span className="font-semibold tabular-nums text-slate-900">{health.title_count?.toLocaleString('ru-RU') ?? '70 802'}</span> названия.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Архитектура</h3>
              <div className="mt-2 font-mono text-sm font-semibold text-slate-900">
                sched5 → embedding-service → индекс предметов → Subject_ID
              </div>
              <p className="mt-2">
                Поиск вынесен в отдельный Python-сервис <span className="font-mono font-semibold text-slate-900">embedding-service</span>.
                Основное приложение sched5 передает ему название дисциплины и получает список наиболее похожих предметов
                с оценкой близости и <span className="font-mono font-semibold text-slate-900">Subject_ID</span>.
              </p>
              <p className="mt-2">
                <span className="font-mono font-semibold text-slate-900">embedding-service</span> работает с локально подготовленными
                данными и векторным индексом; на каждый поисковый запрос он не обращается непосредственно к рабочей БД Педнагрузки.
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700 md:text-sm">
              {SEMANTIC_FLOW_STEPS.map((step, index) => (
                <div key={step} className="flex items-center gap-2">
                  {index > 0 ? <span className="text-slate-300">→</span> : null}
                  <span className="rounded-full bg-slate-100 px-3 py-1.5 ring-1 ring-inset ring-slate-200">{step}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <UnmatchedSubjectsDialog
        open={isUnmatchedDialogOpen}
        onClose={() => setIsUnmatchedDialogOpen(false)}
        onSelect={handleUnmatchedSubjectSelect}
      />
    </div>
  )
}
