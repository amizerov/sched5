'use client'

import { useEffect, useMemo, useState } from 'react'
import AppShell from '@/components/AppShell'
import { ResizeHandles, useWindowChrome } from '@/components/modals/windowChrome'
import {
  deleteAudienceAction,
  getAudienceDetailAction,
  getAudienceSourceGroupStudentsAction,
  listAudienceSummariesAction,
  saveAudienceAction,
  searchAudienceSourceGroupsAction,
  searchEligibleStudentsForAudienceSourceAction
} from '../actions'
import type {
  AudienceDetail,
  AudienceSummary,
  AudienceType,
  SourceGroupSummary,
  SourceStudentSummary
} from '@/lib/audienceTypes'

const typeOptions: Array<{ value: AudienceType | 'all'; label: string }> = [
  { value: 'all', label: 'Все типы' },
  { value: 'group', label: 'Группа' },
  { value: 'subgroup', label: 'Подгруппа' },
  { value: 'stream', label: 'Поток' },
  { value: 'virtual', label: 'Индивидуальный состав' }
]

const editableTypeOptions = typeOptions.filter((item): item is { value: AudienceType; label: string } => item.value !== 'all')

type EditorState = {
  id: number | null
  name: string
  type: AudienceType
  comment: string
  expectedCount: string
  isActive: boolean
  baseGroup: SourceGroupSummary | null
  members: SourceStudentSummary[]
  partIds: number[]
}

const emptyEditor: EditorState = {
  id: null,
  name: '',
  type: 'group',
  comment: '',
  expectedCount: '',
  isActive: true,
  baseGroup: null,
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
  const seen = new Set<number>()
  const result: SourceStudentSummary[] = []
  for (const member of members) {
    const key = memberKey(member)
    if (!Number.isFinite(key) || key <= 0 || seen.has(key)) continue
    seen.add(key)
    result.push(member)
  }
  return result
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
    comment: detail.comment ?? '',
    expectedCount: detail.expectedCount == null ? '' : String(detail.expectedCount),
    isActive: detail.isActive,
    baseGroup,
    members: uniqueMembers(detail.members.map((member) => ({
      studentId: member.studentId,
      entrantId: member.entrantId,
      label: member.label,
      studiesNum: member.studiesNum,
      fullName: member.fullName,
      groupId: member.sourceGroupId ?? 0,
      groupName: member.sourceGroupName ?? ''
    }))),
    partIds: detail.parts.map((part) => part.childAudienceId)
  }
}

type AudienceManagerProps = {
  initialAudienceId?: number | null
  mode?: 'page' | 'modal'
  createContext?: {
    facultyId?: number | null
    courseNo?: number | null
    educationFormId?: number | null
    educationLevelId?: number | null
    educPlanId?: number | null
    subPlanId?: number | null
    numTerm?: number | null
    yearEnter?: number | null
  }
  onSaved?: () => void
  onDeleted?: () => void
  onCancel?: () => void
}

export default function AudienceManager({ initialAudienceId = null, mode = 'page', createContext, onSaved, onDeleted, onCancel }: AudienceManagerProps) {
  const isModal = mode === 'modal'
  const [facultyId, setFacultyId] = useState(0)
  const [items, setItems] = useState<AudienceSummary[]>([])
  const [allItems, setAllItems] = useState<AudienceSummary[]>([])
  const [filterType, setFilterType] = useState<AudienceType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [editor, setEditor] = useState<EditorState>(emptyEditor)
  const [loading, setLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [actualMemberCount, setActualMemberCount] = useState(0)
  const [participantsOpen, setParticipantsOpen] = useState(false)
  const [loadedDetail, setLoadedDetail] = useState<AudienceDetail | null>(null)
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

  useEffect(() => {
    if (!participantsOpen) return
    const handleParticipantsEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setParticipantsOpen(false)
    }
    document.addEventListener('keydown', handleParticipantsEscape, true)
    return () => document.removeEventListener('keydown', handleParticipantsEscape, true)
  }, [participantsOpen])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [groupQuery, setGroupQuery] = useState('')
  const [groupOptions, setGroupOptions] = useState<SourceGroupSummary[]>([])
  const [studentQuery, setStudentQuery] = useState('')
  const [studentOptions, setStudentOptions] = useState<SourceStudentSummary[]>([])
  const [sourceGroupStudents, setSourceGroupStudents] = useState<SourceStudentSummary[]>([])

  useEffect(() => {
    const saved = Number.parseInt(localStorage.getItem('selectedFacultyId') ?? '', 10)
    if (createContext?.facultyId && createContext.facultyId > 0) setFacultyId(createContext.facultyId)
    else if (Number.isFinite(saved) && saved > 0) setFacultyId(saved)
    if (isModal && initialAudienceId == null) setEditor({ ...emptyEditor, type: 'virtual' })
  }, [createContext?.facultyId, initialAudienceId, isModal])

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
    if (!facultyId) return
    const timeoutId = window.setTimeout(() => {
      searchAudienceSourceGroupsAction({ facultyId, query: groupQuery.trim() || null, limit: 40 })
        .then(setGroupOptions)
        .catch(() => setGroupOptions([]))
    }, 250)
    return () => window.clearTimeout(timeoutId)
  }, [facultyId, groupQuery])

  useEffect(() => {
    if (!facultyId || editor.type === 'stream') {
      setStudentOptions([])
      return
    }
    const timeoutId = window.setTimeout(() => {
      searchEligibleStudentsForAudienceSourceAction({
        facultyId,
        groupId: editor.type === 'subgroup' ? editor.baseGroup?.groupId ?? null : null,
        query: studentQuery.trim() || null,
        limit: 80
      })
        .then(setStudentOptions)
        .catch(() => setStudentOptions([]))
    }, 250)
    return () => window.clearTimeout(timeoutId)
  }, [editor.baseGroup?.groupId, editor.type, facultyId, studentQuery])

  useEffect(() => {
    if (!facultyId || !editor.baseGroup?.groupId || (editor.type !== 'group' && editor.type !== 'subgroup')) {
      setSourceGroupStudents([])
      return
    }

    getAudienceSourceGroupStudentsAction({ facultyId, groupId: editor.baseGroup.groupId })
      .then(setSourceGroupStudents)
      .catch(() => setSourceGroupStudents([]))
  }, [editor.baseGroup?.groupId, editor.type, facultyId])

  const partOptions = useMemo(
    () => allItems.filter((item) => item.id !== editor.id && item.type !== 'stream'),
    [allItems, editor.id]
  )

  const totalCount = useMemo(() => {
    if (editor.type === 'group') {
      return editor.baseGroup?.studentCount ?? sourceGroupStudents.length
    }
    if (editor.type === 'stream') {
      return editor.partIds.reduce((sum, partId) => {
        const audience = allItems.find((item) => item.id === partId)
        return sum + (audience?.effectiveMemberCount ?? audience?.memberCount ?? audience?.expectedCount ?? 0)
      }, 0)
    }
    return editor.members.length
  }, [allItems, editor.baseGroup?.studentCount, editor.members.length, editor.partIds, editor.type, sourceGroupStudents.length])
  const displayedActualMemberCount = editor.type === 'virtual' || editor.type === 'subgroup'
    ? editor.members.length
    : actualMemberCount

  const openAudience = async (id: number) => {
    setSelectedId(id)
    setMessage('')
    setError('')
    setDetailLoading(true)
    try {
      const detail = await getAudienceDetailAction(id)
      if (!detail) {
        setError('Состав не найден')
        return
      }
      setEditor(mapDetailToEditor(detail))
      setLoadedDetail(detail)
      setActualMemberCount(Math.max(0, Number(detail.actualMemberCount) || 0))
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
    setEditor(emptyEditor)
    setMessage('')
    setError('')
    setStudentQuery('')
    setGroupQuery('')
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
    setEditor((current) => ({
      ...current,
      members: checked
        ? uniqueMembers([...current.members, student])
        : current.members.filter((member) => memberKey(member) !== memberKey(student))
    }))
  }

  const togglePart = (audienceId: number, checked: boolean) => {
    setEditor((current) => ({
      ...current,
      partIds: checked
        ? Array.from(new Set([...current.partIds, audienceId]))
        : current.partIds.filter((id) => id !== audienceId)
    }))
  }

  const refreshFromStudentSystem = async () => {
    if (!facultyId || !editor.baseGroup?.groupId) return
    setError('')
    const students = await getAudienceSourceGroupStudentsAction({ facultyId, groupId: editor.baseGroup.groupId })
    setSourceGroupStudents(students)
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

    setSaving(true)
    setError('')
    setMessage('')
    try {
      const expectedCount = editor.expectedCount.trim() ? Number(editor.expectedCount) : null
      const saved = await saveAudienceAction({
        id: editor.id,
        name: editor.name,
        shortName: editor.name,
        type: editor.type,
        facultyId,
        courseNo: loadedDetail?.courseNo ?? createContext?.courseNo ?? null,
        educationFormId: loadedDetail?.educationFormId ?? createContext?.educationFormId ?? null,
        educationLevelId: loadedDetail?.educationLevelId ?? createContext?.educationLevelId ?? null,
        educPlanId: loadedDetail?.educPlanId ?? createContext?.educPlanId ?? null,
        subPlanId: loadedDetail?.subPlanId ?? createContext?.subPlanId ?? null,
        numTerm: loadedDetail?.numTerm ?? createContext?.numTerm ?? null,
        yearEnter: loadedDetail?.yearEnter ?? createContext?.yearEnter ?? null,
        allowEmpty: editor.id == null,
        comment: editor.comment,
        expectedCount,
        isActive: editor.isActive,
        baseGroupId: editor.baseGroup?.groupId ?? null,
        sourceGroupId: editor.baseGroup?.groupId ?? null,
        sourceGroupName: editor.baseGroup?.groupName ?? null,
        memberIds: editor.type === 'subgroup' || editor.type === 'virtual' ? editor.members.map((member) => member.studentId) : [],
        partAudienceIds: editor.type === 'stream' ? editor.partIds : []
      })
      setSelectedId(saved.id)
      setEditor(mapDetailToEditor(saved))
      setLoadedDetail(saved)
      setActualMemberCount(Math.max(0, Number(saved.actualMemberCount) || 0))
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
    const confirmed = window.confirm('Удалить состав? Если он используется в сериях, база может запретить удаление.')
    if (!confirmed) return

    setSaving(true)
    setError('')
    setMessage('')
    try {
      await deleteAudienceAction(editor.id)
      startNew()
      setMessage('Состав удален')
      if (!isModal) await loadItems()
      onDeleted?.()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Не удалось удалить состав')
    } finally {
      setSaving(false)
    }
  }

  const content = (
    <>
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="[&>h1:nth-of-type(2)]:hidden [&>p:nth-of-type(2)]:hidden">
            <h1 className="text-2xl font-bold">Реестр составов</h1>
            <p className="mt-1 max-w-2xl text-sm text-[#64748b]">
              Основной способ создания состава — из формы серии занятий при выборе групп слушателей. Здесь можно просмотреть и вручную поправить уже созданные составы.
            </p>
            <h1 className="text-2xl font-bold">Составы слушателей</h1>
            <p className="mt-1 text-sm text-[#64748b]">Редактор групп, подгрупп, потоков и индивидуальных составов</p>
          </div>
          <button
            type="button"
            onClick={startNew}
            className="cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-4 py-2 text-sm font-semibold text-[#020817] shadow-sm hover:bg-[#f8fafc]"
          >
            Ручной состав
          </button>
          <button
            type="button"
            onClick={startNew}
            className="hidden"
          >
            Новый состав
          </button>
        </div>

        {error ? <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
        {message ? <div className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</div> : null}
        {isModal && detailLoading ? <div className="rounded-lg border border-[#dbe4ee] bg-white py-16 text-center text-sm text-[#64748b]">Загрузка состава...</div> : null}

        <div className={`${isModal && detailLoading ? 'hidden' : 'grid'} gap-5 ${isModal ? 'h-full min-h-0 grid-cols-1' : 'lg:grid-cols-[360px_minmax(0,1fr)]'}`}>
          {!isModal ? <section className="overflow-hidden rounded-lg border border-[#dbe4ee] bg-white shadow-sm">
            <div className="space-y-3 border-b border-[#e2e8f0] bg-[#f8fafc] p-4">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Поиск по названию"
                className="w-full rounded-md border border-[#cbd5e1] px-3 py-2 text-sm outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
              />
              <select
                value={filterType}
                onChange={(event) => setFilterType(event.target.value as AudienceType | 'all')}
                className="w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm"
              >
                {typeOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
            <div className="max-h-[680px] overflow-y-auto">
              {loading ? <div className="p-8 text-center text-sm text-[#64748b]">Загрузка...</div> : null}
              {!loading && items.length === 0 ? <div className="p-8 text-center text-sm text-[#64748b]">Составы пока не созданы</div> : null}
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void openAudience(item.id)}
                  className={`block w-full cursor-pointer border-b border-[#e2e8f0] px-5 py-4 text-left hover:bg-[#f8fbff] ${selectedId === item.id ? 'bg-[#eaf3fb]' : ''}`}
                >
                  <div className="font-semibold">{item.name}</div>
                  <div className="mt-1 text-sm text-[#64748b]">{typeLabel(item.type)} • {countLabel(item)}</div>
                  <div className="mt-1 truncate text-xs text-[#64748b]">{sourceGroupsLabel(item)}</div>
                  {!item.isActive ? <span className="mt-2 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">неактивен</span> : null}
                </button>
              ))}
            </div>
          </section> : null}

          <section className={`rounded-lg border border-[#dbe4ee] bg-white shadow-sm ${isModal ? 'flex h-full min-h-0 flex-col p-4' : 'p-5'}`}>
            <div className="mb-5 flex items-start justify-between gap-4">
              {isModal ? (
                <>
                  <label className="min-w-0 flex-1 text-sm font-medium text-[#334155]">
                    Название
                    <input
                      value={editor.name}
                      onChange={(event) => setEditor((current) => ({ ...current, name: event.target.value }))}
                      className="mt-1 h-11 w-full rounded-md border border-[#cbd5e1] px-3 text-sm font-normal outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                    />
                  </label>
                  <label className="mb-3 inline-flex shrink-0 items-center gap-2 self-end text-sm text-[#334155]">
                    <input type="checkbox" checked={editor.isActive} onChange={(event) => setEditor((current) => ({ ...current, isActive: event.target.checked }))} />
                    Активен
                  </label>
                </>
              ) : <div data-audience-editor-title>
                <h2 className="text-lg font-semibold">{editor.id ? 'Редактирование состава' : 'Новый состав'}</h2>
                <p className="mt-1 text-sm text-[#64748b]">Итоговая численность: <strong className="text-[#020817]">{totalCount}</strong></p>
              </div>}
              <div className={`shrink-0 gap-2 self-end ${isModal ? 'hidden' : 'flex'}`}>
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
            </div>

            <div className={isModal ? 'flex min-h-0 flex-1 flex-col gap-4' : 'grid gap-4 md:grid-cols-2'}>
              <label data-audience-name-field className="block text-sm font-medium text-[#334155]">
                Название
                <input
                  value={editor.name}
                  onChange={(event) => setEditor((current) => ({ ...current, name: event.target.value }))}
                  className="mt-1 w-full rounded-md border border-[#cbd5e1] px-3 py-2 text-sm font-normal outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
                />
              </label>
              <label data-audience-type-field className="block text-sm font-medium text-[#334155]">
                Тип состава
                <select
                  value={editor.type}
                  onChange={(event) => setEditor((current) => ({ ...current, type: event.target.value as AudienceType, members: [], partIds: [] }))}
                  className="mt-1 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm font-normal"
                >
                  {editableTypeOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
              <label className={`text-sm font-medium text-[#334155] md:col-span-2 ${isModal ? 'flex min-h-0 flex-1 flex-col' : 'block'}`}>
                Описание
                <textarea
                  value={editor.comment}
                  onChange={(event) => setEditor((current) => ({ ...current, comment: event.target.value }))}
                  rows={3}
                  className={`mt-1 w-full resize-none rounded-md border border-[#cbd5e1] px-3 py-2 text-sm font-normal outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25 ${isModal ? 'min-h-[84px] flex-1' : ''}`}
                />
              </label>
              {(editor.type === 'stream' || editor.type === 'virtual') ? (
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
              <label data-audience-active-field className="mt-7 inline-flex items-center gap-2 text-sm text-[#334155]">
                <input
                  type="checkbox"
                  checked={editor.isActive}
                  onChange={(event) => setEditor((current) => ({ ...current, isActive: event.target.checked }))}
                />
                Активен
              </label>
            </div>

            {isModal ? (
              <>
                <div className="mt-4 flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-[#dbe4ee] bg-[#f8fafc] px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#0b2b50]">Участники</div>
                    <div className="mt-0.5 text-sm text-[#64748b]">{displayedActualMemberCount} студентов</div>
                  </div>
                  <button type="button" onClick={() => setParticipantsOpen(true)} className="h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#2f6f9f] hover:bg-[#f8fbff]">
                    Участники
                  </button>
                </div>
                <div className="mt-4 flex shrink-0 items-center justify-between gap-4">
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
              </>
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
                  <p className="text-sm text-[#64748b]">Фактически в составе: {displayedActualMemberCount} студентов</p>
                </div>
                <button type="button" onClick={() => setParticipantsOpen(false)} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-xl text-[#64748b] hover:bg-[#f1f5f9]" aria-label="Закрыть участников">×</button>
              </div>
            ) : null}
            <div className={isModal ? 'min-h-0 flex-1 overflow-y-auto px-5 pb-5' : ''}>
            {(editor.type === 'group' || editor.type === 'subgroup') ? (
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
                  {sourceGroupStudents.map((student) => {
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
                  {!editor.baseGroup ? <div className="text-sm text-[#64748b]">Сначала выберите исходную группу</div> : null}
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
            {isModal ? <ResizeHandles onResizeMouseDown={handleParticipantsResizeMouseDown} /> : null}
            </div>
            </div>
          </section>
        </div>
    </>
  )

  if (isModal) return <div className="h-full min-h-0 [&>div:first-child]:hidden [&_[data-audience-active-field]]:hidden [&_[data-audience-editor-title]]:hidden [&_[data-audience-expected-field]]:hidden [&_[data-audience-name-field]]:hidden [&_[data-audience-type-field]]:hidden">{content}</div>
  return <AppShell mainClassName="px-4 py-8">{content}</AppShell>
}
