'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  createAudienceFromSourceGroupsAction,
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
  subjectName?: string | null
}

const DEFAULT_MODAL_WIDTH = 900
const DEFAULT_MODAL_HEIGHT = 720
const MIN_MODAL_WIDTH = 640
const MIN_MODAL_HEIGHT = 420
const MODAL_MARGIN = 16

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

export default function AudiencePicker(props: AudiencePickerProps) {
  const {
    isOpen,
    onClose,
    onSelect,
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
    subjectName
  } = props

  const [groups, setGroups] = useState<SourceGroupSummary[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [isLoading, setIsLoading] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState('')
  const normalizedSelectedGroupIds = useMemo(
    () => Array.from(new Set((selectedGroupIds ?? []).map((groupId) => normalizeGroupId(Number(groupId))).filter((groupId): groupId is number => groupId != null))).sort((left, right) => left - right),
    [selectedGroupIds]
  )
  const initialSelectionKey = normalizedSelectedGroupIds.join(',')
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
    setError('')
  }, [isOpen, initialSelectionKey, normalizedSelectedGroupIds])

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
        const selectedDelta = Number(selectedIds.has(right.groupId)) - Number(selectedIds.has(left.groupId))
        if (selectedDelta !== 0) return selectedDelta

        const nameDelta = left.groupName.localeCompare(right.groupName, 'ru')
        if (nameDelta !== 0) return nameDelta

        return (right.studentCount ?? 0) - (left.studentCount ?? 0)
      })
  }, [groups, normalizedSelectedGroups, selectedIds])

  const selectedRows = useMemo(
    () => renderGroups.filter((group) => selectedIds.has(group.groupId)),
    [renderGroups, selectedIds]
  )

  const selectedStudentCount = selectedRows.reduce((sum, group) => sum + Math.max(0, Number(group.studentCount ?? 0)), 0)

  const toggleGroup = (groupId: number, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (checked) next.add(groupId)
      else next.delete(groupId)
      return next
    })
  }

  const handleCreate = async () => {
    if (!facultyId || selectedRows.length === 0) return

    setIsCreating(true)
    setError('')

    try {
      const created = await createAudienceFromSourceGroupsAction({
        facultyId,
        groups: selectedRows.map((group) => ({
          groupId: group.groupId,
          groupName: group.groupName,
          studentCount: group.studentCount ?? null
        }))
      })
      onSelect(created)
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
            <h3 className="text-lg font-semibold text-[#020817]">Выбор набора слушателей</h3>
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
                        <th className="w-12 px-3 py-3" />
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
            </div>

            <div className={`${oneCFooterClassName} flex flex-wrap items-center justify-between gap-3 px-5 py-4`}>
              <div className="text-sm text-[#334155]">
                Выбрано: <strong>{selectedRows.length}</strong> {pluralGroups(selectedRows.length)}, <strong>{selectedStudentCount}</strong> студентов
              </div>
              <button
                type="button"
                onClick={handleCreate}
                disabled={selectedRows.length === 0 || isCreating}
                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
              >
                {isCreating ? 'Создание...' : 'Создать состав и выбрать'}
              </button>
            </div>
          </>
        )}
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
    </div>
  )
}
