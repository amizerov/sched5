'use client'

import { FormEvent, useMemo, useState, useTransition } from 'react'
import {
  Activity,
  AlertCircle,
  BadgeCheck,
  Binary,
  CheckCircle2,
  Clock3,
  Database,
  FlaskConical,
  Gauge,
  Loader2,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  XCircle
} from 'lucide-react'

import {
  getSemanticSearchHealth,
  searchSemanticSubjects,
  type SemanticHealth,
  type SemanticSearchActionResult,
  type SemanticSearchResult
} from './actions'
import UnmatchedSubjectsDialog from './UnmatchedSubjectsDialog'

const SAMPLE_QUERY = 'морфологическое и систематическое разнообразие позвоночных. часть 1'
const BGE_M3_MODEL_URL = 'https://huggingface.co/BAAI/bge-m3'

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

function partRelationLabel(result: SemanticSearchResult) {
  switch (result.part_relation) {
    case 'same':
      return { label: `Часть ${result.part ?? ''} совпадает`.trim(), className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' }
    case 'conflict':
      return { label: `Другая часть${result.part ? `: ${result.part}` : ''}`, className: 'bg-rose-50 text-rose-700 ring-rose-200' }
    case 'candidate_unspecified':
      return { label: 'Часть не указана', className: 'bg-amber-50 text-amber-700 ring-amber-200' }
    default:
      return { label: 'Без проверки части', className: 'bg-slate-50 text-slate-600 ring-slate-200' }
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

function ResultCard({ result }: { result: SemanticSearchResult }) {
  const part = partRelationLabel(result)

  return (
    <article className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-200 hover:shadow-md">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-slate-900 px-2 text-xs font-semibold text-white">
              {result.rank}
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                result.match_type === 'exact'
                  ? 'bg-violet-50 text-violet-700 ring-violet-200'
                  : 'bg-sky-50 text-sky-700 ring-sky-200'
              }`}
            >
              {result.match_type === 'exact' ? 'Точное совпадение' : 'BGE-M3'}
            </span>
            <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${part.className}`}>
              {part.label}
            </span>
          </div>

          <h3 className="text-[17px] font-semibold leading-6 text-slate-900">{result.name}</h3>

          <div className="mt-3 flex flex-wrap gap-2">
            {result.subjects.map((subject) => (
              <span
                key={`${subject.subject_id}-${subject.nfirm ?? 'null'}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-600 ring-1 ring-inset ring-slate-200"
              >
                <Database size={13} aria-hidden="true" />
                Subject_ID={subject.subject_id}
                <span className="text-slate-300">•</span>
                NFirm={subject.nfirm ?? '—'}
              </span>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3 xl:flex-col xl:items-end">
          <div className={`rounded-xl px-3 py-2 text-right ${scoreTone(result.semantic_score)}`}>
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">cosine</div>
            <div className="font-mono text-base font-bold tabular-nums">{formatScore(result.semantic_score)}</div>
          </div>
          <div className="text-xs text-slate-400">
            {result.subject_count} Subject_ID · {result.nfirm_count} NFirm
          </div>
        </div>
      </div>
    </article>
  )
}

export default function SearchClient({ initialHealth }: { initialHealth: SemanticHealth }) {
  const [query, setQuery] = useState(SAMPLE_QUERY)
  const [topK, setTopK] = useState(20)
  const [forceSemantic, setForceSemantic] = useState(true)
  const [health, setHealth] = useState(initialHealth)
  const [result, setResult] = useState<SemanticSearchActionResult | null>(null)
  const [isUnmatchedDialogOpen, setIsUnmatchedDialogOpen] = useState(false)
  const [isSearching, startSearch] = useTransition()
  const [isRefreshing, startRefresh] = useTransition()

  const summary = useMemo(() => {
    if (!result?.ok) return null
    const same = result.data.results.filter((item) => item.part_relation === 'same').length
    const conflicts = result.data.results.filter((item) => item.part_relation === 'conflict').length
    return { same, conflicts }
  }, [result])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startSearch(async () => {
      const response = await searchSemanticSubjects({ query, topK, forceSemantic })
      setResult(response)
    })
  }

  function refreshHealth() {
    startRefresh(async () => {
      setHealth(await getSemanticSearchHealth())
    })
  }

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
              <label htmlFor="semantic-query" className="mb-2 block text-sm font-semibold text-slate-800">
                Название предмета в Учебном плане
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} aria-hidden="true" />
                <input
                  id="semantic-query"
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  maxLength={1000}
                  placeholder="Например: Морфологическое и систематическое разнообразие позвоночных. Часть 1"
                  className="h-12 w-full rounded-2xl border border-slate-300 bg-white py-0 pl-12 pr-4 text-[15px] leading-none text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                />
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={() => setIsUnmatchedDialogOpen(true)}
                  className="font-medium text-sky-700 hover:text-sky-900"
                >
                  Выбрать предмет без точного соответствия
                </button>
                <span>{query.length}/1000</span>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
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

              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={forceSemantic}
                  onChange={(event) => setForceSemantic(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-500"
                />
                Запускать BGE даже при exact
              </label>
            </div>
          </form>

          <aside className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Server size={16} aria-hidden="true" />
              Состояние индекса
            </div>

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
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <Clock3 size={14} /> Время запроса
              </div>
              <div className="mt-2 text-xl font-semibold tabular-nums text-slate-900">{result.elapsedMs.toFixed(0)} мс</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <Gauge size={14} /> Результатов
              </div>
              <div className="mt-2 text-xl font-semibold tabular-nums text-slate-900">{result.data.result_count}</div>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-600">
                <CheckCircle2 size={14} /> Часть совпадает
              </div>
              <div className="mt-2 text-xl font-semibold tabular-nums text-emerald-900">{summary?.same ?? 0}</div>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-rose-600">
                <XCircle size={14} /> Конфликт части
              </div>
              <div className="mt-2 text-xl font-semibold tabular-nums text-rose-900">{summary?.conflicts ?? 0}</div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Binary size={17} className="text-sky-700" />
                  Результаты semantic search
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  query_part: {result.data.query_part ?? '—'} · exact: {result.data.exact_found ? 'да' : 'нет'} · BGE: {result.data.semantic_searched ? 'запускался' : 'не запускался'}
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500 ring-1 ring-inset ring-slate-200">
                <Activity size={14} />
                score не является вероятностью
              </div>
            </div>
          </section>

          <section className="space-y-3">
            {result.data.results.length ? (
              result.data.results.map((item) => <ResultCard key={`${item.rank}-${item.name}`} result={item} />)
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                Совпадений не найдено.
              </div>
            )}
          </section>
        </>
      ) : null}

      {!result ? (
        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <BadgeCheck className="text-violet-600" size={22} />
            <h2 className="mt-3 font-semibold text-slate-900">Exact сначала</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">Если точное нормализованное название существует, сервис может вернуть его без запуска модели.</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <Sparkles className="text-sky-600" size={22} />
            <h2 className="mt-3 font-semibold text-slate-900">
              <a
                href={BGE_M3_MODEL_URL}
                target="_blank"
                rel="noreferrer"
                className="text-sky-700 underline-offset-4 hover:text-sky-900 hover:underline"
              >
                BGE-M3
              </a>{' '}
              затем
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">Для неточного совпадения запрос сравнивается с 70 802 векторами классификатора Педнагрузки.</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <Database className="text-emerald-600" size={22} />
            <h2 className="mt-3 font-semibold text-slate-900">Subject_ID на выходе</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">Дальше sched5 сможет использовать найденные Subject_ID для существующей логики ПЛАН → ФАКТ преподавателей.</p>
          </div>
        </section>
      ) : null}

      <UnmatchedSubjectsDialog
        open={isUnmatchedDialogOpen}
        onClose={() => setIsUnmatchedDialogOpen(false)}
        onSelect={(subjectName) => {
          setQuery(subjectName)
          setResult(null)
        }}
      />
    </div>
  )
}
