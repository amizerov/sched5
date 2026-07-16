'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { loadPlanFlowsAction } from './actions'
import { SMALL_FLOW_STUDENT_THRESHOLD } from '@/lib/plan-flows'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import type { PlanFlowCluster, PlanFlowsPageData } from '@/lib/plan-flow-types'

function peopleLabel(value: number): string {
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return `${value} студент`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${value} студента`
  return `${value} студентов`
}

function ClusterCard(props: {
  cluster: PlanFlowCluster
  onOpen: () => void
  onOpenSeries: (seriesId: number) => void
}) {
  const uncoveredCount = props.cluster.loads.filter((load) => load.coverageStatus !== 'covered').length
  const schedulableCount = props.cluster.loads.filter((load) => load.isSchedulable).length

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={props.onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          props.onOpen()
        }
      }}
      className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-4 rounded-xl border border-[#dbe3ec] bg-white px-5 py-4 shadow-sm transition hover:border-[#9dc4df] hover:bg-[#f8fbfe] focus:outline-none focus:ring-2 focus:ring-[#3b82b8]"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="truncate text-base font-semibold text-[#0f2f55]">{props.cluster.subjectName}</h2>
          <span className="rounded-full bg-[#e6f2fb] px-2 py-0.5 text-xs font-medium text-[#2d6f9f]">{props.cluster.classTypeName}</span>
          {props.cluster.hasTeacherConflict || props.cluster.hasAudienceMissing ? (
            <span className="rounded-full bg-[#fff4df] px-2 py-0.5 text-xs font-medium text-[#a16207]">требует проверки</span>
          ) : null}
        </div>
        <p className="mt-1 text-sm text-[#475569]">
          {props.cluster.hoursPerWeek} ч/нед · {props.cluster.weeksCount} нед · {props.cluster.totalHours} ч
        </p>
        <p className="mt-2 text-xs text-[#64748b]">
          {props.cluster.subPlanCount} подпланов · {props.cluster.loads.length} нагрузок · {peopleLabel(props.cluster.distinctStudentCount)}
          {uncoveredCount ? ` · не покрыто ${uncoveredCount}` : ' · покрыто полностью'}
        </p>
      </div>
      <div className="flex min-w-[180px] flex-col items-end justify-center gap-2 text-right">
        <span className="text-sm font-medium text-[#315f85]">Открыть в редакторе →</span>
        <span className="text-xs text-[#64748b]">Доступно нагрузок: {schedulableCount}</span>
        {props.cluster.existingSeries.slice(0, 2).map((series) => (
          <button
            key={series.id}
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              props.onOpenSeries(series.id)
            }}
            className="text-xs font-medium text-[#2d6f9f] hover:underline"
          >
            Серия №{series.id} · {peopleLabel(series.studentCount)}
          </button>
        ))}
      </div>
    </article>
  )
}

function PlanFlowsView({ data }: { data: PlanFlowsPageData }) {
  const router = useRouter()
  const { setState: setSeriesContext } = useSeriesContext()
  const [search, setSearch] = useState('')
  const [classTypeId, setClassTypeId] = useState(0)
  const [onlyUncovered, setOnlyUncovered] = useState(true)
  const [smallOnly, setSmallOnly] = useState(false)
  const [multipleOnly, setMultipleOnly] = useState(true)
  const [reviewOnly, setReviewOnly] = useState(false)

  const visibleClusters = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    return data.clusters.filter((cluster) => {
      if (normalizedSearch && !cluster.subjectName.toLowerCase().includes(normalizedSearch)) return false
      if (classTypeId && cluster.classTypeId !== classTypeId) return false
      if (onlyUncovered && !cluster.loads.some((load) => load.coverageStatus === 'uncovered')) return false
      if (smallOnly && !cluster.loads.some((load) => load.studentCount <= SMALL_FLOW_STUDENT_THRESHOLD)) return false
      if (multipleOnly && cluster.subPlanCount < 2) return false
      if (reviewOnly && !(
        cluster.hasTeacherConflict
        || cluster.hasAudienceMissing
        || cluster.hasCoveredLoads
        || cluster.loads.some((load) => !load.isSchedulable)
      )) return false
      return true
    })
  }, [classTypeId, data.clusters, multipleOnly, onlyUncovered, reviewOnly, search, smallOnly])

  const openCluster = (cluster: PlanFlowCluster) => {
    const firstLoad = cluster.loads[0]
    const teacherIds = new Set(cluster.loads.map((load) => load.prepodId).filter((id): id is number => id != null))
    const defaultTeacher = teacherIds.size === 1
      ? cluster.loads.find((load) => load.prepodId != null) ?? null
      : null

    setSeriesContext({
      source: 'plan-flow',
      planFlow: {
        seriesId: null,
        clusterKey: cluster.key,
        compatibilityLevel: cluster.compatibilityLevel,
        originHref: `/schedule/timetable/${data.timetableId}/flows`,
        loads: cluster.loads.map((load) => ({
          nfirm: load.nfirm,
          subPlanId: load.subPlanId,
          subPlanName: load.subPlanName,
          subPlanNum: load.subPlanNum,
          compTermId: load.compTermId,
          codOrderId: load.codOrderId,
          subjectId: load.subjectId,
          classTypeId: load.classTypeId,
          yearEnter: load.yearEnter,
          numTerm: load.numTerm,
          hoursPerWeek: load.hoursPerWeek,
          weeksCount: load.weeksCount,
          specialTreatmentId: load.specialTreatmentId,
          audienceId: load.audienceId,
          audienceName: load.audienceName,
          studentCount: load.studentCount,
          prepodId: load.prepodId,
          prepodName: load.prepodName,
          isSchedulable: load.isSchedulable
        }))
      },
      timetableId: data.timetableId,
      timetableName: data.timetableName,
      academicYearStart: data.academicYearStart,
      kurs: data.kurs,
      semestr: data.semestr === 2 ? 2 : 1,
      educPlanId: data.educPlanId,
      educPlanName: data.educPlanName,
      subPlanId: null,
      subPlanName: null,
      subPlanNumber: null,
      studentCount: cluster.distinctStudentCount,
      subjectId: cluster.subjectId,
      subjectName: cluster.subjectName,
      lessonTypeId: cluster.classTypeId,
      lessonTypeName: cluster.classTypeName,
      compTermId: firstLoad?.compTermId ?? null,
      hoursPerWeek: cluster.hoursPerWeek,
      weeksCount: cluster.weeksCount,
      totalHours: cluster.totalHours,
      defaultPrepodId: defaultTeacher?.prepodId ?? null,
      defaultPrepodName: defaultTeacher?.prepodName ?? null,
      defaultPrepodLoadKey: null
    })
    router.push('/schedule/series/new')
  }

  return (
    <section className="mx-auto w-full max-w-[1220px] px-4 py-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#020817]">Рабочий план</h1>
          <p className="mt-2 text-sm text-[#334155]">
            {data.educPlanName} ID: {data.educPlanId} · {data.academicYearStart}-{data.academicYearStart + 1} · {data.kurs} курс · семестр {data.semestr}
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push(`/schedule/timetable/${data.timetableId}`)}
          className="text-sm font-medium text-[#315f85] hover:underline"
        >
          ← Назад
        </button>
      </div>

      <div className="mb-5 rounded-xl border border-[#dbe3ec] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Поиск по предмету"
            className="h-10 min-w-[240px] flex-1 rounded-md border border-[#cbd5e1] px-3 text-sm outline-none focus:border-[#3b82b8]"
          />
          <select
            value={classTypeId}
            onChange={(event) => setClassTypeId(Number(event.target.value))}
            className="h-10 rounded-md border border-[#cbd5e1] bg-white px-3 text-sm"
          >
            <option value={0}>Все виды занятий</option>
            <option value={1}>Лекция</option>
            <option value={2}>Семинар</option>
            <option value={3}>Лабораторная работа</option>
            <option value={4}>Практикум</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-[#334155]"><input type="checkbox" checked={onlyUncovered} onChange={(e) => setOnlyUncovered(e.target.checked)} /> Только непокрытые</label>
          <label className="flex items-center gap-2 text-sm text-[#334155]"><input type="checkbox" checked={smallOnly} onChange={(e) => setSmallOnly(e.target.checked)} /> Малые нагрузки</label>
          <label className="flex items-center gap-2 text-sm text-[#334155]"><input type="checkbox" checked={multipleOnly} onChange={(e) => setMultipleOnly(e.target.checked)} /> Несколько подпланов</label>
          <label className="flex items-center gap-2 text-sm text-[#334155]"><input type="checkbox" checked={reviewOnly} onChange={(e) => setReviewOnly(e.target.checked)} /> Требуют проверки</label>
        </div>
      </div>

      <div className="space-y-4">
        {visibleClusters.map((cluster) => (
          <ClusterCard
            key={cluster.key}
            cluster={cluster}
            onOpen={() => openCluster(cluster)}
            onOpenSeries={(seriesId) => router.push(`/schedule/series/${seriesId}`)}
          />
        ))}
        {!visibleClusters.length ? (
          <div className="rounded-xl border border-dashed border-[#cbd5e1] bg-white px-6 py-12 text-center text-[#64748b]">
            Совместимые нагрузки по выбранным фильтрам не найдены.
          </div>
        ) : null}
      </div>
    </section>
  )
}

export default function PlanFlowsClient({ timetableId }: { timetableId: number }) {
  const router = useRouter()
  const { state: seriesContext, isHydrated } = useSeriesContext()
  const [data, setData] = useState<PlanFlowsPageData | null>(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const contextMatchesTimetable = seriesContext.timetableId === timetableId
  const educPlanId = contextMatchesTimetable ? seriesContext.educPlanId : null
  const kurs = contextMatchesTimetable ? seriesContext.kurs : null

  useEffect(() => {
    if (!isHydrated) return

    if (!contextMatchesTimetable || !educPlanId || !kurs) {
      setData(null)
      setError('Не выбран учебный план. Вернитесь в редактор расписания и откройте плановые нагрузки нужного плана.')
      setIsLoading(false)
      return
    }

    let cancelled = false
    setIsLoading(true)
    setError('')
    setData(null)

    loadPlanFlowsAction({ timetableId, educPlanId, kurs })
      .then((result) => {
        if (cancelled) return
        if (!result.success || !result.data) {
          setError(result.message || 'Не удалось загрузить плановые нагрузки.')
          return
        }
        setData(result.data)
      })
      .catch((loadError) => {
        if (cancelled) return
        console.error('Failed to load plan flows', loadError)
        setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить плановые нагрузки.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [contextMatchesTimetable, educPlanId, isHydrated, kurs, timetableId])

  if (!isHydrated || isLoading) {
    return (
      <section className="mx-auto w-full max-w-[1220px] px-4 py-6">
        <div className="rounded-xl border border-[#dbe3ec] bg-white px-6 py-14 text-center shadow-sm">
          <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]" />
          <p className="text-sm text-[#64748b]">Загрузка плановых нагрузок…</p>
        </div>
      </section>
    )
  }

  if (error || !data) {
    return (
      <section className="mx-auto w-full max-w-[900px] px-4 py-10">
        <div className="rounded-xl border border-[#dbe3ec] bg-white px-6 py-12 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-[#020817]">Не удалось открыть плановые нагрузки</h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-[#64748b]">{error || 'Контекст учебного плана отсутствует.'}</p>
          <button
            type="button"
            onClick={() => router.push(`/schedule/timetable/${timetableId}`)}
            className="mt-5 h-10 rounded-md bg-[#3b82b8] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#2f73a5]"
          >
            Вернуться к учебным планам
          </button>
        </div>
      </section>
    )
  }

  return <PlanFlowsView data={data} />
}
