'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchActivePlans,
  fetchSchedulableSubplans,
  type StudyPlanRow,
  type SubPlanRow
} from '@/app/educplans/actions'
import AppShell from '@/components/AppShell'
import Alert from '@/components/Alert'
import { ErrorCloud } from '@/components/InfoCloud'
import DescriptionDialog from '@/components/modals/DescriptionDialog'
import { ResizeHandles, useWindowChrome } from '@/components/modals/windowChrome'
import { calculateAudienceCount, formatAudienceComposition } from '@/lib/audience-counts'
import AudienceRegistryHeader from './AudienceRegistryHeader'
import AudienceListPanel from './AudienceListPanel'
import EducationContextCard from './EducationContextCard'
import AudienceUsagePopover from './AudienceUsagePopover'
import {
  deleteAudienceAction,
  getAvailableGroupsForAudienceAction,
  getAudienceDetailAction,
  getIndividualStudentsForAudienceAction,
  getAudienceSourceGroupStudentsAction,
  getAudienceSourceGroupsStudentsAction,
  listCompatibleAudiencesForSeriesAction,
  listAudienceSummariesAction,
  previewAudienceStructureAction,
  previewStreamCompositionAction,
  saveAudienceAction,
  searchAudienceSourceGroupsAction,
  searchEligibleStudentsForAudienceSourceAction,
} from '../actions'
import type {
  AudienceDetail,
  AudienceSaveResult,
  AudienceSummary,
  AudienceStructurePreview,
  AudienceType,
  DerivedAudienceEducationContext,
  SourceGroupSummary,
  SourceStudentSummary
} from '@/lib/audienceTypes'

const typeOptions: Array<{ value: AudienceType | 'all'; label: string }> = [
  { value: 'all', label: 'Все типы' },
  { value: 'group', label: 'Учебная группа' },
  { value: 'subgroup', label: 'Подгруппа' },
  { value: 'stream', label: 'Поток' },
  { value: 'virtual', label: 'Индивидуальный состав' }
]

const editableTypeOptions = typeOptions.filter((item): item is { value: AudienceType; label: string } => item.value !== 'all')

type EditorState = {
  id: number | null
  name: string
  type: AudienceType
  courseNo: number | null
  comment: string
  expectedCount: string
  isActive: boolean
  educPlanId: number | null
  subPlanId: number | null
  subPlanIds: number[]
  baseGroup: SourceGroupSummary | null
  parentAudienceId: number | null
  members: SourceStudentSummary[]
  partIds: number[]
}

type AudienceDuplicateWarning = Extract<AudienceSaveResult, { code: 'AUDIENCE_DUPLICATE' }>

type AudienceGroupUsage = {
  id: number
  name: string
  typeLabel: string
  memberCount: number
  isActive: boolean
}

function buildGroupUsageById(
  audiences: AudienceSummary[],
  currentAudienceId: number | null | undefined
): Record<number, AudienceGroupUsage[]> {
  const usageByGroupId = new Map<number, Map<number, AudienceGroupUsage>>()

  for (const audience of audiences) {
    if (audience.id === currentAudienceId) continue

    const groupIds = new Set<number>()
    for (const group of audience.groups) groupIds.add(group.groupId)
    if (audience.sourceGroupId) groupIds.add(audience.sourceGroupId)
    for (const source of audience.sources) {
      if (source.sourceEntity.toLowerCase() !== 'group') continue
      const groupId = Number(source.sourceKey)
      if (Number.isFinite(groupId) && groupId > 0) groupIds.add(groupId)
    }

    for (const groupId of groupIds) {
      const usages = usageByGroupId.get(groupId) ?? new Map<number, AudienceGroupUsage>()
      usages.set(audience.id, {
        id: audience.id,
        name: audience.name,
        typeLabel: typeLabel(audience.type),
        memberCount: audience.actualMemberCount && audience.actualMemberCount > 0
          ? audience.actualMemberCount
          : audience.effectiveMemberCount ?? audience.memberCount ?? audience.expectedCount ?? 0,
        isActive: audience.isActive
      })
      usageByGroupId.set(groupId, usages)
    }
  }

  return Object.fromEntries(
    Array.from(usageByGroupId, ([groupId, usages]) => [
      groupId,
      Array.from(usages.values()).sort((left, right) => left.name.localeCompare(right.name, 'ru'))
    ])
  )
}

const emptyEditor: EditorState = {
  id: null,
  name: '',
  type: 'group',
  courseNo: null,
  comment: '',
  expectedCount: '',
  isActive: true,
  educPlanId: null,
  subPlanId: null,
  subPlanIds: [],
  baseGroup: null,
  parentAudienceId: null,
  members: [],
  partIds: []
}

function typeLabel(type: AudienceType): string {
  return editableTypeOptions.find((item) => item.value === type)?.label ?? type
}

function countLabel(audience: AudienceSummary): string {
  const value = audience.actualMemberCount && audience.actualMemberCount > 0
    ? audience.actualMemberCount
    : audience.effectiveMemberCount ?? audience.memberCount ?? audience.expectedCount ?? 0
  return `${value} чел.`
}

function sourceGroupsLabel(audience: AudienceSummary): string {
  if (!audience.groups.length) return 'без исходных групп'
  return audience.groups.map((group) => group.groupName).join(', ')
}

function memberKey(student: SourceStudentSummary): number {
  return Number(student.studentId)
}

function uniqueMembers(members: SourceStudentSummary[]): SourceStudentSummary[] {
  const result = new Map<number, SourceStudentSummary>()
  for (const member of members) {
    const key = memberKey(member)
    if (!Number.isFinite(key) || key <= 0) continue
    const existing = result.get(key)
    if (!existing) {
      result.set(key, member)
      continue
    }
    const sources = new Set([existing.memberSource, member.memberSource])
    result.set(key, {
      ...existing,
      ...member,
      memberSource: sources.has('group_and_individual') || (sources.has('group') && sources.has('individual'))
        ? 'group_and_individual'
        : member.memberSource ?? existing.memberSource
    })
  }
  return Array.from(result.values())
}

function pluralCount(value: number, one: string, few: string, many: string): string {
  const absolute = Math.abs(value)
  const mod10 = absolute % 10
  const mod100 = absolute % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

function mapDetailToEditor(detail: AudienceDetail): EditorState {
  const baseGroup = detail.baseGroupId
    ? {
        groupId: detail.baseGroupId,
        groupName: detail.sourceGroupName ?? detail.groups[0]?.groupName ?? String(detail.baseGroupId),
        facultyId: detail.facultyId ?? 0,
        yearEnter: detail.yearEnter,
        planId: detail.educPlanId,
        planName: null,
        subPlanId: detail.subPlanId,
        subPlanName: null,
        studentCount: detail.groups[0]?.studentCount ?? null
      }
    : null

  return {
    id: detail.id,
    name: detail.name,
    type: detail.type,
    courseNo: detail.courseNo || null,
    comment: detail.comment ?? '',
    expectedCount: detail.expectedCount == null ? '' : String(detail.expectedCount),
    isActive: detail.isActive,
    educPlanId: detail.educPlanId,
    subPlanId: detail.subPlanId,
    subPlanIds: detail.subPlanIds,
    baseGroup,
    parentAudienceId: detail.parentAudienceId,
    members: uniqueMembers(detail.members.map((member) => ({
      studentId: member.studentId,
      entrantId: member.entrantId,
      label: member.label,
      studiesNum: member.studiesNum,
      fullName: member.fullName,
      groupId: member.sourceGroupId ?? 0,
      groupName: member.sourceGroupName ?? '',
      memberSource: member.membershipType === 'group_and_individual'
        ? 'group_and_individual'
        : member.isManual
          ? 'individual'
          : 'group'
    }))),
    partIds: detail.parts.map((part) => part.childAudienceId)
  }
}

type AudienceManagerProps = {
  initialAudienceId?: number | null
  mode?: 'page' | 'modal'
  createContext?: {
    facultyId?: number | null
    timetableId?: number | null
    scopeType?: 'faculty' | 'plan' | 'subject' | 'timetable' | 'series' | null
    courseNo?: number | null
    educPlanId?: number | null
    subPlanId?: number | null
    educationLevelId?: number | null
    educationLevelName?: string | null
    educationFormId?: number | null
    educationFormName?: string | null
    subjectId?: number | null
    numTerm?: number | null
    yearEnter?: number | null
    flowGroups?: Array<{
      groupId: number
      groupOwner: string
      groupName: string
      studentIds: number[]
    }>
  }
  onSaved?: () => void
  onDeleted?: () => void
  onCancel?: () => void
}

function selectedGroupStateFromDetail(detail: AudienceDetail, availableGroups: SourceGroupSummary[] = []): {
  groupIds: Set<number>
  memberIdsByGroup: Record<number, number[]>
} {
  const groupIds = new Set<number>()

  for (const group of detail.groups) {
    if (Number.isFinite(group.groupId) && group.groupId > 0) groupIds.add(group.groupId)
  }
  for (const source of detail.sources) {
    if (source.sourceEntity.toLowerCase() !== 'group') continue
    const groupId = Number(source.sourceKey)
    if (Number.isFinite(groupId) && groupId > 0) groupIds.add(groupId)
  }
  for (const member of detail.members) {
    if (!member.isManual && member.sourceGroupId && member.sourceGroupId > 0) {
      groupIds.add(member.sourceGroupId)
    }
  }

  const memberIdsByCurrentGroup = new Map<number, Set<number>>()
  for (const member of detail.members) {
    if (!member.sourceGroupId || member.sourceGroupId <= 0) continue
    const memberIds = memberIdsByCurrentGroup.get(member.sourceGroupId) ?? new Set<number>()
    memberIds.add(member.studentId)
    memberIdsByCurrentGroup.set(member.sourceGroupId, memberIds)
  }
  for (const group of availableGroups) {
    const expectedCount = Math.max(0, Number(group.studentCount) || 0)
    const memberIds = memberIdsByCurrentGroup.get(group.groupId)
    if (expectedCount > 0 && memberIds && memberIds.size >= expectedCount && !groupIds.has(group.groupId)) {
      groupIds.add(group.groupId)
    }
  }

  const memberIdsByGroup: Record<number, number[]> = {}
  for (const groupId of groupIds) {
    memberIdsByGroup[groupId] = detail.members
      .filter((member) => member.sourceGroupId === groupId)
      .map((member) => member.studentId)
  }

  return { groupIds, memberIdsByGroup }
}

export default function AudienceManager({ initialAudienceId = null, mode = 'page', createContext, onSaved, onDeleted, onCancel }: AudienceManagerProps) {
  const isModal = mode === 'modal'
  const [facultyId, setFacultyId] = useState(0)
  const [items, setItems] = useState<AudienceSummary[]>([])
  const [allItems, setAllItems] = useState<AudienceSummary[]>([])
  const [filterType, setFilterType] = useState<AudienceType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [editor, setEditor] = useState<EditorState>(() => ({
    ...emptyEditor,
    courseNo: createContext?.courseNo ?? null
  }))
  const [loading, setLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [streamDraftComposition, setStreamDraftComposition] = useState<{
    key: string
    counts: Awaited<ReturnType<typeof previewStreamCompositionAction>> | null
  } | null>(null)
  const [participantsOpen, setParticipantsOpen] = useState(false)
  const [participantsTab, setParticipantsTab] = useState<'groups' | 'students'>('groups')
  const [contextGroups, setContextGroups] = useState<SourceGroupSummary[]>([])
  const [contextStudents, setContextStudents] = useState<SourceStudentSummary[]>([])
  const [groupUsageById, setGroupUsageById] = useState<Record<number, AudienceGroupUsage[]>>({})
  const [participantsLoading, setParticipantsLoading] = useState(false)
  const [participantsNameSort, setParticipantsNameSort] = useState<'asc' | 'desc'>('asc')
  const [participantsSelectionSort, setParticipantsSelectionSort] = useState<'none' | 'selected-first' | 'unselected-first'>('none')
  const participantsSelectAllRef = useRef<HTMLInputElement | null>(null)
  const [selectedContextGroupIds, setSelectedContextGroupIds] = useState<Set<number>>(new Set())
  const [contextGroupMemberIds, setContextGroupMemberIds] = useState<Record<number, number[]>>({})
  const participantsEditorSnapshotRef = useRef<EditorState | null>(null)
  const participantsGroupIdsSnapshotRef = useRef<Set<number>>(new Set())
  const participantsGroupsInitializedForAudienceRef = useRef<number | null>(null)
  const [loadedDetail, setLoadedDetail] = useState<AudienceDetail | null>(null)
  const originalCourseNo = loadedDetail ? loadedDetail.courseNo || null : createContext?.courseNo ?? null
  const originalNumTerm = loadedDetail?.numTerm ?? createContext?.numTerm ?? null
  const originalYearEnter = loadedDetail?.yearEnter ?? createContext?.yearEnter ?? null
  const contextCourseNo = editor.courseNo
  const courseChanged = contextCourseNo !== originalCourseNo
  const initialCourseForYear = originalCourseNo ?? (originalNumTerm ? Math.ceil(originalNumTerm / 2) : null)
  const academicYearStart = initialCourseForYear && originalYearEnter
    ? originalYearEnter + initialCourseForYear - 1
    : null
  const semesterInCourse = originalNumTerm ? (originalNumTerm % 2 === 0 ? 2 : 1) : null
  const contextNumTerm = courseChanged
    ? contextCourseNo && semesterInCourse ? (contextCourseNo - 1) * 2 + semesterInCourse : null
    : originalNumTerm
  const contextYearEnter = courseChanged
    ? contextCourseNo && academicYearStart ? academicYearStart - contextCourseNo + 1 : null
    : originalYearEnter
  const [planOptions, setPlanOptions] = useState<StudyPlanRow[]>([])
  const [subPlanOptions, setSubPlanOptions] = useState<SubPlanRow[]>([])
  const [plansLoading, setPlansLoading] = useState(false)
  const [subPlansLoading, setSubPlansLoading] = useState(false)
  const [subPlansDialogOpen, setSubPlansDialogOpen] = useState(false)
  const [subPlansDialogIds, setSubPlansDialogIds] = useState<number[]>([])
  const [subPlansQuery, setSubPlansQuery] = useState('')
  const [structurePreview, setStructurePreview] = useState<AudienceStructurePreview | null>(null)
  const [structurePreviewLoading, setStructurePreviewLoading] = useState(false)
  const structurePreviewStartedRef = useRef(false)
  const flowGroupMemberIds = useMemo(() => {
    const result = new Map<number, Set<number>>()
    for (const group of createContext?.flowGroups ?? []) {
      const groupId = Number(group.groupId)
      if (!Number.isFinite(groupId) || groupId <= 0) continue
      const memberIds = result.get(groupId) ?? new Set<number>()
      for (const studentId of group.studentIds ?? []) {
        const normalizedStudentId = Number(studentId)
        if (Number.isFinite(normalizedStudentId) && normalizedStudentId > 0) memberIds.add(normalizedStudentId)
      }
      result.set(groupId, memberIds)
    }
    return result
  }, [createContext?.flowGroups])
  const flowGroupsKey = Array.from(flowGroupMemberIds.entries())
    .map(([groupId, memberIds]) => `${groupId}:${Array.from(memberIds).sort((a, b) => a - b).join('.')}`)
    .sort()
    .join('|')
  const hasPlanFlowContext = flowGroupMemberIds.size > 0 && !courseChanged
  const participantsLoadMode = hasPlanFlowContext ? 'flow' : participantsTab
  const {
    windowStyle: participantsWindowStyle,
    handleHeaderMouseDown: handleParticipantsHeaderMouseDown,
    handleResizeMouseDown: handleParticipantsResizeMouseDown
  } = useWindowChrome({
    defaultState: { x: 180, y: 90, width: 900, height: 650 },
    minWidth: 520,
    minHeight: 400,
    storageKey: 'audienceParticipantsModal'
  })

  const openParticipants = () => {
    participantsEditorSnapshotRef.current = {
      ...editor,
      members: [...editor.members],
      partIds: [...editor.partIds]
    }
    participantsGroupIdsSnapshotRef.current = new Set(selectedContextGroupIds)
    if (editor.type === 'virtual') setParticipantsTab('students')
    setParticipantsOpen(true)
  }

  const cancelParticipants = () => {
    if (participantsEditorSnapshotRef.current) setEditor(participantsEditorSnapshotRef.current)
    setSelectedContextGroupIds(new Set(participantsGroupIdsSnapshotRef.current))
    setParticipantsOpen(false)
  }

  const confirmParticipants = () => {
    participantsEditorSnapshotRef.current = null
    setParticipantsOpen(false)
  }

  useEffect(() => {
    if (!participantsOpen) return
    const handleParticipantsEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      cancelParticipants()
    }
    document.addEventListener('keydown', handleParticipantsEscape, true)
    return () => document.removeEventListener('keydown', handleParticipantsEscape, true)
  }, [participantsOpen])

  useEffect(() => {
    if (!participantsOpen || !facultyId || editor.type === 'subgroup') return
    if (editor.type === 'virtual' && participantsTab === 'students') {
      setParticipantsLoading(false)
      return
    }
    if (editor.type === 'stream') {
      setParticipantsLoading(false)
      return
    }
    if (hasPlanFlowContext) {
      let cancelled = false
      setParticipantsLoading(true)
      setGroupUsageById({})

      const flowGroups = createContext?.flowGroups ?? []
      Promise.all([
        getAudienceSourceGroupsStudentsAction({
          facultyId,
          groupIds: flowGroups.map((group) => Number(group.groupId))
        }),
        listCompatibleAudiencesForSeriesAction({
          facultyId,
          timetableId: loadedDetail?.timetableId ?? createContext?.timetableId ?? null,
          planId: editor.educPlanId,
          subPlanId: editor.subPlanId,
          yearEnter: contextYearEnter,
          numTerm: contextNumTerm,
          includeAllFaculty: false
        })
      ])
        .then(([loadedStudents, audiences]) => {
          if (cancelled) return
          const studentsByGroupId = new Map<number, SourceStudentSummary[]>()
          for (const student of loadedStudents) {
            const groupId = Number(student.groupId)
            const allowedIds = flowGroupMemberIds.get(groupId)
            if (!allowedIds?.has(memberKey(student))) continue
            const students = studentsByGroupId.get(groupId) ?? []
            students.push(student)
            studentsByGroupId.set(groupId, students)
          }
          const loadedGroups = flowGroups.map((group) => ({
            group,
            students: studentsByGroupId.get(Number(group.groupId)) ?? []
          }))
          const groups: SourceGroupSummary[] = loadedGroups.map(({ group, students }) => ({
            groupId: Number(group.groupId),
            groupName: group.groupName,
            facultyId,
            yearEnter: createContext?.yearEnter ?? null,
            planId: createContext?.educPlanId ?? null,
            planName: null,
            subPlanId: null,
            subPlanName: null,
            studentCount: students.length,
            sourceLabel: `Точный состав потока, Group_Stud #${group.groupId}`
          }))
          const memberIdsByGroup = Object.fromEntries(loadedGroups.map(({ group, students }) => [
            Number(group.groupId),
            students.map((student) => memberKey(student))
          ]))
          const students = uniqueMembers(loadedGroups.flatMap(({ students }) => students))
          setContextGroups(groups)
          setContextStudents(students)
          setContextGroupMemberIds(memberIdsByGroup)
          setGroupUsageById(buildGroupUsageById(audiences, loadedDetail?.id))

          if (loadedDetail && participantsGroupsInitializedForAudienceRef.current !== loadedDetail.id) {
            const selectedGroups = selectedGroupStateFromDetail(loadedDetail, groups)
            setSelectedContextGroupIds(selectedGroups.groupIds)
            participantsGroupIdsSnapshotRef.current = new Set(selectedGroups.groupIds)
            participantsGroupsInitializedForAudienceRef.current = loadedDetail.id
          }
        })
        .catch(() => {
          if (cancelled) return
          setContextGroups([])
          setContextStudents([])
          setGroupUsageById({})
        })
        .finally(() => {
          if (!cancelled) setParticipantsLoading(false)
        })

      return () => {
        cancelled = true
      }
    }
    const context = {
      facultyId,
      planId: editor.educPlanId,
      subPlanId: editor.subPlanId,
      yearEnter: contextYearEnter,
      numTerm: contextNumTerm
    }
    if (participantsTab === 'students' && !context.planId) {
      setContextStudents([])
      return
    }

    let cancelled = false
    setParticipantsLoading(true)
    const availableGroupsRequest = context.planId && context.subPlanId && context.yearEnter
      ? getAvailableGroupsForAudienceAction({
          facultyId,
          planId: Number(context.planId),
          subPlanId: Number(context.subPlanId),
          yearEnter: Number(context.yearEnter)
        })
      : searchAudienceSourceGroupsAction({
          facultyId,
          planId: context.planId,
          subPlanId: context.subPlanId,
          yearEnter: context.yearEnter,
          query: null,
          limit: 100
        })
    const request = participantsTab === 'groups'
      ? Promise.all([
          availableGroupsRequest,
          listCompatibleAudiencesForSeriesAction({
            facultyId,
            timetableId: loadedDetail?.timetableId ?? createContext?.timetableId ?? null,
            planId: context.planId,
            subPlanId: context.subPlanId,
            yearEnter: context.yearEnter,
            numTerm: context.numTerm,
            includeAllFaculty: false
          })
        ]).then(([items, audiences]) => {
          if (cancelled) return
          setContextGroups(items)
          setGroupUsageById(buildGroupUsageById(audiences, loadedDetail?.id))
          if (loadedDetail && participantsGroupsInitializedForAudienceRef.current !== loadedDetail.id) {
            const selectedGroups = selectedGroupStateFromDetail(loadedDetail, items)
            setSelectedContextGroupIds(selectedGroups.groupIds)
            setContextGroupMemberIds(selectedGroups.memberIdsByGroup)
            participantsGroupIdsSnapshotRef.current = new Set(selectedGroups.groupIds)
            participantsGroupsInitializedForAudienceRef.current = loadedDetail.id
          }
        })
      : getIndividualStudentsForAudienceAction({
          facultyId,
          planId: Number(context.planId),
          yearEnter: context.yearEnter
        }).then((items) => { if (!cancelled) setContextStudents(items) })
    request.catch(() => {
      if (cancelled) return
      if (participantsTab === 'groups') {
        setContextGroups([])
        setGroupUsageById({})
      }
      else setContextStudents([])
    }).finally(() => { if (!cancelled) setParticipantsLoading(false) })
    return () => { cancelled = true }
  }, [contextNumTerm, contextYearEnter, createContext?.timetableId, editor.educPlanId, editor.subPlanId, editor.type, facultyId, flowGroupsKey, hasPlanFlowContext, isModal, loadedDetail?.id, loadedDetail?.timetableId, participantsLoadMode, participantsOpen, participantsTab])
  const [saving, setSaving] = useState(false)
  const [descriptionOpen, setDescriptionOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [duplicateWarning, setDuplicateWarning] = useState<AudienceDuplicateWarning | null>(null)

  const [groupQuery, setGroupQuery] = useState('')
  const [groupOptions, setGroupOptions] = useState<SourceGroupSummary[]>([])
  const [studentQuery, setStudentQuery] = useState('')
  const [studentOptions, setStudentOptions] = useState<SourceStudentSummary[]>([])
  const [subgroupParent, setSubgroupParent] = useState<AudienceDetail | null>(null)
  const [subgroupParentError, setSubgroupParentError] = useState('')

  useEffect(() => {
    const saved = Number.parseInt(localStorage.getItem('selectedFacultyId') ?? '', 10)
    if (createContext?.facultyId && createContext.facultyId > 0) setFacultyId(createContext.facultyId)
    else if (Number.isFinite(saved) && saved > 0) setFacultyId(saved)
    if (isModal && initialAudienceId == null) {
      setEditor((current) => ({
        ...current,
        educPlanId: current.educPlanId ?? createContext?.educPlanId ?? null,
        subPlanId: current.subPlanId ?? createContext?.subPlanId ?? null,
        subPlanIds: current.subPlanIds.length > 0
          ? current.subPlanIds
          : createContext?.subPlanId ? [createContext.subPlanId] : [],
        type: current.name || current.baseGroup || current.members.length || current.partIds.length
          ? current.type
          : createContext?.flowGroups?.length ? 'virtual' : 'group'
      }))
    }
  }, [
    createContext?.facultyId,
    createContext?.flowGroups?.length,
    createContext?.educPlanId,
    createContext?.subPlanId,
    initialAudienceId,
    isModal
  ])

  useEffect(() => {
    if (editor.type !== 'group' || !facultyId || !academicYearStart || !contextNumTerm) {
      setPlanOptions([])
      return
    }

    let cancelled = false
    setPlansLoading(true)
    fetchActivePlans({
      nFirm: facultyId,
      yearStart: academicYearStart,
      numTerm: contextNumTerm,
      educLevelId: null,
      fkFormEduc: null
    })
      .then((plans) => { if (!cancelled) setPlanOptions(plans) })
      .catch(() => { if (!cancelled) setPlanOptions([]) })
      .finally(() => { if (!cancelled) setPlansLoading(false) })

    return () => { cancelled = true }
  }, [
    academicYearStart,
    contextNumTerm,
    editor.type,
    facultyId
  ])

  const selectedEditorPlan = useMemo(
    () => planOptions.find((plan) => plan.planId === editor.educPlanId) ?? null,
    [editor.educPlanId, planOptions]
  )

  const mainSubPlanOption = useMemo(
    () => subPlanOptions.find((subPlan) => String(subPlan.subPlanNumber ?? '').trim() === '0') ?? null,
    [subPlanOptions]
  )

  const visibleAdditionalSubPlans = useMemo(() => {
    const normalizedQuery = subPlansQuery.trim().toLocaleLowerCase('ru')
    return subPlanOptions.filter((subPlan) => {
      if (String(subPlan.subPlanNumber ?? '').trim() === '0') return false
      if (!normalizedQuery) return true
      return subPlan.subPlanName.toLocaleLowerCase('ru').includes(normalizedQuery)
        || String(subPlan.subPlanNumber ?? '').includes(normalizedQuery)
    })
  }, [subPlanOptions, subPlansQuery])

  const openSubPlansDialog = () => {
    setSubPlansDialogIds([...editor.subPlanIds])
    setSubPlansQuery('')
    setSubPlansDialogOpen(true)
  }

  const cancelSubPlansDialog = () => {
    setSubPlansDialogOpen(false)
    setSubPlansQuery('')
  }

  const confirmSubPlansDialog = () => {
    const mainSubPlanId = mainSubPlanOption?.subPlanId ?? null
    setEditor((current) => ({
      ...current,
      subPlanId: mainSubPlanId,
      subPlanIds: Array.from(new Set([
        ...(mainSubPlanId ? [mainSubPlanId] : []),
        ...subPlansDialogIds
      ]))
    }))
    setSubPlansDialogOpen(false)
    setSubPlansQuery('')
  }

  useEffect(() => {
    if (!subPlansDialogOpen) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      cancelSubPlansDialog()
    }
    document.addEventListener('keydown', handleEscape, true)
    return () => document.removeEventListener('keydown', handleEscape, true)
  }, [subPlansDialogOpen])

  useEffect(() => {
    if (
      editor.type !== 'group'
      || !facultyId
      || !editor.educPlanId
      || !academicYearStart
      || !contextCourseNo
      || !semesterInCourse
    ) {
      setSubPlanOptions([])
      return
    }

    let cancelled = false
    const requestedPlanId = editor.educPlanId
    setSubPlansLoading(true)
    fetchSchedulableSubplans({
      nFirm: facultyId,
      planId: editor.educPlanId,
      academicYearStart,
      course: contextCourseNo,
      semesterInCourse,
      planActiveStudents: selectedEditorPlan?.activeStudentsCnt ?? null
    })
      .then((subPlans) => {
        if (cancelled) return
        setSubPlanOptions(subPlans)
        const mainSubPlan = subPlans.find((subPlan) => String(subPlan.subPlanNumber ?? '').trim() === '0')
        if (!mainSubPlan) return
        const availableIds = new Set(subPlans.map((subPlan) => subPlan.subPlanId))
        setEditor((current) => {
          if (current.educPlanId !== requestedPlanId) return current
          const selectedIds = current.subPlanIds.filter((subPlanId) => availableIds.has(subPlanId))
          return {
            ...current,
            subPlanId: mainSubPlan.subPlanId,
            subPlanIds: Array.from(new Set([mainSubPlan.subPlanId, ...selectedIds]))
          }
        })
      })
      .catch(() => { if (!cancelled) setSubPlanOptions([]) })
      .finally(() => { if (!cancelled) setSubPlansLoading(false) })

    return () => { cancelled = true }
  }, [
    academicYearStart,
    contextCourseNo,
    editor.educPlanId,
    editor.type,
    facultyId,
    selectedEditorPlan?.activeStudentsCnt,
    semesterInCourse
  ])

  const loadItems = async () => {
    if (!facultyId) return
    setLoading(true)
    setError('')
    try {
      const [filtered, all] = await Promise.all([
        listAudienceSummariesAction({ facultyId, type: filterType, query: query.trim() || null }),
        listAudienceSummariesAction({ facultyId, type: 'all', query: null })
      ])
      setItems(filtered)
      setAllItems(all)
    } catch (loadError) {
      setItems([])
      setAllItems([])
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить составы')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isModal) return
    void loadItems()
  }, [facultyId, filterType, isModal])

  useEffect(() => {
    if (isModal) return
    const timeoutId = window.setTimeout(() => void loadItems(), 250)
    return () => window.clearTimeout(timeoutId)
  }, [isModal, query])

  useEffect(() => {
    if (!isModal || (editor.type !== 'stream' && editor.type !== 'subgroup') || !facultyId) return

    let cancelled = false
    listAudienceSummariesAction({ facultyId, type: 'group', query: null })
      .then((result) => { if (!cancelled) setAllItems(result) })
      .catch(() => { if (!cancelled) setAllItems([]) })

    return () => { cancelled = true }
  }, [createContext?.educPlanId, createContext?.numTerm, createContext?.subPlanId, createContext?.timetableId, createContext?.yearEnter, editor.type, facultyId, isModal, loadedDetail?.educPlanId, loadedDetail?.numTerm, loadedDetail?.subPlanId, loadedDetail?.timetableId, loadedDetail?.yearEnter])

  useEffect(() => {
    if (!facultyId) return
    const timeoutId = window.setTimeout(() => {
      searchAudienceSourceGroupsAction({ facultyId, query: groupQuery.trim() || null, limit: 40 })
        .then(setGroupOptions)
        .catch(() => setGroupOptions([]))
    }, 250)
    return () => window.clearTimeout(timeoutId)
  }, [facultyId, groupQuery])

  useEffect(() => {
    if (!facultyId || editor.type === 'stream' || editor.type === 'subgroup') {
      setStudentOptions([])
      return
    }
    const timeoutId = window.setTimeout(() => {
      searchEligibleStudentsForAudienceSourceAction({
        facultyId,
        query: studentQuery.trim() || null,
        limit: 80
      })
        .then(setStudentOptions)
        .catch(() => setStudentOptions([]))
    }, 250)
    return () => window.clearTimeout(timeoutId)
  }, [editor.type, facultyId, studentQuery])

  useEffect(() => {
    setSubgroupParent(null)
    setSubgroupParentError('')
    if (editor.type !== 'subgroup' || !editor.parentAudienceId) return

    let cancelled = false
    getAudienceDetailAction(editor.parentAudienceId)
      .then((parent) => {
        if (cancelled) return
        if (parent?.type === 'group') setSubgroupParent(parent)
        else setSubgroupParentError('Родительская учебная группа не найдена')
      })
      .catch(() => { if (!cancelled) setSubgroupParentError('Не удалось загрузить студентов родительской группы') })
    return () => { cancelled = true }
  }, [editor.parentAudienceId, editor.type])

  const canonicalEducationContext = useMemo<DerivedAudienceEducationContext | null>(() => {
    const educationLevelId = selectedEditorPlan?.educLevelId ?? createContext?.educationLevelId ?? loadedDetail?.educationLevelId ?? null
    const educationFormId = selectedEditorPlan?.formId ?? createContext?.educationFormId ?? loadedDetail?.educationFormId ?? null
    const persistedContext = loadedDetail?.educationContext ?? null
    if (!educationLevelId || !educationFormId) return persistedContext
    return {
      educationLevelId,
      educationFormId,
      levelStatus: 'single',
      formStatus: 'single',
      levels: [{
        id: educationLevelId,
        name: selectedEditorPlan?.educLevelName ?? createContext?.educationLevelName ?? loadedDetail?.educationLevelName ?? String(educationLevelId)
      }],
      forms: [{
        id: educationFormId,
        name: selectedEditorPlan?.formName ?? createContext?.educationFormName ?? loadedDetail?.educationFormName ?? String(educationFormId)
      }],
      plans: persistedContext?.plans ?? [],
      warnings: persistedContext?.warnings ?? []
    }
  }, [
    createContext?.educationFormId,
    createContext?.educationFormName,
    createContext?.educationLevelId,
    createContext?.educationLevelName,
    loadedDetail?.educationContext,
    loadedDetail?.educationFormId,
    loadedDetail?.educationFormName,
    loadedDetail?.educationLevelId,
    loadedDetail?.educationLevelName,
    selectedEditorPlan?.educLevelId,
    selectedEditorPlan?.educLevelName,
    selectedEditorPlan?.formId,
    selectedEditorPlan?.formName
  ])
  const partOptions = useMemo(
    () => allItems.filter((item) => (
      item.id !== editor.id
      && item.type === 'group'
      && item.isActive
      && (item.sourceSystem == null || item.sourceSystem === 'manual')
    )),
    [allItems, editor.id]
  )
  const editorTimetableId = loadedDetail?.timetableId ?? createContext?.timetableId ?? null
  const subgroupParentOptions = allItems.filter((item) =>
    item.id !== editor.id && item.type === 'group' && item.isActive && item.facultyId === facultyId
    && (editorTimetableId == null || item.timetableId === editorTimetableId)
    && (item.courseNo == null || contextCourseNo == null || item.courseNo === contextCourseNo)
  )

  const previewMemberIdsKey = useMemo(
    () => editor.members.map((member) => member.studentId).sort((left, right) => left - right).join(','),
    [editor.members]
  )
  const previewPartIdsKey = useMemo(
    () => [...editor.partIds].sort((left, right) => left - right).join(','),
    [editor.partIds]
  )
  const inactiveSavedStudentIds = useMemo(() => {
    const members = loadedDetail?.members ?? []
    const currentIds = new Set(members.filter((member) => member.isCurrent).map((member) => member.studentId))
    return new Set(members.filter((member) => !currentIds.has(member.studentId)).map((member) => member.studentId))
  }, [loadedDetail])
  const activeDraftMembers = editor.members.filter((member) => !inactiveSavedStudentIds.has(member.studentId))
  const draftMemberIdsKey = activeDraftMembers.map((member) => member.studentId).sort((a, b) => a - b).join(',')
  const savedParticipantsMatch = useMemo(() => loadedDetail?.type === editor.type
    && loadedDetail.parts.map((part) => part.childAudienceId).sort((a, b) => a - b).join(',') === previewPartIdsKey
    && loadedDetail.members.map((member) => member.studentId).sort((a, b) => a - b).join(',') === previewMemberIdsKey,
  [editor.type, loadedDetail, previewMemberIdsKey, previewPartIdsKey])
  const isStreamDraft = editor.type === 'stream' && !savedParticipantsMatch
    && (previewPartIdsKey.length > 0 || previewMemberIdsKey.length > 0)
  const streamDraftKey = `${editor.id ?? ''}|${previewPartIdsKey}|${draftMemberIdsKey}`
  const draftComposition = isStreamDraft && streamDraftComposition?.key === streamDraftKey ? streamDraftComposition : null

  useEffect(() => {
    if (!isStreamDraft) return
    let cancelled = false
    const parts = previewPartIdsKey ? previewPartIdsKey.split(',').map(Number) : []
    const members = draftMemberIdsKey ? draftMemberIdsKey.split(',').map(Number) : []
    previewStreamCompositionAction(parts, members, editor.id)
      .then((counts) => { if (!cancelled) setStreamDraftComposition({ key: streamDraftKey, counts }) })
      .catch(() => { if (!cancelled) setStreamDraftComposition({ key: streamDraftKey, counts: null }) })
    return () => { cancelled = true }
  }, [draftMemberIdsKey, editor.id, isStreamDraft, previewPartIdsKey, streamDraftKey])
  useEffect(() => {
    if (editor.type === 'stream') {
      setStructurePreview(null)
      return
    }
    const previewContext = {
      facultyId,
      timetableId: loadedDetail?.timetableId ?? createContext?.timetableId ?? null,
      educPlanId: editor.educPlanId,
      educationLevelId: selectedEditorPlan?.educLevelId ?? createContext?.educationLevelId ?? loadedDetail?.educationLevelId ?? null,
      educationLevelName: selectedEditorPlan?.educLevelName ?? createContext?.educationLevelName ?? loadedDetail?.educationLevelName ?? null,
      educationFormId: selectedEditorPlan?.formId ?? createContext?.educationFormId ?? loadedDetail?.educationFormId ?? null,
      educationFormName: selectedEditorPlan?.formName ?? createContext?.educationFormName ?? loadedDetail?.educationFormName ?? null
    }
    const hasParticipants = previewMemberIdsKey.length > 0 || previewPartIdsKey.length > 0
    if (!hasParticipants && !structurePreviewStartedRef.current) return
    if (
      !previewContext.facultyId
      || !previewContext.timetableId
      || !previewContext.educPlanId
      || !previewContext.educationLevelId
      || !previewContext.educationFormId
    ) return

    // React/TypeScript does not preserve property narrowing inside setTimeout.
    // Capture the validated values in an immutable request before creating it.
    const previewRequest = {
      audienceId: editor.id,
      facultyId: previewContext.facultyId,
      timetableId: previewContext.timetableId,
      educPlanId: previewContext.educPlanId,
      educationLevelId: previewContext.educationLevelId,
      educationLevelName: previewContext.educationLevelName,
      educationFormId: previewContext.educationFormId,
      educationFormName: previewContext.educationFormName,
      memberIds: previewMemberIdsKey ? previewMemberIdsKey.split(',').map(Number) : [],
      partAudienceIds: previewPartIdsKey ? previewPartIdsKey.split(',').map(Number) : []
    }

    let cancelled = false
    const timeoutId = window.setTimeout(() => {
      structurePreviewStartedRef.current = true
      setStructurePreview(null)
      setStructurePreviewLoading(true)
      previewAudienceStructureAction(previewRequest)
        .then((nextPreview) => {
          if (!cancelled) setStructurePreview(nextPreview)
        })
        .catch((previewError) => {
          if (!cancelled) setError(previewError instanceof Error ? previewError.message : 'Не удалось пересчитать структуру состава')
        })
        .finally(() => {
          if (!cancelled) setStructurePreviewLoading(false)
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [
    createContext?.educationFormId,
    createContext?.educationFormName,
    createContext?.educationLevelId,
    createContext?.educationLevelName,
    createContext?.timetableId,
    editor.id,
    editor.educPlanId,
    editor.type,
    facultyId,
    loadedDetail?.educationFormId,
    loadedDetail?.educationFormName,
    loadedDetail?.educationLevelId,
    loadedDetail?.educationLevelName,
    loadedDetail?.timetableId,
    previewMemberIdsKey,
    previewPartIdsKey,
    selectedEditorPlan?.educLevelId,
    selectedEditorPlan?.educLevelName,
    selectedEditorPlan?.formId,
    selectedEditorPlan?.formName
  ])

  const actualCount = savedParticipantsMatch
    ? loadedDetail?.actualMemberCount ?? 0
    : editor.type === 'stream' ? draftComposition?.counts?.actualMemberCount ?? 0 : activeDraftMembers.length
  const count = calculateAudienceCount({
    type: editor.type,
    expectedCount: editor.expectedCount.trim() ? Number(editor.expectedCount) : null,
    actualMemberCount: actualCount,
    childExpectedCount: draftComposition?.counts?.childExpectedCount
  })
  const plannedCount = editor.type === 'stream' && savedParticipantsMatch ? loadedDetail?.plannedMemberCount ?? null : count.plannedCount
  const totalCount = plannedCount ?? actualCount
  const selectedIndividualMemberIds = useMemo(() => new Set(
    editor.members
      .filter((member) => member.memberSource === 'individual' || member.memberSource === 'group_and_individual')
      .map((member) => memberKey(member))
  ), [editor.members])
  const selectedContextGroups = useMemo(
    () => contextGroups.filter((group) => selectedContextGroupIds.has(group.groupId)),
    [contextGroups, selectedContextGroupIds]
  )
  const selectedIndividualMembers = useMemo(
    () => editor.members.filter((member) => member.memberSource === 'individual' || member.memberSource === 'group_and_individual'),
    [editor.members]
  )
  const savedIndividualMemberIds = new Set(loadedDetail?.members.filter((member) => member.isManual).map((member) => member.studentId))
  const savedIndividualsMatch = savedParticipantsMatch && savedIndividualMemberIds.size === selectedIndividualMemberIds.size
    && Array.from(selectedIndividualMemberIds).every((id) => savedIndividualMemberIds.has(id))
  const individuallySelectedMemberCount = savedIndividualsMatch
    ? loadedDetail?.manualMemberCount ?? selectedIndividualMemberIds.size
    : Array.from(selectedIndividualMemberIds).filter((id) => !inactiveSavedStudentIds.has(id)).length
  const selectedGroupsCount = editor.type === 'stream'
    ? (savedParticipantsMatch ? loadedDetail?.childGroupCount : draftComposition?.counts?.childGroupCount) ?? 0
    : editor.type === 'group' ? 1 : selectedContextGroupIds.size
  const participantsSummary = isStreamDraft && !draftComposition
    ? 'Уточняем численность…'
    : isStreamDraft && !draftComposition?.counts
      ? 'Не удалось рассчитать численность'
      : formatAudienceComposition({ groupCount: selectedGroupsCount, individualCount: individuallySelectedMemberCount, plannedCount, actualCount })
  const visibleContextGroups = useMemo(() => {
    const search = groupQuery.trim().toLocaleLowerCase('ru')
    return contextGroups
      .filter((group) => (Number(group.studentCount) || 0) > 0)
      .filter((group) => !search || group.groupName.toLocaleLowerCase('ru').includes(search))
      .sort((left, right) => {
        if (participantsSelectionSort !== 'none') {
          const leftSelected = selectedContextGroupIds.has(left.groupId)
          const rightSelected = selectedContextGroupIds.has(right.groupId)
          if (leftSelected !== rightSelected) {
          const selectedFirst = participantsSelectionSort === 'selected-first'
          return leftSelected === selectedFirst ? -1 : 1
          }
        }
        return left.groupName.localeCompare(right.groupName, 'ru') * (participantsNameSort === 'asc' ? 1 : -1)
      })
  }, [contextGroups, groupQuery, participantsNameSort, participantsSelectionSort, selectedContextGroupIds])
  const visibleContextStudents = useMemo(() => {
    const search = studentQuery.trim().toLocaleLowerCase('ru')
    const students = editor.type === 'virtual' ? studentOptions : contextStudents
    return students
      .filter((student) => !search || `${student.label} ${student.groupName} ${student.studiesNum ?? ''}`.toLocaleLowerCase('ru').includes(search))
      .sort((left, right) => {
        if (participantsSelectionSort !== 'none') {
          const leftSelected = selectedIndividualMemberIds.has(memberKey(left))
          const rightSelected = selectedIndividualMemberIds.has(memberKey(right))
          if (leftSelected !== rightSelected) {
          const selectedFirst = participantsSelectionSort === 'selected-first'
          return leftSelected === selectedFirst ? -1 : 1
          }
        }
        return left.label.localeCompare(right.label, 'ru') * (participantsNameSort === 'asc' ? 1 : -1)
      })
  }, [contextStudents, editor.type, participantsNameSort, participantsSelectionSort, selectedIndividualMemberIds, studentOptions, studentQuery])
  const visibleParticipantIds = participantsTab === 'groups'
    ? visibleContextGroups.map((group) => group.groupId)
    : visibleContextStudents.map((student) => memberKey(student))
  const selectedVisibleParticipantCount = participantsTab === 'groups'
    ? visibleParticipantIds.filter((id) => selectedContextGroupIds.has(id)).length
    : visibleParticipantIds.filter((id) => selectedIndividualMemberIds.has(id)).length
  const allVisibleParticipantsSelected = visibleParticipantIds.length > 0 && selectedVisibleParticipantCount === visibleParticipantIds.length

  useEffect(() => {
    if (!participantsSelectAllRef.current) return
    participantsSelectAllRef.current.indeterminate = selectedVisibleParticipantCount > 0 && !allVisibleParticipantsSelected
  }, [allVisibleParticipantsSelected, selectedVisibleParticipantCount])

  const openAudience = async (id: number) => {
    setSelectedId(id)
    setStructurePreview(null)
    structurePreviewStartedRef.current = false
    setMessage('')
    setError('')
    setDuplicateWarning(null)
    setDetailLoading(true)
    try {
      const detail = await getAudienceDetailAction(id)
      if (!detail) {
        setError('Состав не найден')
        return
      }
      let availableGroups: SourceGroupSummary[] = []
      let selectedGroups = selectedGroupStateFromDetail(detail)
      if (
        selectedGroups.groupIds.size === 0 &&
        detail.members.length > 0 &&
        detail.facultyId &&
        detail.educPlanId &&
        detail.subPlanId &&
        detail.yearEnter &&
        detail.numTerm
      ) {
        try {
          availableGroups = await getAvailableGroupsForAudienceAction({
            facultyId: detail.facultyId,
            planId: detail.educPlanId,
            subPlanId: detail.subPlanId,
            yearEnter: detail.yearEnter
          })
          selectedGroups = selectedGroupStateFromDetail(detail, availableGroups)
        } catch {
          availableGroups = []
        }
      }
      participantsGroupsInitializedForAudienceRef.current = selectedGroups.groupIds.size > 0 ? detail.id : null
      setEditor(mapDetailToEditor(detail))
      if (availableGroups.length > 0) setContextGroups(availableGroups)
      setSelectedContextGroupIds(selectedGroups.groupIds)
      setContextGroupMemberIds(selectedGroups.memberIdsByGroup)
      setLoadedDetail(detail)
      if (isModal && detail.type === 'stream' && detail.facultyId) {
        listAudienceSummariesAction({ facultyId: detail.facultyId, type: 'all', query: null })
          .then(setAllItems)
          .catch(() => setAllItems([]))
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить состав')
    } finally {
      setDetailLoading(false)
    }
  }

  useEffect(() => {
    if (!facultyId || selectedId != null) return
    const requestedId = initialAudienceId ?? Number(new URLSearchParams(window.location.search).get('audienceId'))
    if (Number.isFinite(requestedId) && requestedId > 0) void openAudience(requestedId)
  }, [facultyId, initialAudienceId, selectedId])

  const startNew = () => {
    setSelectedId(null)
    setLoadedDetail(null)
    setEditor({
      ...emptyEditor,
      courseNo: createContext?.courseNo ?? null,
      educPlanId: createContext?.educPlanId ?? null,
      subPlanId: createContext?.subPlanId ?? null,
      subPlanIds: createContext?.subPlanId ? [createContext.subPlanId] : []
    })
    setMessage('')
    setError('')
    setDuplicateWarning(null)
    setStudentQuery('')
    setGroupQuery('')
    setStructurePreview(null)
    structurePreviewStartedRef.current = false
  }

  const selectGroup = (group: SourceGroupSummary) => {
    setEditor((current) => ({
      ...current,
      name: current.name || group.groupName,
      baseGroup: group,
      members: current.type === 'subgroup' ? [] : current.members
    }))
    setGroupQuery(group.groupName)
  }

  const toggleMember = (student: SourceStudentSummary, checked: boolean) => {
    setEditor((current) => {
      const studentId = memberKey(student)
      const existing = current.members.find((member) => memberKey(member) === studentId)
      if (checked) {
        const individual = { ...student, memberSource: 'individual' as const }
        return { ...current, members: uniqueMembers([...current.members, individual]) }
      }
      if (existing?.memberSource === 'group_and_individual') {
        return {
          ...current,
          members: current.members.map((member) => memberKey(member) === studentId ? { ...member, memberSource: 'group' } : member)
        }
      }
      return {
        ...current,
        members: current.members.filter((member) => memberKey(member) !== studentId || member.memberSource === 'group')
      }
    })
  }

  const togglePart = (audienceId: number, checked: boolean) => {
    setEditor((current) => ({
      ...current,
      partIds: checked
        ? Array.from(new Set([...current.partIds, audienceId]))
        : current.partIds.filter((id) => id !== audienceId)
    }))
  }

  const toggleContextGroup = async (group: SourceGroupSummary, checked: boolean) => {
    if (!facultyId) return
    try {
      const allowedFlowMemberIds = flowGroupMemberIds.get(group.groupId) ?? null
      const students = (await getAudienceSourceGroupStudentsAction({ facultyId, groupId: group.groupId }))
        .filter((student) => !allowedFlowMemberIds || allowedFlowMemberIds.has(memberKey(student)))
        .map((student) => ({ ...student, memberSource: 'group' as const }))
      const studentIds = students.map((student) => memberKey(student))
      const assignedStudentIds = checked
        ? studentIds
        : (contextGroupMemberIds[group.groupId] ?? studentIds)
      if (editor.type === 'group' && checked) {
        setContextGroupMemberIds({ [group.groupId]: studentIds })
        setSelectedContextGroupIds(new Set([group.groupId]))
        setEditor((current) => ({
          ...current,
          name: current.name.trim() ? current.name : group.groupName,
          baseGroup: group,
          members: uniqueMembers([
            ...current.members.filter((member) => member.memberSource === 'individual'),
            ...students
          ])
        }))
        return
      }
      setContextGroupMemberIds((current) => {
        const next = { ...current }
        if (checked) next[group.groupId] = studentIds
        else delete next[group.groupId]
        return next
      })
      setSelectedContextGroupIds((current) => {
        const next = new Set(current)
        if (checked) next.add(group.groupId)
        else next.delete(group.groupId)
        return next
      })
      setEditor((current) => {
        if (checked) return {
          ...current,
          name: current.name.trim() ? current.name : group.groupName,
          baseGroup: current.baseGroup ?? group,
          members: uniqueMembers([...current.members, ...students])
        }
        const retainedByOtherGroup = new Set(
          Object.entries(contextGroupMemberIds)
            .filter(([groupId]) => Number(groupId) !== group.groupId && selectedContextGroupIds.has(Number(groupId)))
            .flatMap(([, ids]) => ids)
        )
        const removedIds = new Set(assignedStudentIds.filter((studentId) => !retainedByOtherGroup.has(studentId)))
        return {
          ...current,
          baseGroup: current.baseGroup?.groupId === group.groupId ? null : current.baseGroup,
          members: current.members.flatMap((member) => {
            if (!removedIds.has(memberKey(member))) return [member]
            if (member.memberSource === 'group_and_individual') return [{ ...member, memberSource: 'individual' as const }]
            return member.memberSource === 'individual' ? [member] : []
          })
        }
      })
    } catch {
      setError('Не удалось загрузить студентов выбранной группы')
    }
  }

  const toggleAllVisibleParticipants = async (checked: boolean) => {
    if (participantsTab === 'students') {
      const visibleIds = new Set(visibleContextStudents.map((student) => memberKey(student)))
      setEditor((current) => {
        if (checked) {
          return {
            ...current,
            members: uniqueMembers([
              ...current.members,
              ...visibleContextStudents.map((student) => ({ ...student, memberSource: 'individual' as const }))
            ])
          }
        }
        return {
          ...current,
          members: current.members.flatMap((member) => {
            if (!visibleIds.has(memberKey(member))) return [member]
            if (member.memberSource === 'group_and_individual') return [{ ...member, memberSource: 'group' as const }]
            return member.memberSource === 'group' ? [member] : []
          })
        }
      })
      return
    }

    if (!facultyId || visibleContextGroups.length === 0) return
    const visibleGroupIds = new Set(visibleContextGroups.map((group) => group.groupId))

    if (!checked) {
      const removedMemberIds = new Set(
        Array.from(visibleGroupIds).flatMap((groupId) => contextGroupMemberIds[groupId] ?? [])
      )
      const retainedMemberIds = new Set(
        Array.from(selectedContextGroupIds)
          .filter((groupId) => !visibleGroupIds.has(groupId))
          .flatMap((groupId) => contextGroupMemberIds[groupId] ?? [])
      )
      setSelectedContextGroupIds((current) => new Set(Array.from(current).filter((groupId) => !visibleGroupIds.has(groupId))))
      setContextGroupMemberIds((current) => {
        const next = { ...current }
        for (const groupId of visibleGroupIds) delete next[groupId]
        return next
      })
      setEditor((current) => ({
        ...current,
        members: current.members.flatMap((member) => {
          if (!removedMemberIds.has(memberKey(member)) || retainedMemberIds.has(memberKey(member))) return [member]
          if (member.memberSource === 'group_and_individual') return [{ ...member, memberSource: 'individual' as const }]
          return member.memberSource === 'individual' ? [member] : []
        })
      }))
      return
    }

    const context = {
      facultyId,
      planId: editor.educPlanId,
      subPlanId: editor.subPlanId,
      yearEnter: contextYearEnter,
      numTerm: contextNumTerm
    }
    if (!context.planId || (!context.subPlanId && !hasPlanFlowContext) || !context.yearEnter || !context.numTerm) return

    setParticipantsLoading(true)
    try {
      const groupStudents = await Promise.all(
        visibleContextGroups.map(async (group) => ({
          groupId: group.groupId,
          students: (await getAudienceSourceGroupStudentsAction({ facultyId, groupId: group.groupId }))
            .filter((student) => {
              const allowedFlowMemberIds = flowGroupMemberIds.get(group.groupId)
              return !allowedFlowMemberIds || allowedFlowMemberIds.has(memberKey(student))
            })
            .map((student) => ({ ...student, memberSource: 'group' as const }))
        }))
      )
      const selectedStudents = groupStudents.flatMap((group) => group.students)
      const memberIdsByGroup: Record<number, number[]> = {}
      for (const group of groupStudents) {
        memberIdsByGroup[group.groupId] = group.students.map((student) => memberKey(student))
      }
      setSelectedContextGroupIds((current) => new Set([...current, ...visibleGroupIds]))
      setContextGroupMemberIds((current) => ({ ...current, ...memberIdsByGroup }))
      setEditor((current) => ({ ...current, members: uniqueMembers([...current.members, ...selectedStudents]) }))
    } catch {
      setError('Не удалось загрузить студентов выбранных групп')
    } finally {
      setParticipantsLoading(false)
    }
  }

  const refreshFromStudentSystem = async () => {
    if (!facultyId || !editor.baseGroup?.groupId) return
    setError('')
    const students = await getAudienceSourceGroupStudentsAction({ facultyId, groupId: editor.baseGroup.groupId })
    setEditor((current) => ({
      ...current,
      baseGroup: current.baseGroup ? { ...current.baseGroup, studentCount: students.length } : current.baseGroup
    }))
    setMessage('Данные из АИС Студент обновлены')
  }

  const save = async () => {
    if (!facultyId) {
      setError('Сначала выберите факультет')
      return
    }
    if (editor.type === 'group' && !editor.baseGroup && !editor.educPlanId) {
      setError('Для группы без состава выберите учебный план')
      return
    }
    if (editor.type === 'subgroup' && !editor.parentAudienceId) {
      setError('Выберите родительскую группу. Для студентов из разных групп воспользуйтесь индивидуальным составом.')
      return
    }
    if (editor.type === 'subgroup' && subgroupParent?.id !== editor.parentAudienceId) {
      setError(subgroupParentError || 'Дождитесь загрузки родительской группы')
      return
    }
    if (editor.type !== 'stream' && structurePreview && !structurePreview.isCompatible) {
      setError(structurePreview.incompatibilityReason ?? 'Планы участников несовместимы с текущим учебным планом занятия')
      return
    }

    setSaving(true)
    setError('')
    setMessage('')
    setDuplicateWarning(null)
    try {
      if (editor.expectedCount.trim()) {
        const parsedExpectedCount = Number(editor.expectedCount)
        if (!Number.isInteger(parsedExpectedCount) || parsedExpectedCount < 0) {
          setError('Количество студентов должно быть целым неотрицательным числом')
          return
        }
      }
      const expectedCount = editor.expectedCount.trim() ? Number(editor.expectedCount) : null
      const isSubgroup = editor.type === 'subgroup'
      const timetableId = editorTimetableId ?? (isSubgroup ? subgroupParent?.timetableId ?? null : null)
      const sourceGroupMemberIds = Array.from(new Set(
        Array.from(selectedContextGroupIds).flatMap((groupId) => contextGroupMemberIds[groupId] ?? [])
      ))
      const individualMemberIds = editor.members
        .filter((member) => member.memberSource === 'individual' || member.memberSource === 'group_and_individual')
        .map((member) => member.studentId)
      const result = await saveAudienceAction({
        id: editor.id,
        name: editor.name,
        shortName: editor.name,
        type: editor.type,
        facultyId,
        courseNo: contextCourseNo ?? (isSubgroup ? subgroupParent?.courseNo ?? null : null),
        timetableId,
        scopeType: loadedDetail?.scopeType ?? createContext?.scopeType ?? (timetableId ? 'timetable' : null),
        parentAudienceId: isSubgroup || (editor.type === 'virtual' && loadedDetail?.type === 'virtual')
          ? editor.parentAudienceId
          : null,
        educPlanId: editor.educPlanId,
        subPlanId: editor.subPlanId,
        subPlanIds: editor.subPlanIds,
        educationLevelId: selectedEditorPlan?.educLevelId ?? createContext?.educationLevelId ?? loadedDetail?.educationLevelId ?? null,
        educationLevelName: selectedEditorPlan?.educLevelName ?? createContext?.educationLevelName ?? loadedDetail?.educationLevelName ?? null,
        educationFormId: selectedEditorPlan?.formId ?? createContext?.educationFormId ?? loadedDetail?.educationFormId ?? null,
        educationFormName: selectedEditorPlan?.formName ?? createContext?.educationFormName ?? loadedDetail?.educationFormName ?? null,
        lockEducationToPlan: editor.type !== 'stream' && Boolean(
          editor.educPlanId
          && (selectedEditorPlan?.educLevelId ?? createContext?.educationLevelId ?? loadedDetail?.educationLevelId)
          && (selectedEditorPlan?.formId ?? createContext?.educationFormId ?? loadedDetail?.educationFormId)
          && (loadedDetail?.timetableId ?? createContext?.timetableId)
        ),
        subjectId: loadedDetail?.subjectId ?? createContext?.subjectId ?? null,
        numTerm: contextNumTerm,
        yearEnter: contextYearEnter,
        allowEmpty: editor.id == null,
        comment: editor.comment,
        expectedCount,
        isActive: editor.isActive,
        baseGroupId: editor.type === 'stream' || isSubgroup ? null : editor.baseGroup?.groupId ?? null,
        sourceGroupId: editor.type === 'stream' || isSubgroup ? null : editor.baseGroup?.groupId ?? null,
        sourceGroupIds: editor.type === 'stream' || isSubgroup ? [] : Array.from(selectedContextGroupIds),
        sourceGroupMemberIds: editor.type === 'stream' || isSubgroup ? [] : sourceGroupMemberIds,
        individualMemberIds: isSubgroup ? editor.members.map((member) => member.studentId) : individualMemberIds,
        sourceGroupName: editor.baseGroup?.groupName ?? null,
        memberIds: editor.type === 'stream' ? individualMemberIds : editor.members.map((member) => member.studentId),
        partAudienceIds: editor.type === 'stream' ? editor.partIds : []
      })
      if (!result.ok) {
        if (result.code === 'AUDIENCE_DUPLICATE') {
          setDuplicateWarning(result)
        } else {
          setError(result.message)
        }
        return
      }
      const saved = result.audience
      setSelectedId(saved.id)
      const selectedGroups = selectedGroupStateFromDetail(saved, contextGroups)
      participantsGroupsInitializedForAudienceRef.current = saved.id
      setEditor(mapDetailToEditor(saved))
      setSelectedContextGroupIds(selectedGroups.groupIds)
      setContextGroupMemberIds(selectedGroups.memberIdsByGroup)
      setLoadedDetail(saved)
      setMessage('Состав сохранен')
      if (!isModal) await loadItems()
      onSaved?.()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Не удалось сохранить состав')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!editor.id) return
    setDeleteConfirmOpen(true)
  }

  const confirmRemove = async () => {
    if (!editor.id) {
      setDeleteConfirmOpen(false)
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      await deleteAudienceAction(editor.id)
      startNew()
      setMessage('Состав удален')
      if (!isModal) await loadItems()
      setDeleteConfirmOpen(false)
      onDeleted?.()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Не удалось удалить состав')
      setDeleteConfirmOpen(false)
    } finally {
      setSaving(false)
    }
  }

  const resolvedSubgroupParent = subgroupParent?.id === editor.parentAudienceId ? subgroupParent : null
  const subgroupStudents = resolvedSubgroupParent
    ? mapDetailToEditor({ ...resolvedSubgroupParent, members: resolvedSubgroupParent.members.filter((member) => member.isCurrent) }).members
    : []
  const subgroupStudentIds = new Set(subgroupStudents.map(memberKey))
  const unavailableSubgroupStudents = resolvedSubgroupParent
    ? editor.members.filter((student) => !subgroupStudentIds.has(memberKey(student)))
    : []
  const subgroupStudentsPanel = (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-md border border-[#dbe4ee]">
      {subgroupStudents.map((student) => (
        <label key={student.studentId} className="flex items-center gap-3 border-b border-[#e2e8f0] px-4 py-2 text-sm last:border-b-0">
          <input
            type="checkbox"
            checked={editor.members.some((member) => memberKey(member) === memberKey(student))}
            onChange={(event) => {
              const checked = event.target.checked
              setEditor((current) => ({
                ...current,
                members: checked ? uniqueMembers([...current.members, { ...student, memberSource: 'individual' }])
                  : current.members.filter((member) => memberKey(member) !== memberKey(student))
              }))
            }}
          />
          {student.label}
        </label>
      ))}
      {!subgroupStudents.length && (
        <p className="p-4 text-sm text-[#64748b]" role="status">
          {subgroupParentError || (!editor.parentAudienceId
            ? 'Сначала выберите родительскую группу'
            : subgroupParent ? 'В родительской группе пока нет студентов' : 'Загрузка студентов родительской группы…')}
        </p>
      )}
      {unavailableSubgroupStudents.map((student) => (
        <label key={student.studentId} className="flex items-center gap-3 border-b border-[#e2e8f0] px-4 py-2 text-sm text-[#9a6700] last:border-b-0">
          <input type="checkbox" checked onChange={() => setEditor((current) => ({
            ...current,
            members: current.members.filter((member) => memberKey(member) !== memberKey(student))
          }))} />
          {student.label} · больше не входит в родительскую группу
        </label>
      ))}
    </div>
  )

  const content = (
    <>
        <AudienceRegistryHeader onCreate={startNew} />

        <ErrorCloud
          isVisible={Boolean(error)}
          message={error}
          onClose={() => setError('')}
        />
        {message ? <div className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</div> : null}
        {isModal && detailLoading ? <div className="rounded-lg border border-[#dbe4ee] bg-white py-16 text-center text-sm text-[#64748b]">Загрузка состава...</div> : null}

        <div className={`${isModal && detailLoading ? 'hidden' : 'grid'} gap-5 ${isModal ? 'h-full min-h-0 grid-cols-1' : 'lg:grid-cols-[360px_minmax(0,1fr)]'}`}>
          {!isModal ? (
            <AudienceListPanel
              items={items}
              loading={loading}
              query={query}
              filterType={filterType}
              selectedId={selectedId}
              onQueryChange={setQuery}
              onFilterTypeChange={setFilterType}
              onOpen={(id) => void openAudience(id)}
            />
          ) : null}

          <section className={`rounded-lg border border-[#dbe4ee] bg-white shadow-sm ${isModal ? 'flex h-full min-h-0 flex-col p-4' : 'p-5'}`}>
            {!isModal ? <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">{editor.id ? 'Редактирование состава' : 'Новый состав'}</h2>
                <p className="mt-1 text-sm text-[#64748b]">Итоговая численность: <strong className="text-[#020817]">{totalCount}</strong></p>
              </div>
              <div className="flex shrink-0 gap-2 self-end">
                {editor.id ? (
                  <button
                    type="button"
                    onClick={remove}
                    disabled={saving}
                    className="cursor-pointer rounded-md border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Удалить
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="cursor-pointer rounded-md bg-[#3b7fb3] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2f6f9f] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            </div> : null}

            <div className={isModal ? 'flex min-h-0 flex-1 flex-col gap-4' : 'grid gap-4 md:grid-cols-2'}>
              <div className="grid items-end gap-3 md:col-span-2 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_4.5rem_auto]">
                <label className="block min-w-0 text-sm font-medium text-[#334155]">
                  <span className="flex items-center gap-1">
                    Название
                    {editor.id ? <span className="font-normal text-[#64748b]">(ID {editor.id})</span> : null}
                  </span>
                  <input
                    value={editor.name}
                    onChange={(event) => {
                      setDuplicateWarning(null)
                      setEditor((current) => ({ ...current, name: event.target.value }))
                    }}
                    className="mt-1 h-11 w-full rounded-md border border-[#cbd5e1] px-3 py-2 text-sm font-normal outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                  />
                </label>
                <label className="block min-w-0 text-sm font-medium text-[#334155]">
                  Тип состава
                  <select
                    value={editor.type}
                    onChange={(event) => setEditor((current) => ({ ...current, type: event.target.value as AudienceType }))}
                    className="mt-1 h-11 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm font-normal"
                  >
                    {editableTypeOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <label className="block min-w-0 text-sm font-medium text-[#334155]">
                  Курс
                  <select
                    value={editor.courseNo ?? ''}
                    disabled={saving}
                    onChange={(event) => {
                      const courseNo = Number(event.target.value) || null
                      const parentCourseNo = subgroupParentOptions.find((group) => group.id === editor.parentAudienceId)?.courseNo
                        ?? subgroupParent?.courseNo
                      setEditor((current) => ({
                        ...current,
                        courseNo,
                        parentAudienceId: current.type === 'subgroup' && courseNo != null && parentCourseNo != null && parentCourseNo !== courseNo
                          ? null
                          : current.parentAudienceId,
                      }))
                    }}
                    className="mt-1 h-11 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-2 text-sm font-normal"
                  >
                    <option value="">—</option>
                    {[1, 2, 3, 4, 5, 6].map((course) => <option key={course} value={course}>{course}</option>)}
                    {editor.courseNo != null && editor.courseNo > 6 ? <option value={editor.courseNo}>{editor.courseNo}</option> : null}
                  </select>
                </label>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  disabled={saving}
                  onClick={() => setDescriptionOpen(true)}
                  className="h-11 whitespace-nowrap rounded-md border border-[#cbd5e1] bg-white px-3 text-sm font-semibold text-[#2f6f9f] hover:bg-[#f8fbff] disabled:opacity-50"
                >
                  Описание
                </button>
              </div>
              {editor.type === 'subgroup' ? (
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 md:col-span-2">
                  <label className="block min-w-0 text-sm font-medium text-[#334155]">
                    Родительская учебная группа
                    <select
                      value={editor.parentAudienceId ?? ''}
                      onChange={(event) => {
                        const parentAudienceId = Number(event.target.value) || null
                        const parentCourseNo = subgroupParentOptions.find((group) => group.id === parentAudienceId)?.courseNo
                        setEditor((current) => ({
                          ...current,
                          parentAudienceId,
                          courseNo: current.courseNo ?? parentCourseNo ?? null,
                          members: current.parentAudienceId && current.parentAudienceId !== parentAudienceId ? [] : current.members,
                        }))
                      }}
                      className="mt-1 h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 text-sm font-normal"
                    >
                      <option value="">Выберите группу</option>
                      {editor.parentAudienceId && !subgroupParentOptions.some((group) => group.id === editor.parentAudienceId) ? (
                        <option value={editor.parentAudienceId}>{subgroupParent?.name ?? `Группа #${editor.parentAudienceId}`}</option>
                      ) : null}
                      {subgroupParentOptions.map((group) => (
                        <option key={group.id} value={group.id}>{group.name}{group.courseNo ? ` · ${group.courseNo} курс` : ''} · №{group.id}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    aria-label="Выбрать студентов из разных групп"
                    className="h-10 whitespace-nowrap rounded-md border border-[#cbd5e1] bg-white px-3 text-center text-xs font-semibold leading-tight text-[#2f6f9f] hover:bg-[#f8fbff]"
                    onClick={() => {
                      setEditor((current) => ({ ...current, type: 'virtual', parentAudienceId: null, baseGroup: null }))
                      setSelectedContextGroupIds(new Set())
                      setParticipantsTab('students')
                    }}
                  >
                    <span className="block">Выбрать студентов</span>
                    <span className="block">из разных групп</span>
                  </button>
                </div>
              ) : null}
              {editor.type === 'group' ? (
                <div className="grid gap-3 md:col-span-2 md:grid-cols-2" data-audience-plan-fields>
                  <label className="block text-sm font-medium text-[#334155]">
                    Учебный план {!editor.baseGroup ? <span className="text-red-600">*</span> : null}
                    <select
                      value={editor.educPlanId ?? ''}
                      onChange={(event) => {
                        const educPlanId = Number(event.target.value)
                        setStructurePreview(null)
                        setSubPlansDialogOpen(false)
                        setEditor((current) => ({
                          ...current,
                          educPlanId: Number.isFinite(educPlanId) && educPlanId > 0 ? educPlanId : null,
                          subPlanId: null,
                          subPlanIds: []
                        }))
                      }}
                      disabled={plansLoading}
                      className="mt-1 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm font-normal disabled:cursor-wait disabled:bg-[#f1f5f9]"
                    >
                      <option value="">{plansLoading ? 'Загрузка планов...' : 'Выберите учебный план'}</option>
                      {editor.educPlanId && !planOptions.some((plan) => plan.planId === editor.educPlanId) ? (
                        <option value={editor.educPlanId}>Учебный план ID {editor.educPlanId}</option>
                      ) : null}
                      {planOptions.map((plan) => (
                        <option key={plan.planId} value={plan.planId}>{plan.planName}</option>
                      ))}
                    </select>
                  </label>
                  <div className="block text-sm font-medium text-[#334155]">
                    <div>Подпланы</div>
                    <button
                      type="button"
                      onClick={openSubPlansDialog}
                      disabled={!editor.educPlanId || subPlansLoading || subPlanOptions.length === 0}
                      className="mt-1 flex h-10 w-full cursor-pointer items-center justify-between rounded-md border border-[#cbd5e1] bg-white px-3 text-left font-normal text-[#334155] hover:border-[#3b82b6] hover:bg-[#f8fbff] disabled:cursor-not-allowed disabled:bg-[#f1f5f9] disabled:text-[#94a3b8]"
                    >
                      <span>{subPlansLoading ? 'Загрузка...' : editor.subPlanIds.length > 0 ? `Выбрано: ${editor.subPlanIds.length}` : 'Выбрать подпланы'}</span>
                      <span className="text-[#2f6f9f]">Изменить</span>
                    </button>
                  </div>
                </div>
              ) : null}
              <EducationContextCard
                audienceId={loadedDetail?.id}
                timetableId={loadedDetail?.timetableId ?? createContext?.timetableId}
                context={canonicalEducationContext}
                preview={structurePreview}
                previewLoading={structurePreviewLoading}
              />
              {(editor.type === 'stream' || editor.type === 'virtual' || editor.type === 'subgroup') ? (
                <label data-audience-expected-field className="block text-sm font-medium text-[#334155]">
                  Ожидаемая численность
                  <input
                    type="number"
                    min="0"
                    value={editor.expectedCount}
                    onChange={(event) => setEditor((current) => ({ ...current, expectedCount: event.target.value }))}
                    className="mt-1 w-full rounded-md border border-[#cbd5e1] px-3 py-2 text-sm font-normal outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                  />
                </label>
              ) : null}
              {editor.type === 'virtual' ? (
                <p className="text-sm text-[#64748b] md:col-span-2">Индивидуальный состав подходит для совместного занятия студентов из разных групп. Его можно поставить в расписание.</p>
              ) : null}
            </div>

            {isModal ? (
              <>
                <div className="mt-4 flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-[#dbe4ee] bg-[#f8fafc] px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#0b2b50]">Участники</div>
                    {(editor.type === 'group' || editor.type === 'subgroup') && actualCount === 0 ? (
                      <div className="mt-1.5 flex items-center gap-2 text-sm text-[#64748b]">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={editor.expectedCount}
                          onChange={(event) => setEditor((current) => ({ ...current, expectedCount: event.target.value }))}
                          aria-label="Плановая численность"
                          className="h-8 w-16 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#334155] outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                        />
                        <span>плановая численность</span>
                      </div>
                    ) : <div className="mt-0.5 text-sm text-[#64748b]">{participantsSummary}</div>}
                  </div>
                  <button type="button" onClick={openParticipants} className="h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#2f6f9f] hover:bg-[#f8fbff]">
                    Участники
                  </button>
                </div>
                <div className="mt-4 shrink-0">
                  {duplicateWarning ? (
                    <div className="mb-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
                      <div>
                        Состав с таким названием уже существует: {duplicateWarning.existingMemberCount}{' '}
                        {pluralCount(duplicateWarning.existingMemberCount, 'студент', 'студента', 'студентов')}.
                      </div>
                      <button
                        type="button"
                        onClick={() => void openAudience(duplicateWarning.existingAudienceId)}
                        className="mt-1 cursor-pointer font-semibold text-[#2f6f9f] underline underline-offset-2 hover:text-[#245b84]"
                      >
                        Открыть существующий состав
                      </button>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      {editor.id ? <button type="button" onClick={remove} disabled={saving} className="h-11 cursor-pointer whitespace-nowrap rounded-md border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Удалить</button> : null}
                    </div>
                    <div className="flex shrink-0 flex-nowrap gap-2">
                      <button type="button" onClick={onCancel} disabled={saving} className="h-11 cursor-pointer whitespace-nowrap rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#334155] hover:bg-[#f8fafc] disabled:opacity-50">Отмена</button>
                      <button type="button" onClick={save} disabled={saving} className="h-11 cursor-pointer whitespace-nowrap rounded-md bg-[#3b7fb3] px-5 text-sm font-semibold text-white hover:bg-[#2f6f9f] disabled:opacity-50">
                        {saving ? 'Сохранение...' : 'Сохранить'}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : null}

            {subPlansDialogOpen ? (
              <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/35 p-4" onMouseDown={(event) => {
                if (event.target === event.currentTarget) cancelSubPlansDialog()
              }}>
                <div role="dialog" aria-modal="true" aria-labelledby="subplans-dialog-title" className="flex max-h-[78vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#cbd5e1] bg-white shadow-2xl">
                  <div className="flex shrink-0 items-center justify-between border-b border-[#e2e8f0] bg-[#fffdf2] px-5 py-4">
                    <div>
                      <h3 id="subplans-dialog-title" className="text-lg font-bold text-[#0b2b50]">Выбор подпланов</h3>
                      <p className="text-sm text-[#64748b]">Выбрано: {subPlansDialogIds.length}</p>
                    </div>
                    <button type="button" onClick={cancelSubPlansDialog} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-xl text-[#64748b] hover:bg-[#f1f5f9]" aria-label="Закрыть выбор подпланов">×</button>
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col p-5">
                    <input
                      value={subPlansQuery}
                      onChange={(event) => setSubPlansQuery(event.target.value)}
                      placeholder="Поиск подплана"
                      autoFocus
                      className="h-10 shrink-0 rounded-md border border-[#cbd5e1] px-3 text-sm outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                    />
                    <div className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-lg border border-[#e2e8f0]">
                      {mainSubPlanOption ? (
                        <div className="flex items-start gap-3 border-b border-[#e2e8f0] bg-[#f1f7fc] px-4 py-3 text-sm">
                          <input type="checkbox" checked readOnly disabled className="mt-0.5" />
                          <span>
                            <span className="block font-semibold text-[#0b2b50]">{mainSubPlanOption.subPlanName}</span>
                            <span className="block text-xs text-[#2f6f9f]">Основной подплан · включён всегда</span>
                          </span>
                        </div>
                      ) : null}
                      {visibleAdditionalSubPlans.map((subPlan) => {
                        const checked = subPlansDialogIds.includes(subPlan.subPlanId)
                        const disabled = subPlan.canSchedule === false
                        return (
                          <label key={subPlan.subPlanId} className={`flex items-start gap-3 border-b border-[#e2e8f0] px-4 py-3 text-sm last:border-b-0 ${disabled ? 'cursor-not-allowed bg-[#f8fafc] text-[#94a3b8]' : checked ? 'cursor-pointer bg-[#eaf3fb]' : 'cursor-pointer bg-white hover:bg-[#f8fbff]'}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={(event) => setSubPlansDialogIds((current) => event.target.checked
                                ? Array.from(new Set([...current, subPlan.subPlanId]))
                                : current.filter((subPlanId) => subPlanId !== subPlan.subPlanId))}
                              className="mt-0.5"
                            />
                            <span>
                              <span className="block font-semibold">{subPlan.subPlanName}</span>
                              <span className="block text-xs text-[#64748b]">Подплан {subPlan.subPlanNumber ?? '—'}</span>
                            </span>
                          </label>
                        )
                      })}
                      {visibleAdditionalSubPlans.length === 0 ? (
                        <div className="px-4 py-8 text-center text-sm text-[#64748b]">Дополнительные подпланы не найдены</div>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 justify-end gap-2 border-t border-[#e2e8f0] px-5 py-4">
                    <button type="button" onClick={cancelSubPlansDialog} className="h-10 cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#334155] hover:bg-[#f8fafc]">Отмена</button>
                    <button type="button" onClick={confirmSubPlansDialog} className="h-10 cursor-pointer rounded-md bg-[#3b7fb3] px-5 text-sm font-semibold text-white hover:bg-[#2f6f9f]">Выбрать</button>
                  </div>
                </div>
              </div>
            ) : null}

            <div className={isModal ? (participantsOpen ? 'fixed inset-0 z-[70] bg-black/25' : 'hidden') : ''}>
            <div
              className={isModal ? 'absolute flex flex-col overflow-hidden rounded-lg border border-[#cbd5e1] bg-white shadow-2xl' : ''}
              style={isModal ? participantsWindowStyle : undefined}
            >
            {isModal ? (
              <div className="flex shrink-0 select-none items-center justify-between border-b border-[#e2e8f0] bg-[#fffdf2] px-5 py-3" onMouseDown={handleParticipantsHeaderMouseDown}>
                <div>
                  <h3 className="text-lg font-bold text-[#0b2b50]">Участники состава</h3>
                  <p className="text-sm text-[#64748b]">Выбрано: {participantsSummary}</p>
                </div>
                <button type="button" onClick={cancelParticipants} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-xl text-[#64748b] hover:bg-[#f1f5f9]" aria-label="Закрыть участников">×</button>
              </div>
            ) : null}
            <div className={isModal ? 'flex min-h-0 flex-1 flex-col overflow-hidden px-5' : ''}>
            {isModal ? (
              <div className="flex min-h-0 flex-1 flex-col pt-4">
                {editor.type === 'stream' ? (
                  <>
                    <div className="flex shrink-0 items-center gap-3 rounded-md border border-[#dbe4ee] bg-[#f8fafc] p-1 text-sm font-semibold">
                      <span className="h-9 shrink-0 rounded bg-white px-5 py-2 text-[#2f6f9f] shadow-sm">Учебные группы</span>
                      <input
                        value={groupQuery}
                        onChange={(event) => setGroupQuery(event.target.value)}
                        placeholder="Поиск локальной учебной группы"
                        className="h-9 min-w-0 flex-1 rounded-md border border-[#cbd5e1] bg-white px-3 text-sm font-normal outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                      />
                    </div>
                    <div className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-md border border-[#e2e8f0]">
                      {partOptions
                        .filter((audience) => !groupQuery.trim() || audience.name.toLocaleLowerCase('ru').includes(groupQuery.trim().toLocaleLowerCase('ru')))
                        .map((audience) => {
                          const checked = editor.partIds.includes(audience.id)
                          return (
                            <label key={audience.id} className={`flex cursor-pointer items-start gap-3 border-b border-[#e2e8f0] px-4 py-3 text-sm last:border-b-0 ${checked ? 'bg-[#eaf3fb]' : 'bg-white hover:bg-[#f8fbff]'}`}>
                              <input type="checkbox" checked={checked} onChange={(event) => togglePart(audience.id, event.target.checked)} />
                              <span className="min-w-0">
                                <span className="block truncate font-semibold text-[#0b2b50]">{audience.name} <span className="font-normal text-[#64748b]">(ID {audience.id})</span></span>
                                <span className="block truncate text-xs text-[#64748b]">
                                  {countLabel(audience)} · {audience.groups.length > 0
                                    ? `NewStud: ${audience.groups.map((group) => `${group.groupName} (#${group.groupId})`).join(', ')}`
                                    : 'без исходной группы NewStud'}
                                </span>
                              </span>
                            </label>
                          )
                        })}
                      {partOptions.length === 0 ? <div className="py-10 text-center text-sm text-[#64748b]">Сначала создайте локальные учебные группы</div> : null}
                    </div>
                  </>
                ) : editor.type === 'subgroup' ? subgroupStudentsPanel : (
                  <>
                <div className="flex shrink-0 items-center gap-3 rounded-md border border-[#dbe4ee] bg-[#f8fafc] p-1 text-sm font-semibold">
                  <button type="button" onClick={() => setParticipantsTab('groups')} className={`h-9 shrink-0 cursor-pointer rounded px-5 ${participantsTab === 'groups' ? 'bg-white text-[#2f6f9f] shadow-sm' : 'text-[#64748b]'}`}>Группы</button>
                  <button type="button" onClick={() => setParticipantsTab('students')} className={`h-9 shrink-0 cursor-pointer rounded px-5 ${participantsTab === 'students' ? 'bg-white text-[#2f6f9f] shadow-sm' : 'text-[#64748b]'}`}>Студенты</button>
                  <input
                    value={participantsTab === 'groups' ? groupQuery : studentQuery}
                    onChange={(event) => participantsTab === 'groups' ? setGroupQuery(event.target.value) : setStudentQuery(event.target.value)}
                    placeholder={participantsTab === 'groups' ? 'Поиск группы' : 'Поиск студента'}
                    className="h-9 min-w-0 flex-1 rounded-md border border-[#cbd5e1] bg-white px-3 text-sm font-normal outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                  />
                </div>
                <div className="mt-3 flex min-h-0 flex-1 flex-col rounded-lg border border-[#dbe4ee] bg-white p-3">
                  <div className="min-h-0 flex-1 overflow-y-auto rounded-md border border-[#e2e8f0]">
                    {participantsLoading ? <div className="py-10 text-center text-sm text-[#64748b]">Загрузка...</div> : null}
                    {!participantsLoading && ((participantsTab === 'groups' && visibleContextGroups.length > 0) || (participantsTab === 'students' && visibleContextStudents.length > 0)) ? (
                      <table className="w-full table-fixed border-collapse text-sm">
                        <thead className="sticky top-0 z-10 bg-[#fffdf2] text-left text-xs uppercase tracking-wide text-[#64748b] shadow-[0_1px_0_#dbe4ee]">
                          <tr>
                            <th className="w-20 px-3 py-2">
                              <div className="flex items-center justify-center gap-2">
                                <input
                                  ref={participantsSelectAllRef}
                                  type="checkbox"
                                  checked={allVisibleParticipantsSelected}
                                  disabled={visibleParticipantIds.length === 0 || participantsLoading}
                                  onChange={(event) => void toggleAllVisibleParticipants(event.target.checked)}
                                  title="Выбрать все строки"
                                  aria-label="Выбрать все строки"
                                  className="cursor-pointer disabled:cursor-not-allowed"
                                />
                                <button
                                  type="button"
                                  onClick={() => setParticipantsSelectionSort((current) => current === 'selected-first' ? 'unselected-first' : 'selected-first')}
                                  title="Сортировать по выбору"
                                  aria-label="Сортировать по выбору"
                                  className="cursor-pointer text-sm font-semibold text-[#64748b] hover:text-[#2f6f9f]"
                                >
                                  {participantsSelectionSort === 'none' ? 'в†•' : participantsSelectionSort === 'selected-first' ? 'в†“' : 'в†‘'}
                                </button>
                              </div>
                            </th>
                            <th className="px-3 py-2">
                              <button type="button" onClick={() => {
                                setParticipantsSelectionSort('none')
                                setParticipantsNameSort((current) => current === 'asc' ? 'desc' : 'asc')
                              }} className="cursor-pointer font-semibold uppercase hover:text-[#2f6f9f]">
                                {participantsTab === 'groups' ? 'Название группы' : 'Имя студента'} {participantsNameSort === 'asc' ? '↑' : '↓'}
                              </button>
                            </th>
                            {participantsTab === 'groups' ? (
                              <th className="w-48 px-3 py-2">
                                Используется
                              </th>
                            ) : null}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0]">
                          {participantsTab === 'groups' ? visibleContextGroups.map((group) => {
                            const checked = selectedContextGroupIds.has(group.groupId)
                            const usedInAudiences = groupUsageById[group.groupId] ?? []
                            return (
                              <tr
                                key={group.groupId}
                                tabIndex={0}
                                aria-selected={checked}
                                onClick={(event) => {
                                  if ((event.target as HTMLElement).closest('button, input, a, [role="button"]')) return
                                  void toggleContextGroup(group, !checked)
                                }}
                                onKeyDown={(event) => {
                                  if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
                                  event.preventDefault()
                                  void toggleContextGroup(group, !checked)
                                }}
                                className={`cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b82b6] ${checked ? 'bg-[#eaf3fb]' : 'bg-white hover:bg-[#f8fbff]'}`}
                              >
                                <td className="px-3 py-2 text-center"><input type="checkbox" checked={checked} onChange={(event) => void toggleContextGroup(group, event.target.checked)} /></td>
                                <td className="px-3 py-2">
                                  <label className="block cursor-pointer">
                                    <span className="block truncate font-semibold text-[#0b2b50]">{group.groupName}</span>
                                    <span className="block truncate text-xs text-[#64748b]">{group.studentCount ?? 0} студентов{group.specializationName ? ` · ${group.specializationName}` : ''}</span>
                                  </label>
                                </td>
                                <td className="px-3 py-2">
                                  <AudienceUsagePopover
                                      groupName={group.groupName}
                                      items={usedInAudiences}
                                    />
                                </td>
                              </tr>
                            )
                          }) : visibleContextStudents.map((student) => {
                            const checked = selectedIndividualMemberIds.has(memberKey(student))
                            const includedThroughGroup = editor.members.some((member) =>
                              memberKey(member) === memberKey(student) &&
                              (member.memberSource === 'group' || member.memberSource === 'group_and_individual')
                            )
                            return (
                              <tr
                                key={student.studentId}
                                tabIndex={0}
                                aria-selected={checked}
                                onClick={(event) => {
                                  if ((event.target as HTMLElement).closest('button, input, a, [role="button"]')) return
                                  toggleMember(student, !checked)
                                }}
                                onKeyDown={(event) => {
                                  if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
                                  event.preventDefault()
                                  toggleMember(student, !checked)
                                }}
                                className={`cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b82b6] ${checked ? 'bg-[#eaf3fb]' : 'bg-white hover:bg-[#f8fbff]'}`}
                              >
                                <td className="px-3 py-2 text-center"><input type="checkbox" checked={checked} onChange={(event) => toggleMember(student, event.target.checked)} /></td>
                                <td className="px-3 py-2">
                                  <span className="block truncate font-semibold text-[#0b2b50]">{student.label}</span>
                                  <span className="block truncate text-xs text-[#64748b]">
                                    {student.groupName || 'Без текущей группы'}
                                  </span>
                                  <span className="block truncate text-xs text-[#64748b]">
                                    Персональный подплан: {student.personalSubPlanName ?? `ID ${student.personalSubPlanId ?? '—'}`}
                                  </span>
                                  {includedThroughGroup ? (
                                    <span className="block truncate text-xs font-medium text-[#2f6f9f]">Также включён через выбранную группу</span>
                                  ) : null}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    ) : null}
                    {!participantsLoading && participantsTab === 'groups' && visibleContextGroups.length === 0 ? <div className="py-10 text-center text-sm text-[#64748b]">Группы выбранного контекста не найдены</div> : null}
                    {!participantsLoading && participantsTab === 'students' && visibleContextStudents.length === 0 ? <div className="py-10 text-center text-sm text-[#64748b]">Студенты выбранного контекста не найдены</div> : null}
                  </div>
                </div>
                  </>
                )}
              </div>
            ) : null}
            {isModal ? (
              <div className="flex shrink-0 justify-end gap-2 py-4">
                <button type="button" onClick={cancelParticipants} className="h-10 cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#334155] hover:bg-[#f8fafc]">Отмена</button>
                <button type="button" onClick={confirmParticipants} className="h-10 cursor-pointer rounded-md bg-[#3b7fb3] px-5 text-sm font-semibold text-white hover:bg-[#2f6f9f]">Выбрать</button>
              </div>
            ) : null}
            <div className={isModal ? 'hidden' : ''}>
            {editor.type === 'group' ? (
              <div className="mt-6 rounded-lg border border-[#e2e8f0] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm font-semibold">Исходная группа</div>
                  <button
                    type="button"
                    onClick={() => void refreshFromStudentSystem()}
                    disabled={!editor.baseGroup}
                    className="cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Обновить из АИС Студент
                  </button>
                </div>
                <input
                  value={groupQuery}
                  onChange={(event) => setGroupQuery(event.target.value)}
                  placeholder="Поиск группы"
                  className="mt-3 w-full rounded-md border border-[#cbd5e1] px-3 py-2 text-sm outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                />
                {editor.baseGroup ? (
                  <div className="mt-3 rounded-md bg-[#f8fafc] px-3 py-2 text-sm">
                    Выбрано: <strong>{editor.baseGroup.groupName}</strong>
                    {editor.baseGroup.studentCount != null ? ` • ${editor.baseGroup.studentCount} чел.` : ''}
                  </div>
                ) : null}
                <div className="mt-3 grid max-h-48 gap-2 overflow-y-auto">
                  {groupOptions.map((group) => (
                    <button
                      key={group.groupId}
                      type="button"
                      onClick={() => selectGroup(group)}
                      className="cursor-pointer rounded-md border border-[#e2e8f0] px-3 py-2 text-left text-sm hover:bg-[#f8fbff]"
                    >
                      <span className="font-semibold">{group.groupName}</span>
                      <span className="ml-2 text-[#64748b]">{group.studentCount ?? 0} чел.</span>
                      {group.subPlanName ? <span className="block text-xs text-[#64748b]">{group.subPlanName}</span> : null}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {editor.type === 'subgroup' ? (
              <div className="mt-6 rounded-lg border border-[#e2e8f0] p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="text-sm font-semibold">Студенты подгруппы</div>
                  <div className="text-sm text-[#64748b]">Выбрано: {editor.members.length}</div>
                </div>
                <div className="grid max-h-72 gap-2 overflow-y-auto">
                  {subgroupStudentsPanel}
                </div>
              </div>
            ) : null}

            {editor.type === 'virtual' ? (
              <div className="mt-6 rounded-lg border border-[#e2e8f0] p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="text-sm font-semibold">Студенты индивидуального состава</div>
                  <div className="text-sm text-[#64748b]">Выбрано: {editor.members.length}</div>
                </div>
                <input
                  value={studentQuery}
                  onChange={(event) => setStudentQuery(event.target.value)}
                  placeholder="Поиск студента по ФИО, номеру или группе"
                  className="w-full rounded-md border border-[#cbd5e1] px-3 py-2 text-sm outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                />
                <div className="mt-3 grid max-h-56 gap-2 overflow-y-auto">
                  {studentOptions.map((student) => {
                    const checked = editor.members.some((member) => memberKey(member) === memberKey(student))
                    return (
                      <label key={student.studentId} className="flex cursor-pointer items-start gap-3 rounded-md border border-[#e2e8f0] px-3 py-2 text-sm hover:bg-[#f8fbff]">
                        <input type="checkbox" checked={checked} onChange={(event) => toggleMember(student, event.target.checked)} />
                        <span>
                          <span className="block font-semibold">{student.label}</span>
                          <span className="text-xs text-[#64748b]">{student.groupName}</span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {editor.type === 'stream' ? (
              <div className="mt-6 rounded-lg border border-[#e2e8f0] p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="text-sm font-semibold">Дочерние составы</div>
                  <div className="text-sm text-[#64748b]">Выбрано: {editor.partIds.length}</div>
                </div>
                <div className="grid max-h-80 gap-2 overflow-y-auto">
                  {partOptions.map((audience) => {
                    const checked = editor.partIds.includes(audience.id)
                    return (
                      <label key={audience.id} className="flex cursor-pointer items-start gap-3 rounded-md border border-[#e2e8f0] px-3 py-2 text-sm hover:bg-[#f8fbff]">
                        <input type="checkbox" checked={checked} onChange={(event) => togglePart(audience.id, event.target.checked)} />
                        <span>
                          <span className="block font-semibold">{audience.name}</span>
                          <span className="text-xs text-[#64748b]">{typeLabel(audience.type)} • {countLabel(audience)} • {sourceGroupsLabel(audience)}</span>
                        </span>
                      </label>
                    )
                  })}
                  {partOptions.length === 0 ? <div className="text-sm text-[#64748b]">Нет составов для включения</div> : null}
                </div>
              </div>
            ) : null}
            </div>
            </div>
            {isModal ? <ResizeHandles onResizeMouseDown={handleParticipantsResizeMouseDown} /> : null}
            </div>
            </div>
          </section>
        </div>
        {descriptionOpen ? (
          <DescriptionDialog
            title="Описание состава"
            maxLength={500}
            value={editor.comment}
            onApply={(comment) => setEditor((current) => ({ ...current, comment }))}
            onClose={() => setDescriptionOpen(false)}
          />
        ) : null}
        <Alert
          isOpen={deleteConfirmOpen}
          title="Удаление состава"
          message={`Удалить состав «${editor.name || 'Без названия'}»? Если состав используется в занятиях, удаление будет запрещено.`}
          type="danger"
          confirmText="Удалить"
          cancelText="Отмена"
          isPending={saving}
          onConfirm={() => void confirmRemove()}
          onCancel={() => {
            if (!saving) setDeleteConfirmOpen(false)
          }}
        />
    </>
  )

  if (isModal) return <div className="h-full min-h-0 [&_[data-audience-registry-header]]:hidden [&_[data-audience-expected-field]]:hidden">{content}</div>
  return <AppShell mainClassName="px-4 py-8">{content}</AppShell>
}


