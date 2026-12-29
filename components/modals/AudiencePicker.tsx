'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import AudienceEditorModal from '@/app/groups/components/AudienceEditorModal'
import { formatAudienceComposition } from '@/lib/audience-counts'
import { searchSavedAudiences } from '@/lib/audience-picker-search'
import HelpIconButton from '@/components/HelpIconButton'
import { ErrorCloud } from '@/components/InfoCloud'
import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'
import {
  createAudienceFromSourceGroupsAction,
  createAudienceFromStudentSplitAction,
  createSmallAudienceFromStudentsAction,
  listCompatibleAudiencesForSeriesAction,
  searchSeriesSourceGroupsAction,
  searchSeriesStudentsAction
} from '@/app/schedule/audiences/actions'
import type { AudienceSplitKind, AudienceSummary, SourceGroupSummary, SourceStudentSummary } from '@/lib/audienceTypes'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCSelectedRowClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from './windowChrome'

type AudiencePickerProps = {
  isOpen: boolean
  displayMode?: 'modal' | 'page'
  onClose: () => void
  onSelect: (audience: AudienceSummary) => void
  onSelectMany?: (audiences: AudienceSummary[]) => void
  selectedAudienceId?: number | null
  selectedAudienceIds?: number[]
  selectedAudience?: AudienceSummary | null
  selectedGroupIds?: number[]
  selectedGroups?: Array<{
    groupId: number
    groupName: string
    studentCount?: number | null
  }>
  facultyId?: number
  lessonType?: string
  planId?: number | null
  planName?: string | null
  subPlanId?: number | null
  subPlanName?: string | null
  yearEnter?: number | null
  numTerm?: number | null
  subjectId?: number | null
  timetableId?: number | null
  subjectName?: string | null
  educationLevelId?: number | null
  educationLevelName?: string | null
  educationFormId?: number | null
  educationFormName?: string | null
  plannedStudentCount?: number | null
  allowedSubPlanIds?: number[]
  allowedSubPlans?: Array<{
    id: number
    name: string
  }>
  allowedAudienceIds?: number[]
  allowAnySubPlanInPlan?: boolean
  hiddenAudienceIds?: number[]
  hiddenGroupIds?: number[]
  unavailableAudienceIds?: number[]
  unavailableGroupIds?: number[]
  flowGroups?: Array<{
    groupId: number
    groupOwner: string
    groupName: string
    studentIds: number[]
  }>
}

const DEFAULT_MODAL_WIDTH = 900
const DEFAULT_MODAL_HEIGHT = 720
const MIN_MODAL_WIDTH = 640
const MIN_MODAL_HEIGHT = 420
const MODAL_MARGIN = 16
const savedAudienceListClassName = 'h-[min(44dvh,24rem)] min-h-0 flex-auto rounded-lg border'
type AudiencePickerTab = 'plan' | 'saved'
type SplitMode = 'count' | 'size'

const savedAudienceTypeLabels: Record<AudienceSummary['type'], string> = {
  group: 'Группа',
  subgroup: 'Подгруппа',
  stream: 'Поток',
  virtual: 'Индивидуальный состав'
}

const splitKindOptions: Array<{ value: AudienceSplitKind; label: string }> = [
  { value: 'lecture_stream', label: 'Лекционный поток' },
  { value: 'seminar_group', label: 'Семинарская группа' },
  { value: 'lab_group', label: 'Лабораторная группа' },
  { value: 'subgroup', label: 'Подгруппа' }
]

function pluralGroups(value: number): string {
  const abs = Math.abs(value)
  const mod10 = abs % 10
  const mod100 = abs % 100
  if (mod10 === 1 && mod100 !== 11) return 'группа'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'группы'
  return 'групп'
}

function contextValue(value: string | number | null | undefined): string {
  if (value == null || value === '') return 'не выбрано'
  return String(value)
}

function normalizeGroupId(value: number): number | null {
  return Number.isFinite(value) && value > 0 ? value : null
}

function groupsSpecialityLabel(groups: SourceGroupSummary[], isLoading: boolean): string {
  if (isLoading) return 'загрузка...'

  const names = Array.from(new Set(
    groups
      .map((group) => String(group.specialityName ?? '').trim())
      .filter((name) => name && name !== '—')
  ))

  if (names.length === 1) return names[0]
  if (names.length > 1) return `Несколько специальностей: ${names.length}`
  return groups.length > 0 ? 'не определена' : 'не выбрано'
}

function audienceSourceGroupsLabel(audience: AudienceSummary): string {
  const groups = audience.groups
    .map((group) => group.groupName)
    .filter((name) => Boolean(String(name ?? '').trim()))

  if (groups.length > 0) return groups.join(' + ')
  return audience.sourceGroupName ?? '—'
}

function audienceSourceGroupIds(audience: AudienceSummary): Set<number> {
  const groupIds = new Set<number>()
  for (const group of audience.groups) groupIds.add(group.groupId)
  if (audience.sourceGroupId) groupIds.add(audience.sourceGroupId)
  for (const source of audience.sources) {
    if (source.sourceEntity.toLowerCase() !== 'group') continue
    const groupId = Number(source.sourceKey)
    if (Number.isFinite(groupId) && groupId > 0) groupIds.add(groupId)
  }
  return groupIds
}

function audienceCompositionLabel(audience: AudienceSummary): string {
  if (audience.type === 'subgroup') {
    const planned = audience.plannedMemberCount == null ? 'не задана' : `${audience.plannedMemberCount} чел.`
    const actual = audience.actualMemberCount ? `${audience.actualMemberCount} чел.` : 'не уточнена'
    return `Плановая: ${planned} · Фактическая: ${actual}`
  }
  const groupCount = audience.type === 'stream'
    ? audience.childGroupCount ?? 0
    : audience.type === 'group' ? 1 : audienceSourceGroupIds(audience).size
  return formatAudienceComposition({
    groupCount,
    individualCount: audience.manualMemberCount ?? 0,
    plannedCount: audience.plannedMemberCount,
    actualCount: audience.actualMemberCount
  })
}

function getAudienceCompatibility(
  audience: AudienceSummary,
  context: {
    selectedAudienceIds?: number[]
  }
): { compatible: boolean; label: string; warning: boolean } {
  const isSelected = (context.selectedAudienceIds ?? []).includes(audience.id)
  if (audience.seriesCompatible === true) {
    const warning = audience.seriesCompatibilityReason === 'Контингент не распределён'
    return {
      compatible: true,
      label: warning
        ? 'Контингент не распределён'
        : isSelected
          ? 'текущий выбранный состав'
          : (audience.seriesCompatibilityReason || 'совместим с текущим занятием'),
      warning
    }
  }

  const reason = audience.seriesCompatibilityReason || 'не удалось проверить участников состава'
  return {
    compatible: false,
    label: isSelected ? `текущий состав несовместим: ${reason}` : reason,
    warning: false
  }
}

export default function AudiencePicker(props: AudiencePickerProps) {
  const {
    isOpen,
    displayMode = 'modal',
    onClose,
    onSelect,
    onSelectMany,
    selectedAudienceId,
    selectedAudienceIds,
    selectedAudience,
    selectedGroupIds,
    selectedGroups,
    facultyId,
    lessonType,
    planId,
    planName,
    subPlanId,
    subPlanName,
    yearEnter,
    numTerm,
    subjectId,
    timetableId,
    subjectName,
    educationLevelId,
    educationLevelName,
    educationFormId,
    educationFormName,
    plannedStudentCount,
    allowedSubPlanIds,
    allowedSubPlans,
    allowAnySubPlanInPlan,
    hiddenAudienceIds,
    hiddenGroupIds,
    unavailableAudienceIds,
    unavailableGroupIds: unavailableGroupIdsProp,
    flowGroups
  } = props

  const [groups, setGroups] = useState<SourceGroupSummary[]>([])
  const [students, setStudents] = useState<SourceStudentSummary[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const selectAllRef = useRef<HTMLInputElement | null>(null)
  const [activeTab, setActiveTab] = useState<AudiencePickerTab>('saved')
  const [isTabReady, setIsTabReady] = useState(false)
  const [savedAudiences, setSavedAudiences] = useState<AudienceSummary[]>([])
  const [savedAudienceQuery, setSavedAudienceQuery] = useState('')
  const audienceWindowRef = useRef<HTMLDivElement>(null)
  const savedAudienceSearchRef = useRef<HTMLInputElement>(null)
  const savedAudienceListRef = useRef<HTMLDivElement>(null)
  const [showIncompatibleAudiences, setShowIncompatibleAudiences] = useState(false)
  const [selectedSavedAudienceId, setSelectedSavedAudienceId] = useState<number | null>(null)
  const [selectedSavedAudienceIds, setSelectedSavedAudienceIds] = useState<Set<number>>(new Set())
  const [isLoading, setIsLoading] = useState(false)
  const [isStudentsLoading, setIsStudentsLoading] = useState(false)
  const [isSavedLoading, setIsSavedLoading] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [isNameDialogOpen, setIsNameDialogOpen] = useState(false)
  const [audienceNameDraft, setAudienceNameDraft] = useState('')
  const [splitKind, setSplitKind] = useState<AudienceSplitKind>('seminar_group')
  const [splitMode, setSplitMode] = useState<SplitMode>('count')
  const [splitCountDraft, setSplitCountDraft] = useState('2')
  const [splitSizeDraft, setSplitSizeDraft] = useState('25')
  const [splitNameDraft, setSplitNameDraft] = useState('')
  const [isSmallStudentListOpen, setIsSmallStudentListOpen] = useState(false)
  const [isCreateAudienceOpen, setIsCreateAudienceOpen] = useState(false)
  const isCreateAudienceOpenRef = useRef(false)
  const [editAudienceId, setEditAudienceId] = useState<number | null>(null)
  const isEditAudienceOpenRef = useRef(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const isHelpOpenRef = useRef(false)
  const [savedAudiencesRevision, setSavedAudiencesRevision] = useState(0)
  const [error, setError] = useState('')
  const [duplicateAudienceId, setDuplicateAudienceId] = useState<number | null>(null)
  const normalizedFlowGroups = useMemo(() => {
    const groupsById = new Map<number, {
      groupId: number
      groupOwner: string
      groupName: string
      studentIds: Set<number>
    }>()
    for (const group of flowGroups ?? []) {
      const groupId = normalizeGroupId(Number(group.groupId))
      if (!groupId) continue
      const current = groupsById.get(groupId) ?? {
        groupId,
        groupOwner: String(group.groupOwner ?? ''),
        groupName: String(group.groupName ?? '').trim() || `Группа ${groupId}`,
        studentIds: new Set<number>()
      }
      for (const studentId of group.studentIds ?? []) {
        const normalizedStudentId = normalizeGroupId(Number(studentId))
        if (normalizedStudentId) current.studentIds.add(normalizedStudentId)
      }
      groupsById.set(groupId, current)
    }
    return Array.from(groupsById.values())
  }, [flowGroups])
  const flowGroupsKey = normalizedFlowGroups
    .map((group) => `${group.groupId}:${Array.from(group.studentIds).sort((a, b) => a - b).join('.')}`)
    .sort()
    .join('|')
  const isPlanFlowContext = normalizedFlowGroups.length > 0
    && Boolean(facultyId && Number(facultyId) > 0 && planId && Number(planId) > 0 && yearEnter && Number(yearEnter) > 0)
  const normalizedSelectedGroupIds = useMemo(() => {
    const explicitIds = (selectedGroupIds ?? [])
      .map((groupId) => normalizeGroupId(Number(groupId)))
      .filter((groupId): groupId is number => groupId != null)
    const ids = explicitIds.length > 0 ? explicitIds : normalizedFlowGroups.map((group) => group.groupId)
    return Array.from(new Set(ids)).sort((left, right) => left - right)
  }, [normalizedFlowGroups, selectedGroupIds])
  const normalizedSelectedAudienceIds = useMemo(() => {
    const ids = [
      selectedAudienceId,
      ...(selectedAudienceIds ?? []),
      selectedAudience?.id
    ]
      .map((id) => normalizeGroupId(Number(id)))
      .filter((id): id is number => id != null)

    return Array.from(new Set(ids)).sort((left, right) => left - right)
  }, [selectedAudience?.id, selectedAudienceId, selectedAudienceIds])
  const initialSelectionKey = normalizedSelectedGroupIds.join(',')
  const selectedAudienceKey = normalizedSelectedAudienceIds.join(',')
  const allowedSubPlanKey = useMemo(
    () => Array.from(new Set((allowedSubPlanIds ?? []).filter((id) => Number.isFinite(id) && id > 0))).sort((a, b) => a - b).join(','),
    [allowedSubPlanIds]
  )
  const normalizedAllowedSubPlans = useMemo(() => {
    const result = new Map<number, string>()
    for (const subPlan of allowedSubPlans ?? []) {
      const id = normalizeGroupId(Number(subPlan.id))
      if (!id) continue
      result.set(id, String(subPlan.name ?? '').trim() || `ID ${id}`)
    }
    return Array.from(result, ([id, name]) => ({ id, name }))
  }, [allowedSubPlans])
  const singleAllowedSubPlan = normalizedAllowedSubPlans.length === 1 ? normalizedAllowedSubPlans[0] : null
  const effectiveSubPlanId = normalizeGroupId(Number(subPlanId)) ?? singleAllowedSubPlan?.id ?? null
  const effectiveSubPlanName = String(subPlanName ?? '').trim() || singleAllowedSubPlan?.name || null
  const exactSubPlanId = allowAnySubPlanInPlan ? null : effectiveSubPlanId
  const hiddenAudienceKey = useMemo(
    () => Array.from(new Set((hiddenAudienceIds ?? []).filter((id) => Number.isFinite(id) && id > 0))).sort((a, b) => a - b).join(','),
    [hiddenAudienceIds]
  )
  const hiddenAudienceIdSet = useMemo(
    () => new Set(hiddenAudienceKey.split(',').map(Number).filter(Boolean)),
    [hiddenAudienceKey]
  )
  const hiddenGroupKey = useMemo(
    () => Array.from(new Set((hiddenGroupIds ?? []).filter((id) => Number.isFinite(id) && id > 0))).sort((a, b) => a - b).join(','),
    [hiddenGroupIds]
  )
  const hiddenGroupIdSet = useMemo(
    () => new Set(hiddenGroupKey.split(',').map(Number).filter(Boolean)),
    [hiddenGroupKey]
  )
  const unavailableAudienceKey = useMemo(
    () => Array.from(new Set((unavailableAudienceIds ?? []).filter((id) => Number.isFinite(id) && id > 0))).sort((a, b) => a - b).join(','),
    [unavailableAudienceIds]
  )
  const unavailableAudienceIdSet = useMemo(
    () => new Set(unavailableAudienceKey.split(',').map(Number).filter(Boolean)),
    [unavailableAudienceKey]
  )
  const unavailableGroupKey = useMemo(
    () => Array.from(new Set((unavailableGroupIdsProp ?? []).filter((id) => Number.isFinite(id) && id > 0))).sort((a, b) => a - b).join(','),
    [unavailableGroupIdsProp]
  )
  const explicitUnavailableGroupIdSet = useMemo(
    () => new Set(unavailableGroupKey.split(',').map(Number).filter(Boolean)),
    [unavailableGroupKey]
  )
  const primarySelectedAudienceId = normalizedSelectedAudienceIds[0] ?? null
  const normalizedSelectedGroups = useMemo(() => {
    const selectedGroupMap = new Map<number, SourceGroupSummary>()

    for (const group of selectedGroups ?? []) {
      const groupId = normalizeGroupId(Number(group.groupId))
      const groupName = String(group.groupName ?? '').trim()
      if (groupId == null || !groupName) continue

      selectedGroupMap.set(groupId, {
        groupId,
        groupName,
        facultyId: facultyId ?? 0,
        yearEnter: yearEnter ?? null,
        planId: planId ?? null,
        planName: planName ?? null,
        subPlanId: effectiveSubPlanId,
        subPlanName: effectiveSubPlanName,
        studentCount: group.studentCount ?? null,
        specialityName: null,
        specialityCount: null,
        specializationName: null,
        specializationCount: null,
        sourceLabel: 'Текущий состав занятия'
      })
    }

    return selectedGroupMap
  }, [effectiveSubPlanId, effectiveSubPlanName, facultyId, planId, planName, selectedGroups, yearEnter])
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: {
      x: MODAL_MARGIN,
      y: MODAL_MARGIN,
      width: DEFAULT_MODAL_WIDTH,
      height: DEFAULT_MODAL_HEIGHT
    },
    minWidth: MIN_MODAL_WIDTH,
    minHeight: MIN_MODAL_HEIGHT,
    fitContentRef: audienceWindowRef,
    storageKey: 'audiencePickerModal'
  })

  const hasSingleSubPlanContext = Boolean(
    facultyId &&
    Number(facultyId) > 0 &&
    planId &&
    Number(planId) > 0 &&
    effectiveSubPlanId &&
    yearEnter &&
    Number(yearEnter) > 0
  )
  const hasContext = hasSingleSubPlanContext || isPlanFlowContext

  useEffect(() => {
    if (!isOpen) {
      setIsTabReady(false)
      return
    }

    if (displayMode === 'page') return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape'
        && !isCreateAudienceOpenRef.current
        && !isEditAudienceOpenRef.current
        && !isHelpOpenRef.current
      ) onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [displayMode, isOpen, onClose])

  useEffect(() => {
    isCreateAudienceOpenRef.current = isCreateAudienceOpen
  }, [isCreateAudienceOpen])

  useEffect(() => {
    isEditAudienceOpenRef.current = editAudienceId != null
  }, [editAudienceId])

  useEffect(() => {
    isHelpOpenRef.current = isHelpOpen
  }, [isHelpOpen])

  useEffect(() => {
    if (!isOpen) setSavedAudienceQuery('')
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return

    setSelectedIds(new Set(normalizedSelectedGroupIds))
    setSelectedSavedAudienceId(normalizedSelectedAudienceIds[0] ?? null)
    setSelectedSavedAudienceIds(new Set(normalizedSelectedAudienceIds))
    setShowIncompatibleAudiences(false)
    setActiveTab('saved')
    setIsTabReady(true)
    setSplitNameDraft(subjectName ? `${subjectName}: расписочные группы` : '')
    setError('')
  }, [isOpen, initialSelectionKey, selectedAudienceKey, subjectName])

  useEffect(() => {
    if (!isOpen || !isTabReady || activeTab !== 'plan') return
    if (isPlanFlowContext) {
      setGroups(normalizedFlowGroups.filter((group) => (
        !hiddenGroupIdSet.has(group.groupId)
        && !explicitUnavailableGroupIdSet.has(group.groupId)
      )).map((group) => ({
        groupId: group.groupId,
        groupName: group.groupName,
        facultyId: facultyId ?? 0,
        yearEnter: yearEnter ?? null,
        planId: planId ?? null,
        planName: planName ?? null,
        subPlanId: null,
        subPlanName: null,
        studentCount: group.studentIds.size,
        specialityName: null,
        specialityCount: null,
        specializationName: null,
        specializationCount: null,
        sourceLabel: `Точный состав потока, Group_Stud #${group.groupId}`
      })))
      setIsLoading(false)
      setError('')
      return
    }
    if (!hasContext || !facultyId || !planId || !subPlanId || !yearEnter) {
      setGroups([])
      return
    }

    let cancelled = false
    setIsLoading(true)
    setError('')

    searchSeriesSourceGroupsAction({
      facultyId,
      planId,
      subPlanId,
      yearEnter,
      numTerm: numTerm ?? null
    })
      .then((result) => {
        if (!cancelled) setGroups(result)
      })
      .catch((loadError) => {
        if (!cancelled) {
          setGroups([])
          setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить группы слушателей')
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [activeTab, explicitUnavailableGroupIdSet, facultyId, flowGroupsKey, hasContext, hiddenGroupIdSet, isOpen, isPlanFlowContext, isTabReady, normalizedFlowGroups, numTerm, planId, planName, subPlanId, unavailableGroupKey, yearEnter])

  useEffect(() => {
    if (!isOpen || !isTabReady || activeTab !== 'plan') return
    if (isPlanFlowContext) {
      setStudents([])
      setIsStudentsLoading(false)
      return
    }
    if (!hasContext || !facultyId || !planId || !subPlanId || !yearEnter) {
      setStudents([])
      return
    }

    let cancelled = false
    setIsStudentsLoading(true)

    searchSeriesStudentsAction({
      facultyId,
      planId,
      subPlanId,
      yearEnter,
      numTerm: numTerm ?? null
    })
      .then((result) => {
        if (!cancelled) setStudents(result)
      })
      .catch(() => {
        if (!cancelled) setStudents([])
      })
      .finally(() => {
        if (!cancelled) setIsStudentsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [activeTab, facultyId, flowGroupsKey, hasContext, isOpen, isPlanFlowContext, isTabReady, numTerm, planId, subPlanId, yearEnter])

  useEffect(() => {
    if (!isOpen || !isTabReady || activeTab !== 'saved') return
    if (!facultyId || Number(facultyId) <= 0) {
      setSavedAudiences([])
      return
    }

    let cancelled = false
    setIsSavedLoading(true)

    if (process.env.NODE_ENV === 'development') {
      console.log('[AudiencePicker] load saved audiences', {
        facultyId,
        timetableId: timetableId ?? null,
        planId: planId ?? null,
        subPlanId: subPlanId ?? null,
        yearEnter: yearEnter ?? null,
        numTerm: numTerm ?? null,
        subjectId: subjectId ?? null,
        educationLevelId: educationLevelId ?? null,
        educationLevelName: educationLevelName ?? null,
        educationFormId: educationFormId ?? null,
        educationFormName: educationFormName ?? null,
        selectedAudienceId: primarySelectedAudienceId,
        includeAllFaculty: false
      })
    }

    listCompatibleAudiencesForSeriesAction({
      facultyId,
      timetableId: timetableId ?? null,
      planId: planId ?? null,
      subPlanId: exactSubPlanId,
      yearEnter: yearEnter ?? null,
      numTerm: numTerm ?? null,
      subjectId: subjectId ?? null,
      educationLevelId: educationLevelId ?? null,
      educationLevelName: educationLevelName ?? null,
      educationFormId: educationFormId ?? null,
      educationFormName: educationFormName ?? null,
      selectedAudienceId: primarySelectedAudienceId,
      includeAllFaculty: false,
      allowedSubPlanIds: allowedSubPlanKey.split(',').map(Number).filter(Boolean),
      allowAnySubPlanInPlan: Boolean(allowAnySubPlanInPlan)
    })
      .then((result) => {
        if (!cancelled) {
          const merged = new Map<number, AudienceSummary>()
          for (const audience of result) {
            merged.set(audience.id, audience)
          }
          setSavedAudiences(Array.from(merged.values()))
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setSavedAudiences([])
          setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить сохраненные составы')
        }
      })
      .finally(() => {
        if (!cancelled) setIsSavedLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [activeTab, allowAnySubPlanInPlan, allowedSubPlanKey, exactSubPlanId, educationFormId, educationFormName, educationLevelId, educationLevelName, facultyId, isOpen, isTabReady, numTerm, planId, primarySelectedAudienceId, savedAudiencesRevision, subjectId, timetableId, yearEnter])

  const unavailableGroupIds = useMemo(() => {
    const result = new Set(explicitUnavailableGroupIdSet)
    for (const audience of savedAudiences) {
      if (!unavailableAudienceIdSet.has(audience.id)) continue
      for (const group of audience.groups) result.add(group.groupId)
    }
    return result
  }, [explicitUnavailableGroupIdSet, savedAudiences, unavailableAudienceIdSet])

  const unavailableSavedAudienceIdSet = useMemo(() => {
    const result = new Set(unavailableAudienceIdSet)
    for (const audience of savedAudiences) {
      if (audience.groups.some((group) => unavailableGroupIds.has(group.groupId))) result.add(audience.id)
    }
    return result
  }, [savedAudiences, unavailableAudienceIdSet, unavailableGroupIds])

  const hiddenSavedAudienceIdSet = useMemo(() => {
    const result = new Set(hiddenAudienceIdSet)
    for (const audience of savedAudiences) {
      if (Array.from(audienceSourceGroupIds(audience)).some((groupId) => hiddenGroupIdSet.has(groupId))) {
        result.add(audience.id)
      }
    }
    return result
  }, [hiddenAudienceIdSet, hiddenGroupIdSet, savedAudiences])

  const availableFlowGroups = useMemo(
    () => normalizedFlowGroups.filter((group) => (
      !hiddenGroupIdSet.has(group.groupId)
      && !unavailableGroupIds.has(group.groupId)
    )),
    [hiddenGroupIdSet, normalizedFlowGroups, unavailableGroupIds]
  )

  const renderGroups = useMemo(() => {
    const mergedGroups = new Map<number, SourceGroupSummary>()

    for (const group of groups) {
      if (!Number.isFinite(group.groupId) || group.groupId <= 0 || !group.groupName) continue
      mergedGroups.set(group.groupId, group)
    }

    for (const [groupId, group] of normalizedSelectedGroups.entries()) {
      const existing = mergedGroups.get(groupId)
      if (!existing) {
        mergedGroups.set(groupId, group)
        continue
      }

      if ((existing.studentCount ?? 0) <= 0) {
        mergedGroups.set(groupId, {
          ...existing,
          studentCount: group.studentCount ?? existing.studentCount,
          sourceLabel: existing.sourceLabel ?? group.sourceLabel
        })
      }
    }

    return Array.from(mergedGroups.values())
      .filter((group) => (
        !hiddenGroupIdSet.has(group.groupId)
        && ((group.studentCount ?? 0) > 0 || selectedIds.has(group.groupId))
      ))
      .sort((left, right) => {
        const nameDelta = left.groupName.localeCompare(right.groupName, 'ru')
        if (nameDelta !== 0) return nameDelta

        return (right.studentCount ?? 0) - (left.studentCount ?? 0)
      })
  }, [groups, hiddenGroupIdSet, normalizedSelectedGroups, selectedIds])

  const selectedRows = useMemo(
    () => renderGroups.filter((group) => selectedIds.has(group.groupId)),
    [renderGroups, selectedIds]
  )

  const allVisibleSelected = renderGroups.length > 0 && selectedRows.length === renderGroups.length
  const someVisibleSelected = selectedRows.length > 0 && !allVisibleSelected
  const selectedStudentCount = selectedRows.reduce((sum, group) => sum + Math.max(0, Number(group.studentCount ?? 0)), 0)
  const selectedPlannedCount = selectedAudience?.type === 'stream'
    && selectedRows.length > 0
    && selectedRows.length === selectedAudience.groups.length
    ? selectedAudience.plannedMemberCount ?? selectedAudience.effectiveMemberCount ?? selectedStudentCount
    : selectedStudentCount
  const defaultAudienceName = selectedRows.map((group) => group.groupName).join(' + ')
  const specialityLabel = groupsSpecialityLabel(renderGroups, isLoading)
  const renderedSavedAudiences = useMemo(() => {
    return savedAudiences
      .filter((audience) => !hiddenSavedAudienceIdSet.has(audience.id))
      .map((audience) => ({
        audience,
        compatibility: getAudienceCompatibility(audience, {
          selectedAudienceIds: normalizedSelectedAudienceIds
        })
      }))
      .sort((left, right) => {
        const compatibleDelta = Number(right.compatibility.compatible) - Number(left.compatibility.compatible)
        if (compatibleDelta !== 0) return compatibleDelta
        return left.audience.name.localeCompare(right.audience.name, 'ru', { numeric: true })
      })
  }, [hiddenSavedAudienceIdSet, normalizedSelectedAudienceIds, savedAudiences])
  const matchingSavedAudiences = useMemo(
    () => searchSavedAudiences(renderedSavedAudiences, savedAudienceQuery),
    [renderedSavedAudiences, savedAudienceQuery]
  )
  const compatibleSavedAudienceCount = matchingSavedAudiences.filter((item) => item.compatibility.compatible).length
  const incompatibleSavedAudienceCount = matchingSavedAudiences.length - compatibleSavedAudienceCount
  const visibleSavedAudiences = showIncompatibleAudiences
    ? matchingSavedAudiences
    : matchingSavedAudiences.filter((item) => item.compatibility.compatible)
  const selectedSavedAudience = savedAudiences.find((audience) => audience.id === selectedSavedAudienceId) ?? null
  const savedCompatibilityById = useMemo(
    () => new Map(renderedSavedAudiences.map((item) => [item.audience.id, item.compatibility])),
    [renderedSavedAudiences]
  )
  const selectedSavedAudiences = useMemo(
    () => savedAudiences.filter((audience) => (
      selectedSavedAudienceIds.has(audience.id)
      && !hiddenSavedAudienceIdSet.has(audience.id)
      && !unavailableSavedAudienceIdSet.has(audience.id)
      && savedCompatibilityById.get(audience.id)?.compatible === true
    )),
    [hiddenSavedAudienceIdSet, savedAudiences, savedCompatibilityById, selectedSavedAudienceIds, unavailableSavedAudienceIdSet]
  )
  const splitBaseName = splitNameDraft.trim() || (subjectName ? `${subjectName}: расписочные группы` : 'Расписочные группы')
  const sortedStudents = useMemo(
    () => [...students].sort((left, right) => {
      const leftName = left.fullName || left.label || String(left.studentId)
      const rightName = right.fullName || right.label || String(right.studentId)
      const nameDelta = leftName.localeCompare(rightName, 'ru')
      if (nameDelta !== 0) return nameDelta
      return left.studentId - right.studentId
    }),
    [students]
  )
  const splitPreview = useMemo(() => {
    const total = sortedStudents.length
    if (total <= 0) return []

    const rawValue = Number(splitMode === 'count' ? splitCountDraft : splitSizeDraft)
    const safeValue = Number.isFinite(rawValue) && rawValue > 0 ? Math.trunc(rawValue) : 1
    const bucketCount = splitMode === 'count'
      ? Math.min(total, safeValue)
      : Math.max(1, Math.ceil(total / safeValue))
    const baseSize = Math.floor(total / bucketCount)
    const remainder = total % bucketCount
    let offset = 0

    return Array.from({ length: bucketCount }, (_, index) => {
      const size = baseSize + (index < remainder ? 1 : 0)
      const bucketStudents = sortedStudents.slice(offset, offset + size)
      offset += size
      return {
        index,
        name: `${splitKindOptions.find((option) => option.value === splitKind)?.label ?? 'Состав'} ${index + 1}`,
        students: bucketStudents
      }
    })
  }, [sortedStudents, splitCountDraft, splitKind, splitMode, splitSizeDraft])
  const hasStudentSplitOption = !isLoading && renderGroups.length === 0 && sortedStudents.length > 0
  const isSmallStudentSet = hasStudentSplitOption && sortedStudents.length <= 3
  const smallAudienceName = splitNameDraft.trim() || (subjectName ? subjectName : 'Малый состав')
  const isGeneralizedSubjectName = /дисциплин[\s\S]*по выбору|по выбору студента/i.test(`${subjectName ?? ''} ${splitNameDraft}`)
  const smallAudienceKind: Extract<AudienceSplitKind, 'small_group' | 'elective_group'> = isGeneralizedSubjectName ? 'elective_group' : 'small_group'
  const draftOnlyCount = plannedStudentCount != null && Number(plannedStudentCount) > 0 ? Number(plannedStudentCount) : null

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected
    }
  }, [someVisibleSelected])

  const toggleGroup = (groupId: number, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (checked) next.add(groupId)
      else next.delete(groupId)
      return next
    })
  }

  const toggleAllVisibleGroups = (checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current)
      for (const group of renderGroups) {
        if (checked) next.add(group.groupId)
        else next.delete(group.groupId)
      }
      return next
    })
  }

  const openNameDialog = () => {
    if (selectedRows.length === 0) return
    setAudienceNameDraft(defaultAudienceName)
    setDuplicateAudienceId(null)
    setError('')
    setIsNameDialogOpen(true)
  }

  const handleSelectSavedAudience = () => {
    if (selectedSavedAudiences.length > 0) {
      if (onSelectMany) {
        onSelectMany(selectedSavedAudiences)
      } else {
        onSelect(selectedSavedAudiences[0])
      }
      onClose()
      return
    }

    if (
      !selectedSavedAudience
      || hiddenSavedAudienceIdSet.has(selectedSavedAudience.id)
      || unavailableSavedAudienceIdSet.has(selectedSavedAudience.id)
      || savedCompatibilityById.get(selectedSavedAudience.id)?.compatible !== true
    ) return
    onSelect(selectedSavedAudience)
    onClose()
  }

  const toggleSavedAudience = (audienceId: number, checked: boolean) => {
    if (hiddenSavedAudienceIdSet.has(audienceId) || unavailableSavedAudienceIdSet.has(audienceId)) return
    if (checked && savedCompatibilityById.get(audienceId)?.compatible !== true) return
    setSelectedSavedAudienceIds((current) => {
      const next = new Set(current)
      if (checked) {
        next.add(audienceId)
      } else {
        next.delete(audienceId)
      }
      return next
    })
    setSelectedSavedAudienceId((current) => {
      if (checked) return audienceId
      return current === audienceId ? null : current
    })
  }

  const handleCreate = async () => {
    if (!facultyId || selectedRows.length === 0) return
    const audienceName = audienceNameDraft.trim() || defaultAudienceName

    setIsCreating(true)
    setError('')

    try {
      const selectedGroupIds = new Set(selectedRows.map((group) => group.groupId))
      const exactFlowMemberIds = isPlanFlowContext
        ? Array.from(new Set(normalizedFlowGroups
            .filter((group) => selectedGroupIds.has(group.groupId))
            .flatMap((group) => Array.from(group.studentIds))))
        : undefined
      const created = await createAudienceFromSourceGroupsAction({
        facultyId,
        name: audienceName,
        planId: planId ?? null,
        subPlanId: subPlanId ?? null,
        yearEnter: yearEnter ?? null,
        numTerm: numTerm ?? null,
        subjectId: subjectId ?? null,
        timetableId: timetableId ?? null,
        scopeType: timetableId ? 'timetable' : 'plan',
        memberIds: exactFlowMemberIds,
        groups: selectedRows.map((group) => ({
          groupId: group.groupId,
          groupName: group.groupName,
          studentCount: group.studentCount ?? null
        }))
      })
      onSelect(created)
      setIsNameDialogOpen(false)
      onClose()
    } catch (createError) {
      const message = createError instanceof Error ? createError.message : 'Не удалось создать состав слушателей'
      const duplicateId = /\(ID\s+(\d+)\)/i.exec(message)?.[1]
      setDuplicateAudienceId(duplicateId ? Number(duplicateId) : null)
      setError(message)
    } finally {
      setIsCreating(false)
    }
  }

  const handleCreateStudentSplit = async () => {
    if (!facultyId || splitPreview.length === 0) return

    setIsCreating(true)
    setError('')

    try {
      const result = await createAudienceFromStudentSplitAction({
        facultyId,
        name: splitBaseName,
        planId: planId ?? null,
        subPlanId: subPlanId ?? null,
        yearEnter: yearEnter ?? null,
        numTerm: numTerm ?? null,
        subjectId: subjectId ?? null,
        timetableId: timetableId ?? null,
        subjectName: subjectName ?? null,
        scopeType: timetableId ? 'timetable' : 'plan',
        buckets: splitPreview.map((bucket) => ({
          name: bucket.name,
          kind: splitKind,
          memberIds: bucket.students.map((student) => student.studentId)
        }))
      })

      if (onSelectMany) {
        onSelectMany(result.children)
      } else {
        onSelect(result.children[0] ?? result.parent)
      }
      onClose()
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Не удалось создать расписочные группы из студентов')
    } finally {
      setIsCreating(false)
    }
  }

  const handleCreateSmallAudience = async () => {
    if (!facultyId || !isSmallStudentSet) return

    setIsCreating(true)
    setError('')

    try {
      const created = await createSmallAudienceFromStudentsAction({
        facultyId,
        name: smallAudienceName,
        kind: smallAudienceKind,
        planId: planId ?? null,
        subPlanId: subPlanId ?? null,
        yearEnter: yearEnter ?? null,
        numTerm: numTerm ?? null,
        subjectId: subjectId ?? null,
        timetableId: timetableId ?? null,
        subjectName: subjectName ?? null,
        scopeType: timetableId ? 'timetable' : 'plan',
        memberIds: sortedStudents.map((student) => student.studentId)
      })

      onSelect(created)
      onClose()
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Не удалось создать малый состав из студентов')
    } finally {
      setIsCreating(false)
    }
  }

  if (!isOpen) return null

  const isPageMode = displayMode === 'page'

  return (
    <div className={isPageMode ? 'relative min-h-[720px]' : 'fixed inset-0 z-50'}>
      <ErrorCloud
        isVisible={Boolean(error)}
        message={error}
        onClose={() => {
          setError('')
          setDuplicateAudienceId(null)
        }}
        actions={duplicateAudienceId != null ? (
          <>
            <button
              type="button"
              onClick={() => {
                setIsNameDialogOpen(false)
                setActiveTab('saved')
                setSelectedSavedAudienceId(duplicateAudienceId)
                setSelectedSavedAudienceIds(new Set([duplicateAudienceId]))
                setDuplicateAudienceId(null)
                setError('')
              }}
              className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              Открыть существующий
            </button>
            <button
              type="button"
              onClick={() => {
                setDuplicateAudienceId(null)
                setError('')
                const input = document.getElementById('audience-name-input') as HTMLInputElement | null
                input?.focus()
                input?.select()
              }}
              className="rounded-md border border-[#cbd5e1] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] hover:bg-[#f8fafc]"
            >
              Сохранить под другим именем
            </button>
          </>
        ) : undefined}
      />
      {!isPageMode ? <div className="absolute inset-0 bg-black/25" onClick={onClose} /> : null}
      <div
        ref={audienceWindowRef}
        className={isPageMode
          ? 'relative flex h-[calc(100vh-210px)] min-h-[720px] w-full flex-col overflow-hidden rounded-lg border border-[#dbe4ee] bg-white shadow-[var(--app-shadow-lg)]'
          : `${oneCWindowClassName} absolute z-10 flex flex-col overflow-hidden`}
        style={isPageMode ? undefined : windowStyle}
      >
        {!isPageMode ? <div
          className={`${oneCHeaderClassName} flex items-start justify-between gap-4 px-5 py-4`}
          onMouseDown={handleHeaderMouseDown}
        >
          <div>
            <h3 className="text-lg font-semibold text-[#020817]">Состав слушателей</h3>
            <div className="mt-3 grid gap-2 text-xs text-[#475569] sm:grid-cols-2">
              <span className="rounded-md bg-white px-2 py-1">Учебный план: <strong>{contextValue(planName ?? planId)}</strong></span>
              <span className="rounded-md bg-white px-2 py-1">
                {isPlanFlowContext && normalizedAllowedSubPlans.length !== 1 ? 'Подпланы' : 'Подплан'}:{' '}
                <strong>
                  {isPlanFlowContext
                    ? normalizedAllowedSubPlans.length === 1
                      ? `${normalizedAllowedSubPlans[0].name} (ID: ${normalizedAllowedSubPlans[0].id})`
                      : `${normalizedAllowedSubPlans.length || new Set(allowedSubPlanIds ?? []).size}`
                    : contextValue(subPlanName && subPlanId ? `${subPlanName} (ID: ${subPlanId})` : subPlanName ?? subPlanId)}
                </strong>
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-xs text-[#475569]">
              <div className="min-w-0">
                Год поступления: <strong className="text-[#020817]">{contextValue(yearEnter)}</strong>, Семестр: <strong className="text-[#020817]">{contextValue(numTerm)}</strong>
              </div>
              {activeTab === 'plan' && (
                <div className="min-w-0 text-right">
                  Специальность: <strong className="text-[#020817]">{specialityLabel}</strong>
                </div>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <HelpIconButton
              onClick={() => setIsHelpOpen(true)}
              title="Справка по выбору состава слушателей"
            />
            <button
              type="button"
              onClick={onClose}
              onMouseDown={(event) => event.stopPropagation()}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-xl text-[#64748b] hover:bg-[#e2e8f0] hover:text-[#020817]"
              aria-label="Закрыть"
            >
              ×
            </button>
          </div>
        </div> : null}

        {!hasContext ? (
          <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-[#64748b]">
            Сначала выберите учебный план, подплан или поток и год набора. После этого можно будет выбрать группы слушателей.
          </div>
        ) : (
          <>
            <div className={`flex min-h-0 flex-auto flex-col px-5 ${activeTab === 'saved' ? 'py-2.5' : 'py-4'}`}>
              {activeTab === 'plan' ? (
                <>
                  {isLoading ? <div className="py-12 text-center text-sm text-[#64748b]">Загрузка групп...</div> : null}
                  {!isLoading && renderGroups.length === 0 ? (
                    <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-[#dbe4ee] bg-white p-4">
                      {isStudentsLoading ? (
                        <div className="py-10 text-center text-sm text-[#64748b]">Загрузка студентов...</div>
                      ) : hasStudentSplitOption ? (
                        <div className="space-y-4">
                          <div className="rounded-md border border-[#dbeafe] bg-[#f8fbff] px-4 py-3">
                            <div className="text-sm font-semibold text-[#0b2b50]">Группы из АИС Студент не найдены, но найден список студентов</div>
                            <div className="mt-1 text-sm text-[#64748b]">
                              Можно создать расписочные составы с конкретными участниками. Такие составы подходят для персонального расписания студентов.
                            </div>
                            <div className="mt-2 text-sm text-[#020817]">
                              Найдено: <strong>{sortedStudents.length}</strong> студентов
                              {draftOnlyCount ? <span className="text-[#64748b]">, плановая численность: {draftOnlyCount}</span> : null}
                            </div>
                          </div>

                          {isSmallStudentSet ? (
                            <div className="rounded-lg border border-[#dbe4ee] bg-white p-4 shadow-sm">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <div className="text-sm font-semibold uppercase tracking-wide text-[#b07400]">Малый состав</div>
                                  <h4 className="mt-1 text-lg font-semibold text-[#020817]">{smallAudienceName}</h4>
                                  <div className="mt-1 text-sm text-[#64748b]">
                                    Количество студентов: <strong className="text-[#020817]">{sortedStudents.length}</strong>
                                  </div>
                                </div>
                                <div className="rounded-full bg-[#e7f1fb] px-3 py-1 text-xs font-semibold text-[#2f6f9f]">
                                  {smallAudienceKind === 'elective_group' ? 'elective_group' : 'small_group'}
                                </div>
                              </div>

                              {isGeneralizedSubjectName ? (
                                <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                                  Это обобщенная строка учебного плана. Для расписания желательно указать конкретное название читаемой дисциплины.
                                </div>
                              ) : null}

                              <label className="mt-4 block text-sm font-semibold text-[#334155]">
                                Название состава
                                <input
                                  value={splitNameDraft}
                                  onChange={(event) => setSplitNameDraft(event.target.value)}
                                  placeholder={subjectName || 'Малый состав'}
                                  className="mt-1 h-10 w-full rounded-md border border-[#cbd5e1] px-3 text-sm font-normal text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
                                />
                              </label>

                              <div className="mt-4 flex flex-wrap items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => setIsSmallStudentListOpen((current) => !current)}
                                  className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#334155] shadow-sm hover:bg-[#f8fafc]"
                                >
                                  Показать список студентов
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCreateSmallAudience()}
                                  disabled={isCreating}
                                  className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
                                >
                                  {isCreating ? 'Создание...' : 'Создать состав и выбрать'}
                                </button>
                              </div>

                              {isSmallStudentListOpen ? (
                                <div className="mt-4 rounded-md border border-[#e2e8f0] bg-[#f8fafc] p-3">
                                  <div className="grid gap-1 text-sm text-[#334155] sm:grid-cols-2">
                                    {sortedStudents.map((student) => (
                                      <div key={student.studentId} className="truncate">
                                        {student.fullName || student.label}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            <>
                          <div className="grid gap-3 md:grid-cols-2">
                            <label className="block text-sm font-semibold text-[#334155]">
                              Название родительского потока
                              <input
                                value={splitNameDraft}
                                onChange={(event) => setSplitNameDraft(event.target.value)}
                                placeholder={subjectName ? `${subjectName}: расписочные группы` : 'Расписочные группы'}
                                className="mt-1 h-10 w-full rounded-md border border-[#cbd5e1] px-3 text-sm font-normal text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
                              />
                            </label>
                            <label className="block text-sm font-semibold text-[#334155]">
                              Тип разбиения
                              <select
                                value={splitKind}
                                onChange={(event) => setSplitKind(event.target.value as AudienceSplitKind)}
                                className="mt-1 h-10 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 text-sm font-normal"
                              >
                                {splitKindOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                              </select>
                            </label>
                          </div>

                          <div className="grid gap-3 md:grid-cols-[180px_1fr_1fr]">
                            <label className="block text-sm font-semibold text-[#334155]">
                              Способ
                              <select
                                value={splitMode}
                                onChange={(event) => setSplitMode(event.target.value as SplitMode)}
                                className="mt-1 h-10 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 text-sm font-normal"
                              >
                                <option value="count">Количество составов</option>
                                <option value="size">Размер состава</option>
                              </select>
                            </label>
                            <label className="block text-sm font-semibold text-[#334155]">
                              Количество составов
                              <input
                                type="number"
                                min={1}
                                max={Math.max(1, sortedStudents.length)}
                                value={splitCountDraft}
                                disabled={splitMode !== 'count'}
                                onChange={(event) => setSplitCountDraft(event.target.value)}
                                className="mt-1 h-10 w-full rounded-md border border-[#cbd5e1] px-3 text-sm font-normal disabled:bg-[#f1f5f9] disabled:text-[#94a3b8]"
                              />
                            </label>
                            <label className="block text-sm font-semibold text-[#334155]">
                              Размер состава
                              <input
                                type="number"
                                min={1}
                                max={Math.max(1, sortedStudents.length)}
                                value={splitSizeDraft}
                                disabled={splitMode !== 'size'}
                                onChange={(event) => setSplitSizeDraft(event.target.value)}
                                className="mt-1 h-10 w-full rounded-md border border-[#cbd5e1] px-3 text-sm font-normal disabled:bg-[#f1f5f9] disabled:text-[#94a3b8]"
                              />
                            </label>
                          </div>

                          <div className="overflow-hidden rounded-lg border border-[#dbe4ee]">
                            <div className="border-b border-[#e2e8f0] bg-[#fffdf2] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[#64748b]">
                              Предпросмотр
                            </div>
                            <div className="max-h-64 divide-y divide-[#e2e8f0] overflow-auto">
                              {splitPreview.map((bucket) => (
                                <details key={bucket.index} className="group bg-white">
                                  <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-[#fff8d9]">
                                    <span className="font-semibold text-[#020817]">{bucket.name}</span>
                                    <span className="text-[#64748b]">{bucket.students.length} студентов</span>
                                  </summary>
                                  <div className="grid gap-1 px-4 pb-3 text-xs text-[#475569] sm:grid-cols-2">
                                    {bucket.students.slice(0, 12).map((student) => (
                                      <div key={student.studentId} className="truncate">
                                        {student.fullName || student.label}
                                      </div>
                                    ))}
                                    {bucket.students.length > 12 ? <div className="text-[#64748b]">и еще {bucket.students.length - 12}</div> : null}
                                  </div>
                                </details>
                              ))}
                            </div>
                          </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className="flex h-full min-h-[260px] items-center justify-center px-6 text-center text-sm text-[#64748b]">
                          <div>
                            <div>Подходящие группы и активные студенты не найдены.</div>
                            {draftOnlyCount ? (
                              <div className="mt-2">
                                Есть только плановая численность: <strong className="text-[#020817]">{draftOnlyCount}</strong>. Такой черновой состав подойдет для планирования, но персональное расписание студентам будет недоступно.
                              </div>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}
                  {!isLoading && renderGroups.length > 0 ? (
                    <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-[#dbe4ee]">
                      <table className="w-full border-collapse text-sm">
                        <thead className="sticky top-0 z-10 bg-[#fffdf2] text-left text-xs uppercase tracking-wide text-[#64748b] shadow-[0_1px_0_#dbe4ee]">
                          <tr>
                            <th className="w-12 px-3 py-3">
                              <input
                                ref={selectAllRef}
                                type="checkbox"
                                checked={allVisibleSelected}
                                disabled={renderGroups.length === 0}
                                onChange={(event) => toggleAllVisibleGroups(event.target.checked)}
                                className="cursor-pointer disabled:cursor-default disabled:opacity-50"
                                aria-label="Выбрать все группы"
                              />
                            </th>
                            <th className="px-3 py-3">Группа</th>
                            <th className="w-32 px-3 py-3 text-right">Студентов</th>
                            <th className="px-3 py-3 text-right">Специализация / профиль</th>
                          </tr>
                        </thead>
                        <tbody>
                          {renderGroups.map((group) => {
                            const checked = selectedIds.has(group.groupId)
                            return (
                              <tr
                                key={`${group.groupId}-${group.subPlanId ?? 'none'}`}
                                title={group.sourceLabel ?? `АИС Студент, Group_Stud #${group.groupId}`}
                                className={`border-t border-[#e2e8f0] ${checked ? oneCSelectedRowClassName : 'bg-white hover:bg-[#fff8d9]'}`}
                              >
                                <td className="px-3 py-3 align-top">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(event) => toggleGroup(group.groupId, event.target.checked)}
                                    className="cursor-pointer"
                                  />
                                </td>
                                <td className="px-3 py-3 align-top">
                                  <button
                                    type="button"
                                    onClick={() => toggleGroup(group.groupId, !checked)}
                                    className="cursor-pointer text-left font-semibold text-[#020817] hover:text-[#2f6f9f]"
                                  >
                                    {group.groupName}
                                  </button>
                                  <div className="mt-1 text-xs text-[#64748b]">
                                    Год набора: {group.yearEnter ?? 'не указан'}
                                  </div>
                                  {(group.studentCount ?? 0) <= 0 ? (
                                    <div className="mt-1 text-xs font-semibold text-[#b45309]">
                                      Контингент не распределён
                                    </div>
                                  ) : null}
                                </td>
                                <td className="px-3 py-3 text-right align-top font-semibold">{group.studentCount ?? 0}</td>
                                <td className="px-3 py-3 text-right align-top text-[#334155]">{group.specializationName || '—'}</td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="flex min-h-0 flex-auto flex-col">
                  <div className="mb-2 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#475569]">
                    <div className="relative w-44 max-w-full shrink-0">
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]">
                        <circle cx="10.5" cy="10.5" r="6" />
                        <path d="m15 15 4 4" strokeLinecap="round" />
                      </svg>
                      <input
                        ref={savedAudienceSearchRef}
                        autoFocus={!isPageMode}
                        aria-label="Поиск групп, подгрупп и потоков"
                        placeholder="Номер или название"
                        value={savedAudienceQuery}
                        onChange={(event) => {
                          setSavedAudienceQuery(event.target.value)
                          if (savedAudienceListRef.current) savedAudienceListRef.current.scrollTop = 0
                        }}
                        className="h-8 w-full rounded-md border border-[#cbd5e1] bg-white pl-7 pr-7 text-sm text-[#020817] outline-none placeholder:text-[#64748b] focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/25"
                      />
                      {savedAudienceQuery ? (
                        <button
                          type="button"
                          aria-label="Очистить поиск"
                          title="Очистить поиск"
                          onClick={() => {
                            setSavedAudienceQuery('')
                            savedAudienceSearchRef.current?.focus()
                          }}
                          className="absolute right-1 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-lg text-[#475569] hover:bg-[#eef2f7]"
                        >
                          ×
                        </button>
                      ) : null}
                    </div>
                    <span role="status">
                      {isSavedLoading ? 'Загрузка составов…' : (
                        <>Подходящих: <strong>{compatibleSavedAudienceCount}</strong>
                          {incompatibleSavedAudienceCount > 0 && (
                            <> · {showIncompatibleAudiences ? 'Несовместимых' : 'Скрыто'}: <strong>{incompatibleSavedAudienceCount}</strong></>
                          )}
                        </>
                      )}
                    </span>
                    <label className="ml-auto flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={showIncompatibleAudiences}
                        onChange={(event) => setShowIncompatibleAudiences(event.target.checked)}
                      />
                      Показать несовместимые
                    </label>
                  </div>
                  {isSavedLoading && (
                    <div className={`${savedAudienceListClassName} border-[#dbe4ee] bg-[#f8fafc]`} />
                  )}
                  {!isSavedLoading && visibleSavedAudiences.length === 0 ? (
                    <div className={`${savedAudienceListClassName} flex items-center justify-center border-dashed border-[#cbd5e1] px-6 text-center text-sm text-[#64748b]`}>
                      {matchingSavedAudiences.length > 0
                        ? 'Подходящие составы не найдены. Включите «Показать несовместимые» для диагностики.'
                        : savedAudienceQuery.trim()
                          ? 'По этому запросу ничего не найдено.'
                          : 'Сохранённые составы не найдены.'}
                    </div>
                  ) : null}
                  {!isSavedLoading && visibleSavedAudiences.length > 0 ? (
                    <div ref={savedAudienceListRef} className={`${savedAudienceListClassName} space-y-2 overflow-auto border-[#dbe4ee] bg-[#f8fafc] p-2`}>
                      {visibleSavedAudiences.map(({ audience, compatibility }) => {
                        const selected = selectedSavedAudienceIds.has(audience.id)
                        const unavailable = unavailableSavedAudienceIdSet.has(audience.id)
                        const audienceSubPlanIds = new Set([
                          audience.subPlanId,
                          ...(audience.subPlanIds ?? [])
                        ].map(Number).filter((id) => Number.isFinite(id) && id > 0))
                        const matchingSubPlans = normalizedAllowedSubPlans.filter((item) => audienceSubPlanIds.has(item.id))
                        const planContextLabel = audience.educPlanId
                          ? Number(audience.educPlanId) === Number(planId) && planName
                            ? `${planName} (ID ${audience.educPlanId})`
                            : `ID ${audience.educPlanId}`
                          : 'не указан'
                        const subPlanContextLabel = matchingSubPlans.length > 0
                          ? matchingSubPlans.map((item) => `${item.name} (ID ${item.id})`).join(', ')
                          : audience.subPlanIds.length > 0
                            ? audience.subPlanIds.map((id) => `ID ${id}`).join(', ')
                            : audience.subPlanId
                              ? `ID ${audience.subPlanId}`
                              : 'не указан'
                        return (
                          <div key={audience.id} className="relative">
                          <label
                            onDoubleClick={() => {
                              if (unavailable) return
                              if (!compatibility.compatible) return
                              onSelect(audience)
                              onClose()
                            }}
                            className={`block w-full rounded-md border px-3 py-2.5 pr-12 text-left shadow-sm transition focus-within:ring-2 focus-within:ring-[#3b7fb3]/40 ${
                              unavailable
                                ? 'cursor-not-allowed border-[#d8dee8] bg-[#eef1f5] text-[#64748b] opacity-80'
                                :
                              selected
                                ? compatibility.compatible
                                  ? compatibility.warning
                                    ? 'border-[#f59e0b] bg-[#fffbeb] ring-1 ring-[#f59e0b]'
                                    : 'border-[#3b7fb3] bg-[#e7f1fb] ring-1 ring-[#3b7fb3]'
                                  : 'border-[#ef4444] bg-[#fff1f2] ring-1 ring-[#ef4444]'
                                : compatibility.compatible
                                  ? compatibility.warning
                                    ? 'border-[#f4c97a] bg-[#fffbeb] hover:bg-[#fff7d6]'
                                    : 'border-[#dbe4ee] bg-white hover:bg-[#f3f8fc]'
                                  : 'cursor-not-allowed border-[#fecdd3] bg-[#fff7f7] opacity-90'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <input
                                    type="checkbox"
                                    aria-label={audience.name}
                                    checked={selectedSavedAudienceIds.has(audience.id)}
                                    disabled={unavailable || (!compatibility.compatible && !selected)}
                                    onChange={(event) => {
                                      event.stopPropagation()
                                      toggleSavedAudience(audience.id, event.target.checked)
                                    }}
                                    onClick={(event) => event.stopPropagation()}
                                    className="mt-0.5 cursor-pointer disabled:cursor-not-allowed"
                                  />
                                  <span className="font-semibold text-[#020817] [overflow-wrap:anywhere]">{audience.name}</span>
                                  <span className="rounded bg-[#eef2f7] px-1.5 py-0.5 text-[11px] font-medium text-[#475569]">
                                    {savedAudienceTypeLabels[audience.type]}
                                  </span>
                                  {audience.parentAudienceName && (
                                    <span className="text-xs text-[#475569]">группа {audience.parentAudienceName}</span>
                                  )}
                                  {process.env.NODE_ENV !== 'production' ? (
                                    <span className="rounded bg-[#eef2f7] px-1.5 py-0.5 text-[10px] font-semibold text-[#64748b]">ID {audience.id}</span>
                                  ) : null}
                                </div>
                              </div>
                              {(unavailable || compatibility.warning || !compatibility.compatible) && (
                              <div className={`max-w-full rounded-xl px-2 py-1 text-xs font-semibold ${unavailable ? 'bg-[#dfe5ec] text-[#64748b]' : compatibility.warning ? 'bg-[#fef3c7] text-[#b45309]' : 'bg-[#fee2e2] text-[#b91c1c]'}`}>
                                {unavailable
                                  ? unavailableAudienceIdSet.has(audience.id)
                                    ? `уже используется${subjectName ? `: ${subjectName}` : ' в занятии'}`
                                    : 'содержит уже распределённые группы'
                                  : compatibility.label}
                              </div>
                              )}
                            </div>
                            <div className="mt-1 text-xs text-[#64748b]">
                              План: {planContextLabel}. Подплан: {subPlanContextLabel}.
                            </div>
                            {(audience.yearEnter !== yearEnter || audience.numTerm !== numTerm) && (
                              <div className="mt-1 text-xs text-[#64748b]">
                                {audience.yearEnter ? `Год набора ${audience.yearEnter}` : 'Год набора не указан'}
                                {audience.numTerm ? `, семестр ${audience.numTerm}` : ', семестр не указан'}
                              </div>
                            )}
                            <div className="mt-1 text-xs text-[#475569]" title={audienceSourceGroupsLabel(audience)}>
                              {audienceCompositionLabel(audience)}
                            </div>
                          </label>
                          <button
                            type="button"
                            title="Редактировать состав"
                            aria-label="Редактировать состав"
                            onClick={(event) => {
                              event.stopPropagation()
                              setEditAudienceId(audience.id)
                            }}
                            className="absolute bottom-2 right-2 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white text-[#2f6f9f] shadow-sm hover:border-[#3b7fb3] hover:bg-[#eef6fc]"
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
                            </svg>
                          </button>
                          </div>
                        )
                      })}
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            <div className={`${oneCFooterClassName} flex flex-wrap items-center justify-between gap-3 px-5 py-4`}>
              {activeTab === 'plan' ? (
                <>
                  {hasStudentSplitOption ? (
                    isSmallStudentSet ? (
                      <div className="text-sm text-[#334155]">
                        Малый состав: <strong>{sortedStudents.length}</strong> студентов. Создание доступно в карточке выше.
                      </div>
                    ) : (
                      <>
                        <div className="text-sm text-[#334155]">
                          Будет создано: <strong>{splitPreview.length}</strong> составов, <strong>{sortedStudents.length}</strong> студентов
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCreateStudentSplit()}
                          disabled={splitPreview.length === 0 || isCreating}
                          className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
                        >
                          {isCreating ? 'Создание...' : 'Создать составы и выбрать'}
                        </button>
                      </>
                    )
                  ) : (
                    <>
                      <div className="text-sm text-[#334155]">
                          Выбрано: <strong>{selectedRows.length}</strong> {pluralGroups(selectedRows.length)}, плановая численность: <strong>{selectedPlannedCount}</strong> студентов
                      </div>
                      <button
                        type="button"
                        onClick={openNameDialog}
                        disabled={selectedRows.length === 0 || isCreating}
                        className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
                      >
                        {isCreating ? 'Создание...' : 'Создать состав и выбрать'}
                      </button>
                    </>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#334155] shadow-sm hover:bg-[#f8fafc]"
                  >
                    Отмена
                  </button>
                  {selectedSavedAudiences.length > 0 && (
                    <span className="ml-auto text-sm text-[#475569]">Выбрано: <strong>{selectedSavedAudiences.length}</strong></span>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCreateAudienceOpen(true)}
                      className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-[#3b7fb3] bg-white px-4 text-sm font-semibold text-[#2f6f9f] shadow-sm hover:bg-[#f0f7fc]"
                    >
                      Создать состав
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectSavedAudience}
                      disabled={selectedSavedAudiences.length === 0 && (
                        !selectedSavedAudience
                        || hiddenSavedAudienceIdSet.has(selectedSavedAudience.id)
                        || unavailableSavedAudienceIdSet.has(selectedSavedAudience.id)
                        || savedCompatibilityById.get(selectedSavedAudience.id)?.compatible !== true
                      )}
                      className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
                    >
                      {selectedSavedAudiences.length > 1 ? 'Выбрать составы' : 'Выбрать состав'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </>
        )}
        {!isPageMode ? <ResizeHandles onResizeMouseDown={handleResizeMouseDown} /> : null}
      </div>
      {isNameDialogOpen ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/20 px-4">
          <div className="w-full max-w-md rounded-lg border border-[#dbe4ee] bg-white shadow-xl">
            <div className="border-b border-[#e2e8f0] px-4 py-3">
              <h4 className="text-base font-semibold text-[#020817]">Название состава</h4>
            </div>
            <div className="px-4 py-4">
              <label className="block text-sm font-semibold text-[#475569]" htmlFor="audience-name-input">
                Состав / группа
              </label>
              <input
                id="audience-name-input"
                value={audienceNameDraft}
                onChange={(event) => {
                  setAudienceNameDraft(event.target.value)
                  setDuplicateAudienceId(null)
                  setError('')
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && audienceNameDraft.trim() && !isCreating) {
                    event.preventDefault()
                    void handleCreate()
                  }
                }}
                autoFocus
                className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
              />
              <div className="mt-2 text-xs text-[#64748b]">
                Выбрано: {selectedRows.length} {pluralGroups(selectedRows.length)}, плановая численность: {selectedPlannedCount} студентов
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#e2e8f0] px-4 py-3">
              <button
                type="button"
                onClick={() => setIsNameDialogOpen(false)}
                disabled={isCreating}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-3 text-sm font-semibold text-[#020817] shadow-sm hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => void handleCreate()}
                disabled={!audienceNameDraft.trim() || isCreating}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-3 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
              >
                {isCreating ? 'Сохранение...' : 'Сохранить и выбрать'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <AudienceEditorModal
        open={isCreateAudienceOpen}
        mode="create"
        audienceId={null}
        defaultContext={{
          facultyId: facultyId ?? null,
          courseNo: numTerm ? Math.ceil(numTerm / 2) : null,
          educPlanId: planId ?? null,
          subPlanId: effectiveSubPlanId,
          educationLevelId: educationLevelId ?? null,
          educationLevelName: educationLevelName ?? null,
          educationFormId: educationFormId ?? null,
          educationFormName: educationFormName ?? null,
          timetableId: timetableId ?? null,
          scopeType: timetableId ? 'timetable' : 'plan',
          subjectId: subjectId ?? null,
          numTerm: numTerm ?? null,
          yearEnter: yearEnter ?? null,
          flowGroups: isPlanFlowContext
            ? availableFlowGroups.map((group) => ({
                groupId: group.groupId,
                groupOwner: group.groupOwner,
                groupName: group.groupName,
                studentIds: Array.from(group.studentIds)
              }))
            : undefined
        }}
        onClose={() => setIsCreateAudienceOpen(false)}
        onSaved={() => setSavedAudiencesRevision((revision) => revision + 1)}
        onDeleted={() => setSavedAudiencesRevision((revision) => revision + 1)}
      />
      <AudienceEditorModal
        open={editAudienceId != null}
        mode="edit"
        audienceId={editAudienceId}
        defaultContext={isPlanFlowContext ? {
          facultyId: facultyId ?? null,
          courseNo: numTerm ? Math.ceil(numTerm / 2) : null,
          educPlanId: planId ?? null,
          subPlanId: effectiveSubPlanId,
          educationLevelId: educationLevelId ?? null,
          educationLevelName: educationLevelName ?? null,
          educationFormId: educationFormId ?? null,
          educationFormName: educationFormName ?? null,
          timetableId: timetableId ?? null,
          scopeType: timetableId ? 'timetable' : 'plan',
          subjectId: subjectId ?? null,
          numTerm: numTerm ?? null,
          yearEnter: yearEnter ?? null,
          flowGroups: normalizedFlowGroups.map((group) => ({
            groupId: group.groupId,
            groupOwner: group.groupOwner,
            groupName: group.groupName,
            studentIds: Array.from(group.studentIds)
          }))
        } : undefined}
        onClose={() => setEditAudienceId(null)}
        onSaved={() => setSavedAudiencesRevision((revision) => revision + 1)}
        onDeleted={() => setSavedAudiencesRevision((revision) => revision + 1)}
      />
      <HelpDocumentDialog
        open={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        title="Справка: выбор состава слушателей"
        summary="Плановые группы, сохранённые составы, совместимость, предупреждения и SQL проверки"
        slug="audience-picker"
        frameTitle="Справка по выбору состава слушателей"
      />
    </div>
  )
}
