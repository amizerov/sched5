'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  createAudienceFromSourceGroupsAction,
  searchSeriesSourceGroupsAction
} from '@/app/schedule/audiences/actions'
import type { AudienceSummary, SourceGroupSummary } from '@/lib/audienceTypes'

type AudiencePickerProps = {
  isOpen: boolean
  onClose: () => void
  onSelect: (audience: AudienceSummary) => void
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

export default function AudiencePicker(props: AudiencePickerProps) {
  const {
    isOpen,
    onClose,
    onSelect,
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
  const [query, setQuery] = useState('')
  const [showEmpty, setShowEmpty] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState('')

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
    setSelectedIds(new Set())
    setQuery('')
    setShowEmpty(false)
    setError('')
  }, [isOpen])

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

  const filteredGroups = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()

    return groups.filter((group) => {
      if (!showEmpty && (group.studentCount ?? 0) <= 0) return false
      if (!normalizedQuery) return true

      const haystack = [
        group.groupName,
        group.subPlanName,
        group.planName,
        String(group.groupId),
        String(group.yearEnter ?? '')
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return haystack.includes(normalizedQuery)
    })
  }, [groups, query, showEmpty])

  const selectedGroups = useMemo(
    () => groups.filter((group) => selectedIds.has(group.groupId)),
    [groups, selectedIds]
  )

  const selectedStudentCount = selectedGroups.reduce((sum, group) => sum + Math.max(0, Number(group.studentCount ?? 0)), 0)

  const toggleGroup = (groupId: number, checked: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (checked) next.add(groupId)
      else next.delete(groupId)
      return next
    })
  }

  const handleCreate = async () => {
    if (!facultyId || selectedGroups.length === 0) return

    setIsCreating(true)
    setError('')

    try {
      const created = await createAudienceFromSourceGroupsAction({
        facultyId,
        groups: selectedGroups.map((group) => ({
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
      <div className="absolute left-1/2 top-1/2 z-10 flex h-[min(86vh,720px)] w-[min(96vw,900px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-lg border border-[#dbe4ee] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#e2e8f0] bg-[#f8fafc] px-5 py-4">
          <div>
            <h3 className="text-lg font-semibold text-[#020817]">Кто слушает эту серию?</h3>
            <div className="mt-3 grid gap-2 text-xs text-[#475569] sm:grid-cols-2 lg:grid-cols-3">
              <span className="rounded-md bg-white px-2 py-1">Учебный план: <strong>{contextValue(planName ?? planId)}</strong></span>
              <span className="rounded-md bg-white px-2 py-1">Подплан: <strong>{contextValue(subPlanName ?? subPlanId)}</strong></span>
              <span className="rounded-md bg-white px-2 py-1">Год набора: <strong>{contextValue(yearEnter)}</strong></span>
              <span className="rounded-md bg-white px-2 py-1">Семестр: <strong>{contextValue(numTerm)}</strong></span>
              <span className="rounded-md bg-white px-2 py-1">Предмет: <strong>{contextValue(subjectName)}</strong></span>
              <span className="rounded-md bg-white px-2 py-1">Тип занятия: <strong>{contextValue(lessonType)}</strong></span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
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
            <div className="border-b border-[#e2e8f0] px-5 py-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Поиск по названию группы"
                  className="h-10 min-w-[260px] flex-1 rounded-md border border-[#cbd5e1] px-3 text-sm outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                />
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334155]">
                  <input
                    type="checkbox"
                    checked={showEmpty}
                    onChange={(event) => setShowEmpty(event.target.checked)}
                    className="cursor-pointer"
                  />
                  Показать пустые группы
                </label>
              </div>
              {error ? <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {isLoading ? <div className="py-12 text-center text-sm text-[#64748b]">Загрузка групп...</div> : null}
              {!isLoading && filteredGroups.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#64748b]">
                  Подходящие группы не найдены.
                </div>
              ) : null}
              {!isLoading && filteredGroups.length > 0 ? (
                <div className="overflow-hidden rounded-lg border border-[#dbe4ee]">
                  <table className="w-full border-collapse text-sm">
                    <thead className="bg-[#f8fafc] text-left text-xs uppercase tracking-wide text-[#64748b]">
                      <tr>
                        <th className="w-12 px-3 py-3" />
                        <th className="px-3 py-3">Группа</th>
                        <th className="w-32 px-3 py-3 text-right">Студентов</th>
                        <th className="px-3 py-3">Подплан</th>
                        <th className="px-3 py-3">Источник</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredGroups.map((group) => {
                        const checked = selectedIds.has(group.groupId)
                        return (
                          <tr
                            key={`${group.groupId}-${group.subPlanId ?? 'none'}`}
                            className={`border-t border-[#e2e8f0] ${checked ? 'bg-[#eaf3fb]' : 'bg-white hover:bg-[#f8fbff]'}`}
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
                              <div className="mt-1 text-xs text-[#64748b]">Год набора: {group.yearEnter ?? 'не указан'}</div>
                            </td>
                            <td className="px-3 py-3 text-right align-top font-semibold">{group.studentCount ?? 0}</td>
                            <td className="px-3 py-3 align-top text-[#334155]">{group.subPlanName || 'без подплана'}</td>
                            <td className="px-3 py-3 align-top text-xs text-[#64748b]">АИС Студент, Group_Stud #{group.groupId}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] bg-[#f8fafc] px-5 py-4">
              <div className="text-sm text-[#334155]">
                Выбрано: <strong>{selectedGroups.length}</strong> {pluralGroups(selectedGroups.length)}, <strong>{selectedStudentCount}</strong> студентов
              </div>
              <button
                type="button"
                onClick={handleCreate}
                disabled={selectedGroups.length === 0 || isCreating}
                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
              >
                {isCreating ? 'Создание...' : 'Создать состав и выбрать'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
