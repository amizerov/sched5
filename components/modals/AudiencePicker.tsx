'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createAudienceFromSourceGroupsAction,
  listCompatibleAudiencesForSeriesAction,
  searchSeriesSourceGroupsAction
} from '@/app/schedule/audiences/actions'
import type { AudienceSummary, SourceGroupSummary } from '@/lib/audienceTypes'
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
  onClose: () => void
  onSelect: (audience: AudienceSummary) => void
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
}

const DEFAULT_MODAL_WIDTH = 900
const DEFAULT_MODAL_HEIGHT = 720
const MIN_MODAL_WIDTH = 640
const MIN_MODAL_HEIGHT = 420
const MODAL_MARGIN = 16
type AudiencePickerTab = 'plan' | 'saved'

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

function audienceTypeLabel(type: AudienceSummary['type']): string {
  if (type === 'group') return 'Группа'
  if (type === 'subgroup') return 'Подгруппа'
  if (type === 'stream') return 'Поток'
  return 'Индивидуальный состав'
}

function audienceStudentCount(audience: AudienceSummary): number {
  const value = audience.effectiveMemberCount ?? audience.actualMemberCount ?? audience.memberCount ?? audience.expectedCount ?? 0
  return Math.max(0, Number(value) || 0)
}

function audienceSourceGroupsLabel(audience: AudienceSummary): string {
  const groups = audience.groups
    .map((group) => group.groupName)
    .filter((name) => Boolean(String(name ?? '').trim()))

  if (groups.length > 0) return groups.join(' + ')
  return audience.sourceGroupName ?? '—'
}

function getAudienceCompatibility(
  audience: AudienceSummary,
  context: {
    planId?: number | null
    subPlanId?: number | null
    yearEnter?: number | null
    numTerm?: number | null
    subjectId?: number | null
    selectedAudienceIds?: number[]
  }
): { compatible: boolean; label: string } {
  if ((context.selectedAudienceIds ?? []).includes(audience.id)) {
    return { compatible: true, label: 'текущий выбранный состав' }
  }

  const reasons: string[] = []
  const missingContext: string[] = []

  if (audience.educPlanId && context.planId && audience.educPlanId !== context.planId) reasons.push('другой учебный план')
  if (audience.subPlanId && context.subPlanId && audience.subPlanId !== context.subPlanId) reasons.push('другой подплан')
  if (audience.yearEnter && context.yearEnter && audience.yearEnter !== context.yearEnter) reasons.push('другой год набора')
  if (audience.numTerm && context.numTerm && audience.numTerm !== context.numTerm) reasons.push('другой семестр')
  if (audience.subjectId && context.subjectId && audience.subjectId !== context.subjectId) reasons.push('другой предмет')

  if (context.planId && !audience.educPlanId) missingContext.push('учебному плану')
  if (context.subPlanId && !audience.subPlanId) missingContext.push('подплану')
  if (context.yearEnter && !audience.yearEnter) missingContext.push('году набора')
  if (context.numTerm && !audience.numTerm) missingContext.push('семестру')

  if (reasons.length > 0) {
    return { compatible: false, label: reasons.join(', ') }
  }

  if (missingContext.length > 0) {
    return {
      compatible: false,
      label: missingContext.length >= 3 ? 'старый состав без контекста' : `нет привязки к ${missingContext.join(', ')}`
    }
  }

  return {
    compatible: true,
    label: 'совместим с текущей серией'
  }
}

export default function AudiencePicker(props: AudiencePickerProps) {
  const {
    isOpen,
    onClose,
    onSelect,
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
    subjectName
  } = props

  const [groups, setGroups] = useState<SourceGroupSummary[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const selectAllRef = useRef<HTMLInputElement | null>(null)
  const [activeTab, setActiveTab] = useState<AudiencePickerTab>('plan')
  const [savedAudiences, setSavedAudiences] = useState<AudienceSummary[]>([])
  const [selectedSavedAudienceId, setSelectedSavedAudienceId] = useState<number | null>(null)
  const [savedSearch, setSavedSearch] = useState('')
  const [showAllSavedAudiences, setShowAllSavedAudiences] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isSavedLoading, setIsSavedLoading] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [isNameDialogOpen, setIsNameDialogOpen] = useState(false)
  const [audienceNameDraft, setAudienceNameDraft] = useState('')
  const [error, setError] = useState('')
  const normalizedSelectedGroupIds = useMemo(
    () => Array.from(new Set((selectedGroupIds ?? []).map((groupId) => normalizeGroupId(Number(groupId))).filter((groupId): groupId is number => groupId != null))).sort((left, right) => left - right),
    [selectedGroupIds]
  )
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
        subPlanId: subPlanId ?? null,
        subPlanName: subPlanName ?? null,
        studentCount: group.studentCount ?? null,
        specialityName: null,
        specialityCount: null,
        specializationName: null,
        specializationCount: null,
        sourceLabel: 'Текущий состав серии'
      })
    }

    return selectedGroupMap
  }, [facultyId, planId, planName, selectedGroups, subPlanId, subPlanName, yearEnter])
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: {
      x: MODAL_MARGIN,
      y: MODAL_MARGIN,
      width: DEFAULT_MODAL_WIDTH,
      height: DEFAULT_MODAL_HEIGHT
    },
    minWidth: MIN_MODAL_WIDTH,
    minHeight: MIN_MODAL_HEIGHT,
    storageKey: 'audiencePickerModal'
  })

  const hasContext = Boolean(
    facultyId &&
    Number(facultyId) > 0 &&
    planId &&
    Number(planId) > 0 &&
    subPlanId &&
    Number(subPlanId) > 0 &&
    yearEnter &&
    Number(yearEnter) > 0
  )

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen) return

    setSelectedIds(new Set(normalizedSelectedGroupIds))
    setSelectedSavedAudienceId(normalizedSelectedAudienceIds[0] ?? null)
    setActiveTab(normalizedSelectedAudienceIds.length > 0 ? 'saved' : 'plan')
    setError('')
  }, [isOpen, initialSelectionKey, normalizedSelectedAudienceIds, selectedAudienceKey, normalizedSelectedGroupIds])

  useEffect(() => {
    if (!isOpen || !hasContext || !facultyId || !planId || !subPlanId || !yearEnter) {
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
  }, [facultyId, hasContext, isOpen, numTerm, planId, subPlanId, yearEnter])

  useEffect(() => {
    if (!isOpen || !facultyId || Number(facultyId) <= 0) {
      setSavedAudiences([])
      return
    }

    let cancelled = false
    setIsSavedLoading(true)

    listCompatibleAudiencesForSeriesAction({
      facultyId,
      planId: planId ?? null,
      subPlanId: subPlanId ?? null,
      yearEnter: yearEnter ?? null,
      numTerm: numTerm ?? null,
      subjectId: subjectId ?? null,
      selectedAudienceId: normalizedSelectedAudienceIds[0] ?? null,
      includeAllFaculty: showAllSavedAudiences
    })
      .then((result) => {
        if (!cancelled) {
          const merged = new Map<number, AudienceSummary>()
          for (const audience of result) {
            merged.set(audience.id, audience)
          }
          if (selectedAudience) {
            merged.set(selectedAudience.id, selectedAudience)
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
  }, [facultyId, isOpen, normalizedSelectedAudienceIds, planId, selectedAudience, showAllSavedAudiences, subjectId, subPlanId, numTerm, yearEnter])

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
      .filter((group) => (group.studentCount ?? 0) > 0 || selectedIds.has(group.groupId))
      .sort((left, right) => {
        const nameDelta = left.groupName.localeCompare(right.groupName, 'ru')
        if (nameDelta !== 0) return nameDelta

        return (right.studentCount ?? 0) - (left.studentCount ?? 0)
      })
  }, [groups, normalizedSelectedGroups, selectedIds])

  const selectedRows = useMemo(
    () => renderGroups.filter((group) => selectedIds.has(group.groupId)),
    [renderGroups, selectedIds]
  )

  const allVisibleSelected = renderGroups.length > 0 && selectedRows.length === renderGroups.length
  const someVisibleSelected = selectedRows.length > 0 && !allVisibleSelected
  const selectedStudentCount = selectedRows.reduce((sum, group) => sum + Math.max(0, Number(group.studentCount ?? 0)), 0)
  const defaultAudienceName = selectedRows.map((group) => group.groupName).join(' + ')
  const renderedSavedAudiences = useMemo(() => {
    const query = savedSearch.trim().toLocaleLowerCase('ru')

    return savedAudiences
      .map((audience) => ({
        audience,
        compatibility: getAudienceCompatibility(audience, {
          planId,
          subPlanId,
          yearEnter,
          numTerm,
          subjectId,
          selectedAudienceIds: normalizedSelectedAudienceIds
        })
      }))
      .filter(({ audience, compatibility }) => {
        if (!query) return true

        const haystack = [
          audience.name,
          audience.shortName,
          audience.code,
          audienceSourceGroupsLabel(audience),
          audience.comment,
          audience.note
        ]
          .filter(Boolean)
          .join(' ')
          .toLocaleLowerCase('ru')

        return haystack.includes(query)
      })
      .sort((left, right) => {
        const compatibleDelta = Number(right.compatibility.compatible) - Number(left.compatibility.compatible)
        if (compatibleDelta !== 0) return compatibleDelta
        return left.audience.name.localeCompare(right.audience.name, 'ru')
      })
  }, [normalizedSelectedAudienceIds, numTerm, planId, savedAudiences, savedSearch, subjectId, subPlanId, yearEnter])
  const selectedSavedAudience = savedAudiences.find((audience) => audience.id === selectedSavedAudienceId) ?? null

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
    setIsNameDialogOpen(true)
  }

  const handleSelectSavedAudience = () => {
    if (!selectedSavedAudience) return
    onSelect(selectedSavedAudience)
    onClose()
  }

  const handleCreate = async () => {
    if (!facultyId || selectedRows.length === 0) return
    const audienceName = audienceNameDraft.trim() || defaultAudienceName

    setIsCreating(true)
    setError('')

    try {
      const created = await createAudienceFromSourceGroupsAction({
        facultyId,
        name: audienceName,
        planId: planId ?? null,
        subPlanId: subPlanId ?? null,
        yearEnter: yearEnter ?? null,
        numTerm: numTerm ?? null,
        subjectId: subjectId ?? null,
        timetableId: timetableId ?? null,
        scopeType: subjectId ? 'subject' : 'plan',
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
      setError(createError instanceof Error ? createError.message : 'Не удалось создать состав слушателей')
    } finally {
      setIsCreating(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/25" onClick={onClose} />
      <div
        className={`${oneCWindowClassName} absolute z-10 flex flex-col overflow-hidden`}
        style={windowStyle}
      >
        <div
          className={`${oneCHeaderClassName} flex items-start justify-between gap-4 px-5 py-4`}
          onMouseDown={handleHeaderMouseDown}
        >
          <div>
            <h3 className="text-lg font-semibold text-[#020817]">Состав слушателей</h3>
            <div className="mt-3 grid gap-2 text-xs text-[#475569] sm:grid-cols-2">
              <span className="rounded-md bg-white px-2 py-1">Учебный план: <strong>{contextValue(planName ?? planId)}</strong></span>
              <span className="rounded-md bg-white px-2 py-1">Подплан: <strong>{contextValue(subPlanName ?? subPlanId)}</strong></span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-xs text-[#475569]">
              <div className="min-w-0">
                Год поступления: <strong className="text-[#020817]">{contextValue(yearEnter)}</strong>, Семестр: <strong className="text-[#020817]">{contextValue(numTerm)}</strong>, <strong className="text-[#020817]">{contextValue(subjectName)}</strong>, <strong className="text-[#020817]">{contextValue(lessonType)}</strong>
              </div>
              <div className="min-w-0 text-right">
                Специальность: <strong className="text-[#020817]">{contextValue(renderGroups.find((group) => group.specialityName)?.specialityName)}</strong>
              </div>
            </div>
          </div>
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

        {!hasContext ? (
          <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-[#64748b]">
            Сначала выберите учебный план, подплан и год набора. После этого можно будет выбрать группы слушателей.
          </div>
        ) : (
          <>
            {error ? (
              <div className="border-b border-[#e2e8f0] px-5 py-3">
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
              </div>
            ) : null}

            <div className="flex min-h-0 flex-1 flex-col px-5 py-4">
              <div className="mb-3 flex rounded-md border border-[#dbe4ee] bg-[#f8fafc] p-1 text-sm font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveTab('plan')}
                  className={`h-9 flex-1 cursor-pointer rounded px-3 ${activeTab === 'plan' ? 'bg-white text-[#2f6f9f] shadow-sm' : 'text-[#64748b] hover:text-[#020817]'}`}
                >
                  Из учебного плана
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('saved')}
                  className={`h-9 flex-1 cursor-pointer rounded px-3 ${activeTab === 'saved' ? 'bg-white text-[#2f6f9f] shadow-sm' : 'text-[#64748b] hover:text-[#020817]'}`}
                >
                  Сохраненные составы
                </button>
              </div>

              {activeTab === 'plan' ? (
                <>
                  {isLoading ? <div className="py-12 text-center text-sm text-[#64748b]">Загрузка групп...</div> : null}
                  {!isLoading && renderGroups.length === 0 ? (
                    <div className="py-12 text-center text-sm text-[#64748b]">
                      Подходящие группы не найдены.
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
                                    {(group.studentCount ?? 0) <= 0 && checked ? ', ранее выбранная группа вне текущей активной выборки' : ''}
                                  </div>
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
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="mb-3 flex flex-wrap items-center gap-3">
                    <input
                      value={savedSearch}
                      onChange={(event) => setSavedSearch(event.target.value)}
                      placeholder="Поиск состава"
                      className="h-10 min-w-64 flex-1 rounded-md border border-[#cbd5e1] bg-white px-3 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#475569]">
                      <input
                        type="checkbox"
                        checked={showAllSavedAudiences}
                        onChange={(event) => setShowAllSavedAudiences(event.target.checked)}
                        className="cursor-pointer"
                      />
                      Показать все составы факультета
                    </label>
                  </div>

                  {isSavedLoading ? <div className="py-12 text-center text-sm text-[#64748b]">Загрузка сохраненных составов...</div> : null}
                  {!isSavedLoading && renderedSavedAudiences.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[#cbd5e1] px-6 text-center text-sm text-[#64748b]">
                      Сохраненные составы не найдены. Можно создать новый состав из групп учебного плана.
                    </div>
                  ) : null}
                  {!isSavedLoading && renderedSavedAudiences.length > 0 ? (
                    <div className="min-h-0 flex-1 space-y-2 overflow-auto rounded-lg border border-[#dbe4ee] bg-[#f8fafc] p-2">
                      {renderedSavedAudiences.map(({ audience, compatibility }) => {
                        const selected = selectedSavedAudienceId === audience.id
                        const studentCount = audienceStudentCount(audience)
                        return (
                          <button
                            key={audience.id}
                            type="button"
                            onClick={() => setSelectedSavedAudienceId(audience.id)}
                            onDoubleClick={() => {
                              onSelect(audience)
                              onClose()
                            }}
                            className={`w-full cursor-pointer rounded-md border p-3 text-left shadow-sm transition ${
                              selected
                                ? 'border-[#3b7fb3] bg-[#e7f1fb] ring-1 ring-[#3b7fb3]'
                                : compatibility.compatible
                                  ? 'border-[#dbe4ee] bg-white hover:bg-[#fff8d9]'
                                  : 'border-[#e2e8f0] bg-[#f8fafc] opacity-75 hover:opacity-100'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className={`mt-0.5 h-3 w-3 rounded-full border ${selected ? 'border-[#2f6f9f] bg-[#2f6f9f]' : 'border-[#94a3b8] bg-white'}`} />
                                  <span className="font-semibold text-[#020817]">{audience.name}</span>
                                </div>
                                <div className="mt-1 text-xs text-[#64748b]">
                                  {audienceTypeLabel(audience.type)} · {studentCount} студентов
                                  {audience.educPlanId ? ` · план ID ${audience.educPlanId}` : ''}
                                  {audience.subPlanId ? ` · подплан ID ${audience.subPlanId}` : ''}
                                  {audience.yearEnter ? ` · год набора ${audience.yearEnter}` : ''}
                                  {audience.numTerm ? ` · семестр ${audience.numTerm}` : ''}
                                  {audience.subjectId ? ` · предмет ID ${audience.subjectId}` : ''}
                                </div>
                                <div className="mt-1 text-xs text-[#475569]">
                                  Исходные группы: <span className="text-[#020817]">{audienceSourceGroupsLabel(audience)}</span>
                                </div>
                              </div>
                              <div className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${compatibility.compatible ? 'bg-[#e7f1fb] text-[#2f6f9f]' : 'bg-[#f1f5f9] text-[#64748b]'}`}>
                                {compatibility.label}
                              </div>
                            </div>
                          </button>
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
                  <div className="text-sm text-[#334155]">
                    Выбрано: <strong>{selectedRows.length}</strong> {pluralGroups(selectedRows.length)}, <strong>{selectedStudentCount}</strong> студентов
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
              ) : (
                <>
                  <div className="text-sm text-[#334155]">
                    Выбрано: <strong>{selectedSavedAudience?.name ?? '—'}</strong>
                    {selectedSavedAudience ? ` · ${audienceStudentCount(selectedSavedAudience)} студентов` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={handleSelectSavedAudience}
                    disabled={!selectedSavedAudience}
                    className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
                  >
                    Выбрать сохраненный состав
                  </button>
                </>
              )}
            </div>
          </>
        )}
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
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
                onChange={(event) => setAudienceNameDraft(event.target.value)}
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
                Выбрано: {selectedRows.length} {pluralGroups(selectedRows.length)}, {selectedStudentCount} студентов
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
    </div>
  )
}
