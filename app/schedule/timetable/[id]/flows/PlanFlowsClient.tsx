'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ListFilter } from 'lucide-react'
import { loadPlanFlowsAction } from './actions'
import PlanFlowsHelpDialog from './PlanFlowsHelpDialog'
import { createSeriesEditorSessionKey, useSeriesContext } from '@/app/schedule/SeriesContext'
import { ErrorCloud } from '@/components/InfoCloud'
import CoverageExplanationDialog from '@/app/schedule/components/CoverageExplanationDialog'
import { loadEducPlanCoverageExplanation } from '@/app/schedule/timetable/actions'
import type { EducPlanCoverageExplanation, PlanFlowCluster, PlanFlowCoverageExplanation, PlanFlowsPageData } from '@/lib/plan-flow-types'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import { formatSeriesSlotTimeRange } from '@/lib/series-slot-display'
import { buildPlanFlowsHref, buildSeriesEditorFromPlanHref, type PlanFlowsSelection, type PlanLoadFocus } from '@/lib/series-plan-navigation'

type SortColumn = 'discipline' | 'students' | 'type' | 'load' | 'coverage'
type SortDirection = 'asc' | 'desc'
type SortState = { column: SortColumn; direction: SortDirection }

const SORT_STORAGE_KEY = 'schedule.planFlows.sort.v1'
const TYPE_FILTER_STORAGE_KEY_PREFIX = 'schedule.planFlows.typeFilter.v1'
const RETURN_STATE_STORAGE_KEY_PREFIX = 'schedule.planFlows.return.v1'
const CLUSTER_ROW_ID_PREFIX = 'plan-flow-cluster-'
const DEFAULT_SORT: SortState = { column: 'students', direction: 'desc' }
const SORT_COLUMNS = new Set<SortColumn>(['discipline', 'students', 'type', 'load', 'coverage'])

type PlanFlowsReturnState = {
  clusterKey: string | null
  scrollY: number
  clusterOffset?: number | null
}

function returnStateStorageKey(timetableId: number): string {
  return `${RETURN_STATE_STORAGE_KEY_PREFIX}:${timetableId}`
}

function savePlanFlowsReturnState(timetableId: number, clusterKey: string | null, scrollY: number): void {
  try {
    const clusterOffset = clusterKey
      ? document.getElementById(`${CLUSTER_ROW_ID_PREFIX}${clusterKey}`)?.getBoundingClientRect().top ?? null
      : null
    window.sessionStorage.setItem(
      returnStateStorageKey(timetableId),
      JSON.stringify({
        clusterKey,
        scrollY: Number.isFinite(scrollY) ? Math.max(0, scrollY) : 0,
        clusterOffset: Number.isFinite(clusterOffset) ? clusterOffset : null
      } satisfies PlanFlowsReturnState)
    )
  } catch (returnStateError) {
    console.warn('Failed to save plan flow selection', returnStateError)
  }
}

function typeFilterStorageKey(timetableId: number, educPlanId: number): string {
  return `${TYPE_FILTER_STORAGE_KEY_PREFIX}:${timetableId}:${educPlanId}`
}

function isPlanFlowsReturnState(value: unknown): value is PlanFlowsReturnState {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<PlanFlowsReturnState>
  return (candidate.clusterKey === null || (typeof candidate.clusterKey === 'string' && candidate.clusterKey.length > 0))
    && typeof candidate.scrollY === 'number'
    && Number.isFinite(candidate.scrollY)
    && candidate.scrollY >= 0
    && (candidate.clusterOffset == null || (typeof candidate.clusterOffset === 'number' && Number.isFinite(candidate.clusterOffset)))
}

function loadPlanFlowsReturnState(timetableId: number): PlanFlowsReturnState | null {
  try {
    const saved = window.sessionStorage.getItem(returnStateStorageKey(timetableId))
    if (!saved) return null
    const parsed: unknown = JSON.parse(saved)
    return isPlanFlowsReturnState(parsed) ? parsed : null
  } catch (returnStateError) {
    console.warn('Failed to restore plan flow position', returnStateError)
    return null
  }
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

function hasUnassignedSubplanContingent(cluster: PlanFlowCluster): boolean {
  return cluster.groupCount <= 0
    && cluster.distinctStudentCount <= 0
    && cluster.loads.some((load) => Number(load.subPlanNum) > 0)
}

function seriesLabel(value: number): string {
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return `${value} занятие`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${value} занятия`
  return `${value} занятий`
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
  if (excessHours <= 0) return 'Открыть занятие'
  return [
    `Превышение нагрузки: в занятии ${formatHours(actualHours)} ч при плане ${formatHours(requiredHours)} ч.`,
    `Лишние ${formatHours(excessHours)} ч.`,
    'Нажмите, чтобы открыть занятие.'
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
  const determinateLoads = cluster.loads.filter((load) => load.coverageAlgorithm !== 'legacy' && !load.coverageDataError)
  const planned = determinateLoads.reduce((sum, load) => sum + Math.max(0, load.plannedGroupHours ?? 0), 0)
  if (planned <= 0) return null
  const covered = determinateLoads.reduce((sum, load) => sum + Math.max(0, load.coveredGroupHours ?? 0), 0)
  return Math.round((covered / planned) * 10000) / 100
}

function coverageUnavailableReason(load: PlanFlowCluster['loads'][number]): string {
  if (load.legacyReason === 'missing-local-academic-groups') {
    return 'Для нагрузки не определены учебные группы.'
  }
  if (load.legacyReason === 'missing-group-id-on-linked-series') {
    return 'Для связанных занятий не указаны учебные группы.'
  }
  if (load.legacyReason === 'protected-historical-compatibility') {
    return 'Для этого расписания не удалось достоверно установить связи учебных групп и составов слушателей.'
  }
  return 'Не удалось достоверно установить связи учебных групп и составов слушателей.'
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
  const pair = slot.pairNumber == null
    ? formatSeriesSlotTimeRange(slot.startTime, slot.endTime)
    : `${slot.pairNumber} пара`
  return `${day} · ${pair} · ${slot.roomName || 'аудитория не указана'}`
}

function PlanFlowsView({ data, originHref, focus }: { data: PlanFlowsPageData; originHref: string; focus?: PlanLoadFocus }) {
  const router = useRouter()
  const { state: seriesContext, setState: setSeriesContext } = useSeriesContext()
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)
  const [isSortRestored, setIsSortRestored] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [coverageHelp, setCoverageHelp] = useState<{
    subjectName: string
    reason: string
    newStudCoveragePercent: number | null
    plannedStudentHours: number | null
    coveredStudentHours: number | null
    requiredHours: number
    targetStudentCount: number
  } | null>(null)
  const [coverageDialog, setCoverageDialog] = useState<{
    load: PlanFlowCoverageExplanation | null
    loads: PlanFlowCoverageExplanation[]
    plan: EducPlanCoverageExplanation | null
  } | null>(null)
  const [isCoverageDialogLoading, setIsCoverageDialogLoading] = useState(false)
  const [selectedTypeNames, setSelectedTypeNames] = useState<string[] | null>(null)
  const [isTypeFilterOpen, setIsTypeFilterOpen] = useState(false)
  const [restoredTypeFilterKey, setRestoredTypeFilterKey] = useState<string | null>(null)
  const typeFilterRef = useRef<HTMLDivElement>(null)
  const expandedKeyRef = useRef<string | null>(null)
  const pendingReturnStateRef = useRef<PlanFlowsReturnState | null>(null)
  const isScrollRestorationReadyRef = useRef(false)
  const latestScrollYRef = useRef(0)
  const focusedClusterKey = focus && data.clusters.find((cluster) =>
    cluster.loads.some((load) => load.compTermId === focus.compTermId && load.classTypeId === focus.classTypeId)
  )?.key

  useEffect(() => {
    if (!isTypeFilterOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      if (!typeFilterRef.current?.contains(event.target as Node)) setIsTypeFilterOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsTypeFilterOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isTypeFilterOpen])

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
    isScrollRestorationReadyRef.current = false
    latestScrollYRef.current = window.scrollY
    pendingReturnStateRef.current = loadPlanFlowsReturnState(data.timetableId)
    if (focusedClusterKey && pendingReturnStateRef.current?.clusterKey !== focusedClusterKey) {
      pendingReturnStateRef.current = { clusterKey: focusedClusterKey, scrollY: 0, clusterOffset: 120 }
    }
  }, [data.timetableId, focusedClusterKey])

  useEffect(() => {
    let animationFrame = 0

    const saveLatestScroll = () => {
      animationFrame = 0
      if (!isScrollRestorationReadyRef.current) return
      savePlanFlowsReturnState(data.timetableId, expandedKeyRef.current, latestScrollYRef.current)
    }

    const handleScroll = () => {
      latestScrollYRef.current = window.scrollY
      if (!isScrollRestorationReadyRef.current) return
      if (!animationFrame) animationFrame = window.requestAnimationFrame(saveLatestScroll)
    }

    const saveBeforePointerNavigation = () => {
      latestScrollYRef.current = window.scrollY
      if (!isScrollRestorationReadyRef.current) return
      savePlanFlowsReturnState(data.timetableId, expandedKeyRef.current, latestScrollYRef.current)
    }

    const saveBeforeKeyboardNavigation = (event: KeyboardEvent) => {
      if (event.key === 'Enter') saveBeforePointerNavigation()
    }

    const saveBeforePageLeave = () => {
      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame)
        animationFrame = 0
      }
      if (!isScrollRestorationReadyRef.current) return
      savePlanFlowsReturnState(data.timetableId, expandedKeyRef.current, latestScrollYRef.current)
    }

    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') saveBeforePageLeave()
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('beforeunload', saveBeforePageLeave)
    window.addEventListener('pagehide', saveBeforePageLeave)
    window.addEventListener('popstate', saveBeforePageLeave)
    document.addEventListener('pointerdown', saveBeforePointerNavigation, true)
    document.addEventListener('keydown', saveBeforeKeyboardNavigation, true)
    document.addEventListener('visibilitychange', saveWhenHidden)

    return () => {
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('beforeunload', saveBeforePageLeave)
      window.removeEventListener('pagehide', saveBeforePageLeave)
      window.removeEventListener('popstate', saveBeforePageLeave)
      document.removeEventListener('pointerdown', saveBeforePointerNavigation, true)
      document.removeEventListener('keydown', saveBeforeKeyboardNavigation, true)
      document.removeEventListener('visibilitychange', saveWhenHidden)
      if (animationFrame) window.cancelAnimationFrame(animationFrame)
    }
  }, [data.timetableId])

  const planSummary = useMemo(() => {
    const loads = data.clusters.flatMap((cluster) => cluster.loads)
    const studentIds = new Set(loads.flatMap((load) => load.groupStudentIds))
    const determinateLoads = loads.filter((load) => load.coverageAlgorithm !== 'legacy' && !load.coverageDataError)
    const determinatePlanned = determinateLoads.reduce((sum, load) => sum + Math.max(0, load.plannedGroupHours ?? 0), 0)
    const covered = determinateLoads.reduce((sum, load) => sum + Math.max(0, load.coveredGroupHours ?? 0), 0)
    return {
      studentCount: studentIds.size,
      coveragePercent: determinatePlanned > 0 ? Math.round((covered / determinatePlanned) * 10000) / 100 : null
    }
  }, [data.clusters])

  const openPlanCoverage = async () => {
    setIsCoverageDialogLoading(true)
    try {
      const explanation = await loadEducPlanCoverageExplanation({
        timetableId: data.timetableId,
        educPlanId: data.educPlanId,
        academicYearStart: data.academicYearStart,
        kurs: data.kurs,
        semestr: data.semestr as 1 | 2
      })
      if (explanation) setCoverageDialog({ load: null, loads: [], plan: explanation })
    } finally {
      setIsCoverageDialogLoading(false)
    }
  }

  const openLoadCoverage = (loads: PlanFlowCoverageExplanation[]) => {
    if (loads.length === 0) return
    if (loads.length === 1) setCoverageDialog({ load: loads[0], loads: [], plan: null })
    else setCoverageDialog({ load: null, loads, plan: null })
  }

  const typeOptions = useMemo(() => Array.from(new Set(
    data.clusters.map((cluster) => cluster.classTypeName)
  )).sort((left, right) => left.localeCompare(right, 'ru')), [data.clusters])

  const currentTypeFilterStorageKey = typeFilterStorageKey(data.timetableId, data.educPlanId)

  useEffect(() => {
    setRestoredTypeFilterKey(null)
    setIsTypeFilterOpen(false)
    try {
      const saved = window.localStorage.getItem(currentTypeFilterStorageKey)
      if (!saved) {
        setSelectedTypeNames(null)
      } else {
        const parsed: unknown = JSON.parse(saved)
        if (!Array.isArray(parsed) || !parsed.every((value) => typeof value === 'string')) {
          setSelectedTypeNames(null)
        } else {
          const available = new Set(typeOptions)
          const restored = Array.from(new Set(parsed)).filter((value) => available.has(value))
          setSelectedTypeNames(
            parsed.length > 0 && restored.length === 0
              ? null
              : restored.length === typeOptions.length
                ? null
                : restored
          )
        }
      }
    } catch (filterError) {
      console.warn('Failed to restore plan flows type filter', filterError)
      setSelectedTypeNames(null)
    } finally {
      setRestoredTypeFilterKey(currentTypeFilterStorageKey)
    }
  }, [currentTypeFilterStorageKey, typeOptions])

  useEffect(() => {
    if (restoredTypeFilterKey !== currentTypeFilterStorageKey) return
    try {
      if (selectedTypeNames == null) window.localStorage.removeItem(currentTypeFilterStorageKey)
      else window.localStorage.setItem(currentTypeFilterStorageKey, JSON.stringify(selectedTypeNames))
    } catch (filterError) {
      console.warn('Failed to save plan flows type filter', filterError)
    }
  }, [currentTypeFilterStorageKey, restoredTypeFilterKey, selectedTypeNames])

  const filteredClusters = useMemo(() => {
    if (selectedTypeNames == null) return data.clusters
    const selected = new Set(selectedTypeNames)
    return data.clusters.filter((cluster) => cluster.key === focusedClusterKey || selected.has(cluster.classTypeName))
  }, [data.clusters, focusedClusterKey, selectedTypeNames])

  const sortedClusters = useMemo(() => {
    const direction = sort.direction === 'asc' ? 1 : -1
    return [...filteredClusters].sort((left, right) => {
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
  }, [filteredClusters, sort])

  useEffect(() => {
    if (!isSortRestored || restoredTypeFilterKey !== currentTypeFilterStorageKey) return

    const savedState = pendingReturnStateRef.current
    if (!savedState) {
      latestScrollYRef.current = window.scrollY
      isScrollRestorationReadyRef.current = true
      return
    }

    const restoredState = savedState
    const restoredClusterKey = restoredState.clusterKey
      && data.clusters.some((cluster) => cluster.key === restoredState.clusterKey)
      ? restoredState.clusterKey
      : null
    expandedKeyRef.current = restoredClusterKey
    setExpandedKey(restoredClusterKey)

    let animationFrame = 0
    let frameCount = 0
    const restorePosition = () => {
      const restoredCluster = restoredClusterKey
        ? document.getElementById(`${CLUSTER_ROW_ID_PREFIX}${restoredClusterKey}`)
        : null
      const targetScrollY = restoredCluster && typeof restoredState.clusterOffset === 'number'
        ? window.scrollY + restoredCluster.getBoundingClientRect().top - restoredState.clusterOffset
        : restoredState.scrollY
      window.scrollTo({ top: Math.max(0, targetScrollY), behavior: 'auto' })
      latestScrollYRef.current = window.scrollY
      frameCount += 1
      if (frameCount < 4) {
        animationFrame = window.requestAnimationFrame(restorePosition)
        return
      }
      if (restoredClusterKey) {
        document.getElementById(`${CLUSTER_ROW_ID_PREFIX}${restoredClusterKey}`)?.focus({
          preventScroll: true
        })
      }
      latestScrollYRef.current = window.scrollY
      isScrollRestorationReadyRef.current = true
    }
    animationFrame = window.requestAnimationFrame(restorePosition)

    return () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame)
    }
  }, [
    currentTypeFilterStorageKey,
    data.clusters,
    data.timetableId,
    isSortRestored,
    restoredTypeFilterKey
  ])

  const toggleTypeFilter = (typeName: string) => {
    setSelectedTypeNames((current) => {
      const selected = new Set(current ?? typeOptions)
      if (selected.has(typeName)) selected.delete(typeName)
      else selected.add(typeName)
      return selected.size === typeOptions.length ? null : Array.from(selected)
    })
    expandedKeyRef.current = null
    setExpandedKey(null)
  }

  const typeFilterActive = selectedTypeNames != null && selectedTypeNames.length < typeOptions.length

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
    setExpandedKey((current) => {
      const next = current === key ? null : key
      expandedKeyRef.current = next
      savePlanFlowsReturnState(data.timetableId, next, window.scrollY)
      return next
    })
  }

  const openCluster = (cluster: PlanFlowCluster, seriesId: number | null = null) => {
    expandedKeyRef.current = cluster.key
    savePlanFlowsReturnState(data.timetableId, cluster.key, window.scrollY)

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
      editorSessionKey: seriesId == null ? createSeriesEditorSessionKey() : seriesContext.editorSessionKey,
      source: 'plan-flow',
      planFlow: {
        seriesId,
        clusterKey: cluster.key,
        compatibilityLevel: cluster.compatibilityLevel,
        originHref,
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
    const linkedLoads = cluster.loads.filter((load) => seriesId != null && load.linkedSeriesIds.includes(seriesId))
    const sourceLoad = linkedLoads.length === 1 ? linkedLoads[0] : undefined
    isScrollRestorationReadyRef.current = false
    router.push(seriesId == null ? '/schedule/series/new' : buildSeriesEditorFromPlanHref(seriesId, {
      educPlanId: data.educPlanId,
      kurs: data.kurs,
      facultyId: data.facultyId,
      linkedSeriesId: seriesId,
      focus: sourceLoad
    }))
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
          <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Уровень</span><span className="font-semibold">{seriesContext.educationLevelName || seriesContext.typeBusinessName || '—'}</span></span>
          <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Форма</span><span className="font-semibold">{seriesContext.formEducName || '—'}</span></span>
          <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Студентов</span><span className="font-semibold">{planSummary.studentCount}</span></span>
          <span className="ml-auto"><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Стадия</span><span className="font-semibold">теоретическое обучение</span></span>
        </div>
        <div className="mt-3 flex items-center gap-3 border-t border-[#e2e8f0] pt-3">
          <div>
            <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Покрытие нагрузок всего уч. плана</span>
            <button type="button" className={`text-sm font-semibold underline decoration-dotted underline-offset-2 hover:text-[#315f85] ${(planSummary.coveragePercent ?? 0) > 100 ? 'text-[#b54708]' : 'text-[#020817]'}`} onClick={openPlanCoverage} disabled={isCoverageDialogLoading} aria-haspopup="dialog" title="Как рассчитано покрытие учебного плана">
              {isCoverageDialogLoading ? '…' : planSummary.coveragePercent == null ? 'Не определено' : `${planSummary.coveragePercent}%`}
            </button>
          </div>
          <div className="h-2 w-full max-w-[220px] overflow-hidden rounded-full bg-[#e2e8f0]">
            <div className={`h-full rounded-full ${(planSummary.coveragePercent ?? 0) > 100 ? 'bg-[#f79009]' : 'bg-[#3b7fb3]'}`} style={{ width: `${Math.min(100, planSummary.coveragePercent ?? 0)}%` }} />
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
                  <button type="button" onClick={() => changeSort('students')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]" title="Группы участвуют в покрытии; студенты показаны отдельно для статистики">Группы / студенты <span aria-hidden>{sortArrow('students')}</span></button>
                </th>
                <th aria-sort={sort.column === 'type' ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => changeSort('type')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Тип <span aria-hidden>{sortArrow('type')}</span></button>
                    <div ref={typeFilterRef} className="relative normal-case tracking-normal">
                      <button
                        type="button"
                        onClick={() => setIsTypeFilterOpen((current) => !current)}
                        className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded border transition ${typeFilterActive ? 'border-[#3b82b6] bg-[#e8f3fb] text-[#1f6597]' : 'border-transparent text-[#64748b] hover:border-[#cbd5e1] hover:bg-white'}`}
                        aria-label="Фильтр по типу занятия"
                        aria-expanded={isTypeFilterOpen}
                        title="Фильтр по типу занятия"
                      >
                        <ListFilter className="h-3.5 w-3.5" aria-hidden />
                      </button>
                      {isTypeFilterOpen ? (
                      <div className="absolute right-0 top-7 z-30 w-64 rounded-lg border border-[#cbd5e1] bg-white p-3 text-sm font-normal text-[#334155] shadow-xl">
                        <div className="mb-2 flex items-center justify-between gap-3 border-b border-[#e2e8f0] pb-2">
                          <span className="font-semibold text-[#0b2b50]">Тип занятия</span>
                          <button
                            type="button"
                            onClick={() => setSelectedTypeNames(null)}
                            disabled={!typeFilterActive}
                            className="text-xs font-semibold text-[#2f6f9f] hover:underline disabled:cursor-default disabled:text-[#94a3b8] disabled:no-underline"
                          >
                            Сбросить
                          </button>
                        </div>
                        <div className="mb-2 flex gap-3 text-xs">
                          <button type="button" onClick={() => setSelectedTypeNames(null)} className="font-semibold text-[#2f6f9f] hover:underline">Выбрать все</button>
                          <button type="button" onClick={() => setSelectedTypeNames([])} className="font-semibold text-[#2f6f9f] hover:underline">Снять все</button>
                        </div>
                        <div className="max-h-64 space-y-1 overflow-y-auto">
                          {typeOptions.map((typeName) => {
                            const checked = selectedTypeNames == null || selectedTypeNames.includes(typeName)
                            return (
                              <label key={typeName} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-[#f1f5f9]">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleTypeFilter(typeName)}
                                  className="h-4 w-4 rounded border-[#94a3b8] text-[#3b7fb3]"
                                />
                                <span>{classTypeLabel(typeName)}</span>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                      ) : null}
                    </div>
                  </div>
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
                const coverageUnavailableLoad = cluster.loads.find((load) => load.coverageDataError || load.coverageAlgorithm === 'legacy')
                const isSubplanContingentUnassigned = hasUnassignedSubplanContingent(cluster)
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
                      title={isUnresolved ? unresolvedLoad.resolutionReason ?? 'Компонента требует уточнения' : isExpanded ? 'Свернуть занятия' : 'Показать занятия'}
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
                      <td className="px-4 py-4 text-sm text-[#020817]">
                        {isSubplanContingentUnassigned ? (
                          <div
                            className="max-w-44 text-xs font-medium leading-5 text-[#64748b]"
                            title="Студенты нового набора ещё не распределены по подпланам в учебной системе"
                          >
                            Контингент подплана не распределён
                          </div>
                        ) : (
                          <>
                            <div className="font-semibold">{groupsLabel(cluster.groupCount)}</div>
                            <div className="text-[#64748b]">{cluster.distinctStudentCount} студ.</div>
                          </>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <span className="inline-flex rounded-full bg-[#3b7fb3]/12 px-2 py-1 text-xs font-semibold text-[#2f6f9f]">{classTypeLabel(cluster.classTypeName)}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-sm text-[#020817]">
                        <div className="font-semibold">{formatHours(cluster.hoursPerWeek)} ч/нед</div>
                        <div className="text-[#475569]">{cluster.weeksCount} нед</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-sm text-[#020817]">
                        {cluster.loads.some((load) => load.coverageExplanation != null) ? (
                          <button
                            type="button"
                            className="font-semibold text-[#315f85] underline decoration-dotted underline-offset-2 hover:text-[#1f4f73]"
                            onClick={(event) => {
                              event.stopPropagation()
                              openLoadCoverage(cluster.loads.map((load) => load.coverageExplanation).filter((item): item is PlanFlowCoverageExplanation => item != null))
                            }}
                          >
                            {percent == null ? 'Не определено' : `${percent}%`}
                          </button>
                        ) : coverageUnavailableLoad ? (
                          <button
                            type="button"
                            className="font-semibold text-[#64748b] underline decoration-dotted underline-offset-2 hover:text-[#315f85]"
                            onClick={(event) => {
                              event.stopPropagation()
                              setCoverageHelp({
                                subjectName: cluster.subjectName,
                                reason: coverageUnavailableReason(coverageUnavailableLoad),
                                newStudCoveragePercent: coverageUnavailableLoad.coveragePercent,
                                plannedStudentHours: coverageUnavailableLoad.plannedStudentHours,
                                coveredStudentHours: coverageUnavailableLoad.coveredStudentHours,
                                requiredHours: coverageUnavailableLoad.requiredHours,
                                targetStudentCount: coverageUnavailableLoad.targetStudentCount
                              })
                            }}
                          >
                            Не определено
                          </button>
                        ) : (
                          <div>{percent == null ? '—' : `${percent}%`}</div>
                        )}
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
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Занятие</th>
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
                            ) : <div className="px-4 py-3 text-sm text-[#64748b]">Занятия пока не добавлены</div>}
                            {cluster.loads.some((load) => load.canCreateSeriesNow) ? (
                              <div className="flex justify-end border-t border-[#e2e8f0] bg-[#f8fafc] px-4 py-2.5">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    openCluster(cluster)
                                  }}
                                  className="rounded-md border border-[#9db8ce] bg-white px-3 py-1.5 text-xs font-semibold text-[#2f6f9f] hover:bg-[#f4f9fd]"
                                >
                                  Добавить занятие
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
              {sortedClusters.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#64748b]">
                    По выбранным типам нагрузки не найдены.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
      {coverageDialog ? (
        <CoverageExplanationDialog
          open
          onClose={() => setCoverageDialog(null)}
          load={coverageDialog.load}
          loads={coverageDialog.loads}
          plan={coverageDialog.plan}
        />
      ) : null}
      {coverageHelp ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/35 px-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCoverageHelp(null)
          }}
        >
          <div
            className="max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#dbe7f2] bg-white p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="coverage-help-title"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="coverage-help-title" className="text-lg font-semibold text-[#020817]">Покрытие не определено</h2>
                <p className="mt-1 text-sm text-[#64748b]">{coverageHelp.subjectName}</p>
              </div>
              <button
                type="button"
                className="rounded-md px-2 py-1 text-xl leading-none text-[#64748b] hover:bg-[#f1f5f9]"
                aria-label="Закрыть"
                onClick={() => setCoverageHelp(null)}
              >
                ×
              </button>
            </div>
            <div className="mt-5 space-y-4 text-sm leading-6 text-[#334155]">
              <p>Система не показывает процент, потому что сейчас нельзя надёжно сопоставить занятия с учебными группами и составами слушателей.</p>
              <div>
                <h3 className="font-semibold text-[#020817]">Причина</h3>
                <p>{coverageHelp.reason}</p>
              </div>
              <div>
                <h3 className="font-semibold text-[#020817]">Показатели для проверки</h3>
                <dl className="mt-2 grid grid-cols-1 gap-2 rounded-lg bg-[#f8fafc] p-3 sm:grid-cols-2">
                  <div><dt className="text-[#64748b]">Расчёт по данным NewStud</dt><dd className="font-semibold">{coverageHelp.newStudCoveragePercent == null ? 'нет данных' : `${coverageHelp.newStudCoveragePercent}%`}</dd></div>
                  <div><dt className="text-[#64748b]">Плановая нагрузка</dt><dd className="font-semibold">{formatHours(coverageHelp.requiredHours)} ч на группу</dd></div>
                  <div><dt className="text-[#64748b]">Плановые группо-часы</dt><dd className="font-semibold">{coverageHelp.plannedStudentHours == null ? 'нет данных' : formatHours(coverageHelp.plannedStudentHours)}</dd></div>
                  <div><dt className="text-[#64748b]">Учтённые группо-часы</dt><dd className="font-semibold">{coverageHelp.coveredStudentHours == null ? 'нет данных' : formatHours(coverageHelp.coveredStudentHours)}</dd></div>
                  <div><dt className="text-[#64748b]">Целевых студентов</dt><dd className="font-semibold">{coverageHelp.targetStudentCount}</dd></div>
                  <div><dt className="text-[#64748b]">Расхождение с групповым расчётом</dt><dd className="font-semibold">невозможно определить</dd></div>
                </dl>
                <p className="mt-2 text-xs text-[#64748b]">Показатель NewStud приведён для диагностики и не считается достоверным процентом покрытия, пока учебные группы не связаны с составами слушателей. Поэтому точное расхождение в процентах сейчас определить нельзя.</p>
              </div>
              <div>
                <h3 className="font-semibold text-[#020817]">Что потребуется</h3>
                <p>Нужно указать, какие учебные группы входят в каждый состав слушателей, проверить их соответствие учебному плану и повторно открыть рабочий план. После этого процент покрытия можно будет рассчитать по группам и сравнить его с показателем NewStud.</p>
              </div>
              <p className="text-[#64748b]">Отсутствие процента не запрещает редактировать расписание и добавлять занятия.</p>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                className="rounded-md bg-[#3b7fb3] px-4 py-2 text-sm font-semibold text-white hover:bg-[#315f85]"
                onClick={() => setCoverageHelp(null)}
              >
                Понятно
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {isHelpOpen ? <PlanFlowsHelpDialog open onClose={() => setIsHelpOpen(false)} /> : null}
    </section>
  )
}

export default function PlanFlowsClient({ timetableId, selection }: { timetableId: number; selection: PlanFlowsSelection }) {
  const router = useRouter()
  const [data, setData] = useState<PlanFlowsPageData | null>(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const { educPlanId, kurs, linkedSeriesId, facultyId } = selection
  const plansHref = `/schedule/timetable/${timetableId}`

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError('')
    setData(null)

    loadPlanFlowsAction({ timetableId, educPlanId, kurs, linkedSeriesId, facultyId })
      .then((result) => {
        if (cancelled) return
        if (result.needsPlanSelection) {
          cancelled = true
          router.replace(plansHref)
          return
        }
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
  }, [educPlanId, facultyId, kurs, linkedSeriesId, plansHref, router, timetableId])

  if (isLoading) {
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
        <ErrorCloud
          isVisible={Boolean(error)}
          message={error}
          onClose={() => setError('')}
        />
        <div className="rounded-xl border border-[#dbe3ec] bg-white px-6 py-12 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-[#020817]">Плановые нагрузки недоступны</h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-[#64748b]">Вернитесь к учебным планам и повторите переход.</p>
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

  const originHref = buildPlanFlowsHref(timetableId, selection)
  return <PlanFlowsView data={data} originHref={originHref} focus={selection.focus} />
}
