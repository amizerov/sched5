'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { loadPlanFlowsAction } from './actions'
import PlanFlowsHelpDialog from './PlanFlowsHelpDialog'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import type { PlanFlowCluster, PlanFlowsPageData } from '@/lib/plan-flow-types'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'

type SortColumn = 'discipline' | 'students' | 'type' | 'load' | 'coverage'
type SortDirection = 'asc' | 'desc'
type SortState = { column: SortColumn; direction: SortDirection }

const SORT_STORAGE_KEY = 'schedule.planFlows.sort.v1'
const RETURN_STATE_STORAGE_KEY_PREFIX = 'schedule.planFlows.return.v1'
const CLUSTER_ROW_ID_PREFIX = 'plan-flow-cluster-'
const DEFAULT_SORT: SortState = { column: 'students', direction: 'desc' }
const SORT_COLUMNS = new Set<SortColumn>(['discipline', 'students', 'type', 'load', 'coverage'])

type PlanFlowsReturnState = {
  clusterKey: string
  scrollY: number
}

function returnStateStorageKey(timetableId: number): string {
  return `${RETURN_STATE_STORAGE_KEY_PREFIX}:${timetableId}`
}

function isPlanFlowsReturnState(value: unknown): value is PlanFlowsReturnState {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<PlanFlowsReturnState>
  return typeof candidate.clusterKey === 'string'
    && candidate.clusterKey.length > 0
    && typeof candidate.scrollY === 'number'
    && Number.isFinite(candidate.scrollY)
    && candidate.scrollY >= 0
}

function peopleLabel(value: number): string {
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return `${value} студент`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${value} студента`
  return `${value} студентов`
}

function groupsLabel(value: number): string {
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return `${value} группа`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${value} группы`
  return `${value} групп`
}

function seriesLabel(value: number): string {
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return `${value} серия`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${value} серии`
  return `${value} серий`
}

function formatHours(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function seriesExcessHours(actualHours: number, requiredHours: number): number {
  const normalizedActualHours = Number.isFinite(actualHours) ? Math.max(0, actualHours) : 0
  const normalizedRequiredHours = Number.isFinite(requiredHours) ? Math.max(0, requiredHours) : 0
  return Math.max(0, normalizedActualHours - normalizedRequiredHours)
}

function seriesRowTitle(actualHours: number, requiredHours: number): string {
  const excessHours = seriesExcessHours(actualHours, requiredHours)
  if (excessHours <= 0) return 'Открыть редактор серии'
  return [
    `Превышение нагрузки: в серии ${formatHours(actualHours)} ч при плане ${formatHours(requiredHours)} ч.`,
    `Лишние ${formatHours(excessHours)} ч.`,
    'Нажмите, чтобы открыть редактор серии.'
  ].join(' ')
}

function resolutionLabel(state: PlanFlowCluster['loads'][number]['resolutionState']): string {
  if (state === 'student_choice') return 'Выбор студента'
  if (state === 'functional_replacement') return 'функц. замена'
  if (state === 'replacement') return 'Требуется замена'
  if (state === 'technical_placeholder') return 'Техническая компонента'
  if (state === 'not_schedulable') return 'Не планируется'
  return 'Конкретная дисциплина'
}

function classTypeLabel(name: string): string {
  return name.trim().toLocaleLowerCase('ru-RU') === 'лабораторная работа' ? 'Лаб. раб.' : name
}

function subPlanSummary(cluster: PlanFlowCluster): { label: string; title: string } {
  const subPlans = new Map<number, string>()
  for (const load of cluster.loads) {
    subPlans.set(load.subPlanId, load.subPlanName.trim() || `ID ${load.subPlanId}`)
  }
  const names = Array.from(subPlans.values()).sort((left, right) => left.localeCompare(right, 'ru'))
  const subPlanId = subPlans.keys().next().value
  return {
    label: names.length === 1 ? `Подплан(${subPlanId}): ${names[0]}` : `Подпланы: ${names.length}`,
    title: names.join('\n')
  }
}

function coveragePercent(cluster: PlanFlowCluster): number | null {
  const planned = cluster.loads.reduce((sum, load) => sum + Math.max(0, load.plannedStudentHours ?? 0), 0)
  if (planned <= 0) return null
  const covered = cluster.loads.reduce((sum, load) => sum + Math.max(0, load.coveredStudentHours ?? 0), 0)
  return Math.min(100, Math.round((covered / planned) * 100))
}

function isSortState(value: unknown): value is SortState {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<SortState>
  return SORT_COLUMNS.has(candidate.column as SortColumn)
    && (candidate.direction === 'asc' || candidate.direction === 'desc')
}

function defaultDirection(column: SortColumn): SortDirection {
  return column === 'discipline' || column === 'type' ? 'asc' : 'desc'
}

const WEEKDAY_SHORT_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function formatSeriesSlot(slot: PlanFlowCluster['existingSeries'][number]['slotSummaries'][number]): string {
  const day = WEEKDAY_SHORT_LABELS[slot.dayOfWeek] ?? `День ${slot.dayOfWeek + 1}`
  const pair = slot.pairNumber == null ? 'пара не указана' : `${slot.pairNumber} пара`
  return `${day} · ${pair} · ${slot.roomName || 'аудитория не указана'}`
}

function PlanFlowsView({ data }: { data: PlanFlowsPageData }) {
  const router = useRouter()
  const { state: seriesContext, setState: setSeriesContext } = useSeriesContext()
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)
  const [isSortRestored, setIsSortRestored] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)

  useEffect(() => {
    const openHelp = () => setIsHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SORT_STORAGE_KEY)
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (isSortState(parsed)) setSort(parsed)
      }
    } catch (sortError) {
      console.warn('Failed to restore plan flows sorting', sortError)
    } finally {
      setIsSortRestored(true)
    }
  }, [])

  useEffect(() => {
    if (!isSortRestored) return
    try {
      window.localStorage.setItem(SORT_STORAGE_KEY, JSON.stringify(sort))
    } catch (sortError) {
      console.warn('Failed to save plan flows sorting', sortError)
    }
  }, [isSortRestored, sort])

  useEffect(() => {
    if (!isSortRestored) return

    const storageKey = returnStateStorageKey(data.timetableId)
    let savedState: PlanFlowsReturnState | null = null
    try {
      const saved = window.sessionStorage.getItem(storageKey)
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (isPlanFlowsReturnState(parsed)) savedState = parsed
      }
    } catch (returnStateError) {
      console.warn('Failed to restore plan flow selection', returnStateError)
    }

    if (!savedState || !data.clusters.some((cluster) => cluster.key === savedState?.clusterKey)) {
      try {
        window.sessionStorage.removeItem(storageKey)
      } catch {
        // sessionStorage may be unavailable in a restricted browser context.
      }
      return
    }

    const restoredState = savedState
    setExpandedKey(restoredState.clusterKey)
    let secondFrame = 0
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        window.scrollTo({ top: restoredState.scrollY, behavior: 'auto' })
        document.getElementById(`${CLUSTER_ROW_ID_PREFIX}${restoredState.clusterKey}`)?.focus({
          preventScroll: true
        })
        try {
          window.sessionStorage.removeItem(storageKey)
        } catch {
          // The restored UI state is already applied; storage cleanup is best effort.
        }
      })
    })

    return () => {
      window.cancelAnimationFrame(firstFrame)
      if (secondFrame) window.cancelAnimationFrame(secondFrame)
    }
  }, [data.clusters, data.timetableId, isSortRestored])

  const planSummary = useMemo(() => {
    const loads = data.clusters.flatMap((cluster) => cluster.loads)
    const studentIds = new Set(loads.flatMap((load) => load.groupStudentIds))
    const planned = loads.reduce((sum, load) => sum + Math.max(0, load.plannedStudentHours ?? 0), 0)
    const covered = loads.reduce((sum, load) => sum + Math.max(0, load.coveredStudentHours ?? 0), 0)
    return {
      studentCount: studentIds.size,
      coveragePercent: planned > 0 ? Math.min(100, Math.round((covered / planned) * 100)) : null
    }
  }, [data.clusters])

  const sortedClusters = useMemo(() => {
    const direction = sort.direction === 'asc' ? 1 : -1
    return [...data.clusters].sort((left, right) => {
      let comparison = 0
      switch (sort.column) {
        case 'discipline':
          comparison = left.subjectName.localeCompare(right.subjectName, 'ru')
          break
        case 'students':
          comparison = left.distinctStudentCount - right.distinctStudentCount
            || left.groupCount - right.groupCount
          break
        case 'type':
          comparison = left.classTypeName.localeCompare(right.classTypeName, 'ru')
          break
        case 'load':
          comparison = left.hoursPerWeek - right.hoursPerWeek
            || left.weeksCount - right.weeksCount
          break
        case 'coverage':
          comparison = (coveragePercent(left) ?? -1) - (coveragePercent(right) ?? -1)
          break
      }
      return comparison * direction
        || left.subjectName.localeCompare(right.subjectName, 'ru')
        || left.classTypeName.localeCompare(right.classTypeName, 'ru')
    })
  }, [data.clusters, sort])

  const changeSort = (column: SortColumn) => {
    setSort((current) => ({
      column,
      direction: current.column === column
        ? (current.direction === 'asc' ? 'desc' : 'asc')
        : defaultDirection(column)
    }))
  }

  const sortArrow = (column: SortColumn) => sort.column === column
    ? (sort.direction === 'asc' ? '↑' : '↓')
    : '↕'

  const toggleExpanded = (key: string) => {
    setExpandedKey((current) => current === key ? null : key)
  }

  const openCluster = (cluster: PlanFlowCluster, seriesId: number | null = null) => {
    try {
      window.sessionStorage.setItem(
        returnStateStorageKey(data.timetableId),
        JSON.stringify({
          clusterKey: cluster.key,
          scrollY: window.scrollY
        } satisfies PlanFlowsReturnState)
      )
    } catch (returnStateError) {
      console.warn('Failed to save plan flow selection', returnStateError)
    }

    const firstLoad = cluster.loads[0]
    const listenerGroups = new Map<string, {
      groupId: number
      groupOwner: string
      groupName: string
      studentIds: Set<number>
      subPlanIds: Set<number>
    }>()
    for (const load of cluster.loads) {
      for (const group of load.listenerGroups) {
        const key = `${group.groupOwner}|${group.groupId}`
        const merged = listenerGroups.get(key) ?? {
          groupId: group.groupId,
          groupOwner: group.groupOwner,
          groupName: group.groupName,
          studentIds: new Set<number>(),
          subPlanIds: new Set<number>()
        }
        for (const studentId of group.studentIds) merged.studentIds.add(studentId)
        merged.subPlanIds.add(group.subPlanId)
        listenerGroups.set(key, merged)
      }
    }
    const teacherIds = new Set(cluster.loads.map((load) => load.prepodId).filter((id): id is number => id != null))
    const defaultTeacher = teacherIds.size === 1
      ? cluster.loads.find((load) => load.prepodId != null) ?? null
      : null
    const unavailableSeries = cluster.existingSeries.filter((series) => series.id !== seriesId)
    const unavailableAudienceIds = Array.from(new Set(
      unavailableSeries.flatMap((series) => series.audiences.map((audience) => audience.id))
    ))
    const unavailableGroupIds = Array.from(new Set(
      unavailableSeries.flatMap((series) => series.audiences.flatMap((audience) => audience.groupIds))
    ))

    setSeriesContext({
      source: 'plan-flow',
      planFlow: {
        seriesId,
        clusterKey: cluster.key,
        compatibilityLevel: cluster.compatibilityLevel,
        originHref: `/schedule/timetable/${data.timetableId}/flows`,
        groupCount: cluster.groupCount,
        groups: Array.from(listenerGroups.values()).map((group) => ({
          groupId: group.groupId,
          groupOwner: group.groupOwner,
          groupName: group.groupName,
          studentIds: Array.from(group.studentIds),
          subPlanId: group.subPlanIds.values().next().value ?? 0,
          subPlanIds: Array.from(group.subPlanIds)
        })),
        unavailableAudienceIds,
        unavailableGroupIds,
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
          isSchedulable: load.isSchedulable,
          resolutionState: load.resolutionState,
          coverageStatus: load.coverageStatus,
          linkedSeriesIds: load.linkedSeriesIds,
          seriesAudienceAssignments: load.seriesAudienceAssignments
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
    router.push(seriesId == null ? '/schedule/series/new' : `/schedule/series/${seriesId}`)
  }

  return (
    <section className="mx-auto w-full max-w-[1220px] px-4 py-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[#020817]">Рабочий план</h1>
          </div>
          <p className="mt-1 text-sm font-medium text-[#64748b]">
            Плановые нагрузки учебного плана{data.facultyName ? ` · ${data.facultyName} ID: ${data.facultyId}` : ''}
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

      <div className="mb-6 rounded-lg border border-[#e2e8f0] bg-white px-5 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1 text-sm text-[#020817]">
          <span className="min-w-0">
            <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Учебный план</span>
            <span className="font-semibold">{data.educPlanName} (ID: {data.educPlanId})</span>
          </span>
          <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Учебный год</span><span className="font-semibold">{data.academicYearStart}-{data.academicYearStart + 1}</span></span>
          <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Семестр</span><span className="font-semibold">{data.semestr === 1 ? 'Осенний' : 'Весенний'}</span></span>
          <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Курс</span><span className="font-semibold">{data.kurs}</span></span>
          <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Уровень</span><span className="font-semibold">{seriesContext.typeBusinessName || '—'}</span></span>
          <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Форма</span><span className="font-semibold">{seriesContext.formEducName || '—'}</span></span>
          <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Студентов</span><span className="font-semibold">{planSummary.studentCount}</span></span>
          <span className="ml-auto"><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Стадия</span><span className="font-semibold">теоретическое обучение</span></span>
        </div>
        <div className="mt-3 flex items-center gap-3 border-t border-[#e2e8f0] pt-3">
          <div>
            <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Покрытие нагрузок всего уч. плана</span>
            <span className="text-sm font-semibold text-[#020817]">{planSummary.coveragePercent == null ? '—' : `${planSummary.coveragePercent}%`}</span>
          </div>
          <div className="h-2 w-full max-w-[220px] overflow-hidden rounded-full bg-[#e2e8f0]">
            <div className="h-full rounded-full bg-[#3b7fb3]" style={{ width: `${planSummary.coveragePercent ?? 0}%` }} />
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="overflow-x-auto">
          <table className="w-full table-auto">
            <colgroup>
              <col />
              <col style={{ width: '1%' }} />
              <col style={{ width: '1%' }} />
              <col style={{ width: '1%' }} />
              <col style={{ width: '1%' }} />
            </colgroup>
            <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
              <tr>
                <th aria-sort={sort.column === 'discipline' ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
                  <button type="button" onClick={() => changeSort('discipline')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Дисциплина <span aria-hidden>{sortArrow('discipline')}</span></button>
                </th>
                <th aria-sort={sort.column === 'students' ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
                  <button type="button" onClick={() => changeSort('students')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Студенты <span aria-hidden>{sortArrow('students')}</span></button>
                </th>
                <th aria-sort={sort.column === 'type' ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
                  <button type="button" onClick={() => changeSort('type')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Тип <span aria-hidden>{sortArrow('type')}</span></button>
                </th>
                <th aria-sort={sort.column === 'load' ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
                  <button type="button" onClick={() => changeSort('load')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Нагрузка <span aria-hidden>{sortArrow('load')}</span></button>
                </th>
                <th aria-sort={sort.column === 'coverage' ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
                  <button type="button" onClick={() => changeSort('coverage')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Покрытие <span aria-hidden>{sortArrow('coverage')}</span></button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0] bg-white">
              {sortedClusters.map((cluster) => {
                const isExpanded = expandedKey === cluster.key
                const percent = coveragePercent(cluster)
                const isInMainSubPlan = cluster.loads.some((load) => load.subPlanNum === 0)
                const unresolvedLoad = cluster.loads.find((load) => load.resolutionState !== 'schedulable') ?? null
                const isUnresolved = unresolvedLoad != null
                const subPlans = subPlanSummary(cluster)
                return (
                  <Fragment key={cluster.key}>
                    <tr
                      id={`${CLUSTER_ROW_ID_PREFIX}${cluster.key}`}
                      className={isUnresolved
                        ? 'cursor-default border-l-4 border-l-[#cbd5e1] bg-[#f1f5f9] text-[#64748b]'
                        : `cursor-pointer border-l-4 transition-colors ${isExpanded ? 'border-l-[#3b7fb3] bg-[#edf4fb]' : 'border-l-transparent hover:border-l-[#3b7fb3] hover:bg-[#f8fafc]'}`}
                      onClick={() => {
                        if (!isUnresolved) toggleExpanded(cluster.key)
                      }}
                      onKeyDown={(event) => {
                        if (isUnresolved) return
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          toggleExpanded(cluster.key)
                        }
                      }}
                      tabIndex={isUnresolved ? undefined : 0}
                      role={isUnresolved ? undefined : 'button'}
                      aria-expanded={isUnresolved ? undefined : isExpanded}
                      title={isUnresolved ? unresolvedLoad.resolutionReason ?? 'Компонента требует уточнения' : isExpanded ? 'Свернуть серии' : 'Показать серии'}
                    >
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-6 w-6 items-center justify-center text-[#64748b]">{isUnresolved ? '•' : isExpanded ? '⌄' : '›'}</span>
                          <span className={`text-sm font-semibold ${isUnresolved ? 'text-[#475569]' : 'text-[#020817]'}`}>{cluster.subjectName}</span>
                        </div>
                        <div className="ml-8 mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748b]">
                          <span>Subj_Id: {cluster.subjectId}</span>
                          <span title={subPlans.title}>{subPlans.label}</span>
                          {isUnresolved ? (
                            <span className="rounded-full bg-[#e2e8f0] px-2 py-0.5 font-semibold text-[#475569]">
                              {resolutionLabel(unresolvedLoad.resolutionState)}
                            </span>
                          ) : null}
                          {isInMainSubPlan ? (
                            <span
                              className="ml-auto shrink-0 rounded-full bg-[#e7f2fb] px-2 py-0.5 font-medium text-[#2f6f9f]"
                              title="Основной подплан"
                            >
                              осн. пп
                            </span>
                          ) : null}
                        </div>
                        {isUnresolved && unresolvedLoad.resolutionState !== 'functional_replacement' && unresolvedLoad.resolutionReason ? (
                          <div className="ml-8 mt-1 text-xs leading-5 text-[#64748b]">{unresolvedLoad.resolutionReason}</div>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-sm text-[#020817]">
                        <div className="font-semibold">{groupsLabel(cluster.groupCount)}</div>
                        <div className="text-[#64748b]">{cluster.distinctStudentCount} студ.</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <span className="inline-flex rounded-full bg-[#3b7fb3]/12 px-2 py-1 text-xs font-semibold text-[#2f6f9f]">{classTypeLabel(cluster.classTypeName)}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-sm text-[#020817]">
                        <div className="font-semibold">{formatHours(cluster.hoursPerWeek)} ч/нед</div>
                        <div className="text-[#475569]">{cluster.weeksCount} нед</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-sm text-[#020817]">
                        <div>{percent == null ? '—' : `${percent}%`}</div>
                        <div className="mt-1 text-xs text-[#64748b]">{seriesLabel(cluster.existingSeries.length)}</div>
                      </td>
                    </tr>
                    {isExpanded && !isUnresolved ? (
                      <tr className="bg-[#fbfdff]">
                        <td className="px-4 pb-4 pt-0" colSpan={5}>
                          <div className="ml-10 overflow-hidden rounded-lg border border-[#dbe7f2] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
                            {cluster.existingSeries.length ? (
                              <table className="w-full">
                                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                                  <tr>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Серия</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Преподаватель</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Состав сл.</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Покрытие</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Занятий</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#e2e8f0]">
                                  {cluster.existingSeries.map((series) => {
                                    const excessHours = seriesExcessHours(series.plannedHours, cluster.totalHours)
                                    const hasExcessHours = excessHours > 0
                                    return (
                                      <tr
                                        key={series.id}
                                        className={`cursor-pointer transition-colors ${
                                          hasExcessHours
                                            ? 'bg-[#fff8e8] hover:bg-[#fff1cf]'
                                            : 'hover:bg-[#f8fafc]'
                                        }`}
                                        onClick={(event) => {
                                          event.stopPropagation()
                                          openCluster(cluster, series.id)
                                        }}
                                        tabIndex={0}
                                        role="button"
                                        title={seriesRowTitle(series.plannedHours, cluster.totalHours)}
                                      >
                                        <td className="px-4 py-3 text-sm text-[#475569]">
                                          {series.slotSummaries.length
                                            ? series.slotSummaries.map((slot, index) => <div key={`${series.id}-${index}`}>{formatSeriesSlot(slot)}</div>)
                                            : 'День, пара и аудитория не указаны'}
                                        </td>
                                        <td className="px-4 py-3 text-sm text-[#475569]">{series.teacherName || 'Преподаватель не указан'}</td>
                                        
                                        <td className="px-4 py-3 text-sm text-[#475569]">
                                          <div className="font-medium text-[#020817]">
                                            {series.audienceNames.length
                                              ? series.audienceNames.join(', ')
                                              : 'Группа не выбрана'}
                                          </div>

                                          <div className="mt-0.5 whitespace-nowrap text-xs text-[#64748b]">
                                            {series.audiences.reduce(
                                              (count, audience) => count + audience.groupIds.length,
                                              0
                                            )} гр. · {series.studentCount} студ.
                                          </div>
                                        </td>

                                        <td className="px-4 py-3 text-sm text-[#475569]">
                                          <div className={hasExcessHours ? 'font-semibold text-[#9a5b00]' : undefined}>
                                            {formatHours(series.plannedHours)} ч.
                                          </div>

                                          <div className="mt-1 text-xs text-[#64748b]">
                                            из {formatHours(cluster.totalHours)}
                                            {'='}
                                            {formatHours(cluster.hoursPerWeek)}×{cluster.weeksCount}
                                          </div>                                          
                                          {hasExcessHours ? (
                                            <div className="mt-1 text-xs font-medium text-[#a16207]">
                                              +{formatHours(excessHours)} ч сверх плана
                                            </div>
                                          ) : null}
                                        </td>
                                        <td className="px-4 py-3 text-sm text-[#475569]">{series.lessonsCount} зан.</td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            ) : <div className="px-4 py-3 text-sm text-[#64748b]">Серии пока не созданы</div>}
                            {(percent == null || percent < 100) && cluster.loads.some((load) => load.canCreateSeriesNow) ? (
                              <div className="flex justify-end border-t border-[#e2e8f0] bg-[#f8fafc] px-4 py-2.5">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    openCluster(cluster)
                                  }}
                                  className="rounded-md border border-[#9db8ce] bg-white px-3 py-1.5 text-xs font-semibold text-[#2f6f9f] hover:bg-[#f4f9fd]"
                                >
                                  {cluster.existingSeries.length ? 'Добавить серию' : 'Создать серию'}
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
      {isHelpOpen ? <PlanFlowsHelpDialog open onClose={() => setIsHelpOpen(false)} /> : null}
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
