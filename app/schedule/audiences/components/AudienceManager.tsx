'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import SourceGroupPicker from '@/components/modals/SourceGroupPicker'
import {
  deleteAudienceAction,
  getAudienceDetailAction,
  getAudienceSourceGroupStudentsAction,
  listAudienceSummariesAction,
  saveAudienceAction
} from '../actions'
import type { AudienceDetail, AudienceSummary, AudienceType, SourceGroupSummary, SourceStudentSummary } from '@/lib/audienceTypes'

const AUDIENCE_TYPE_OPTIONS: Array<{ value: AudienceType | 'all'; label: string }> = [
  { value: 'all', label: 'Все типы' },
  { value: 'group', label: 'Группа' },
  { value: 'subgroup', label: 'Подгруппа' },
  { value: 'stream', label: 'Поток' },
  { value: 'virtual', label: 'Виртуальный' }
]

type EditorState = {
  id: number | null
  name: string
  type: AudienceType
  note: string
  sourceGroup: SourceGroupSummary | null
  selectedMemberIds: number[]
  selectedPartIds: number[]
}

const EMPTY_EDITOR: EditorState = {
  id: null,
  name: '',
  type: 'virtual',
  note: '',
  sourceGroup: null,
  selectedMemberIds: [],
  selectedPartIds: []
}

function typeLabel(type: AudienceType): string {
  switch (type) {
    case 'group':
      return 'Группа'
    case 'subgroup':
      return 'Подгруппа'
    case 'stream':
      return 'Поток'
    case 'virtual':
      return 'Виртуальный'
    default:
      return type
  }
}

export default function AudienceManager() {
  const [facultyId, setFacultyId] = useState<number>(0)
  const [facultyName, setFacultyName] = useState('')
  const [items, setItems] = useState<AudienceSummary[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [typeFilter, setTypeFilter] = useState<AudienceType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR)
  const [groupMembers, setGroupMembers] = useState<SourceStudentSummary[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [isGroupPickerOpen, setIsGroupPickerOpen] = useState(false)

  useEffect(() => {
    const savedFacultyId = Number.parseInt(localStorage.getItem('selectedFacultyId') ?? '', 10)
    const savedFacultyName = localStorage.getItem('selectedFaculty') ?? ''
    if (Number.isFinite(savedFacultyId) && savedFacultyId > 0) setFacultyId(savedFacultyId)
    if (savedFacultyName) setFacultyName(savedFacultyName)
  }, [])

  const loadAudiences = (keepSelected = true) => {
    if (!facultyId) return

    setIsLoading(true)
    setError('')

    listAudienceSummariesAction({ facultyId, type: typeFilter, query })
      .then((result) => {
        setItems(result)
        if (!keepSelected) {
          setSelectedId(null)
          setEditor(EMPTY_EDITOR)
        }
      })
      .catch((loadError) => {
        setItems([])
        setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить составы')
      })
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    loadAudiences(true)
  }, [facultyId, typeFilter])

  useEffect(() => {
    if (!editor.sourceGroup || !facultyId) {
      setGroupMembers([])
      return
    }

    let cancelled = false
    getAudienceSourceGroupStudentsAction({ facultyId, groupId: editor.sourceGroup.groupId })
      .then((result) => {
        if (!cancelled) setGroupMembers(result)
      })
      .catch(() => {
        if (!cancelled) setGroupMembers([])
      })

    return () => {
      cancelled = true
    }
  }, [editor.sourceGroup, facultyId])

  const compatibleChildAudiences = useMemo(() => {
    return items.filter((item) => item.id !== editor.id)
  }, [editor.id, items])

  const computedMemberCount = useMemo(() => {
    if (editor.type === 'group') {
      return editor.sourceGroup?.studentCount ?? groupMembers.length
    }

    const directMembers = editor.selectedMemberIds.length
    const childMembers = compatibleChildAudiences
      .filter((item) => editor.selectedPartIds.includes(item.id))
      .reduce((sum, item) => sum + (item.memberCount ?? 0), 0)

    return directMembers + childMembers
  }, [compatibleChildAudiences, editor.selectedMemberIds.length, editor.selectedPartIds, editor.sourceGroup, editor.type, groupMembers.length])

  const openCreate = () => {
    setSelectedId(null)
    setEditor(EMPTY_EDITOR)
    setMessage('')
    setError('')
  }

  const openExisting = (audienceId: number) => {
    setSelectedId(audienceId)
    setMessage('')
    setError('')

    getAudienceDetailAction(audienceId)
      .then((detail) => {
        if (!detail) return
        hydrateEditor(detail)
      })
      .catch((loadError) => {
        setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить состав')
      })
  }

  const hydrateEditor = (detail: AudienceDetail) => {
    setEditor({
      id: detail.id,
      name: detail.name,
      type: detail.type,
      note: detail.note ?? '',
      sourceGroup: detail.sourceGroupId
        ? {
            groupId: detail.sourceGroupId,
            groupName: detail.sourceGroupName ?? detail.name,
            facultyId: detail.facultyId ?? facultyId,
            yearEnter: null,
            planId: null,
            planName: null,
            subPlanId: null,
            subPlanName: null,
            studentCount: detail.groups[0]?.studentCount ?? detail.memberCount ?? null
          }
        : null,
      selectedMemberIds: detail.members.map((member) => member.entrantId),
      selectedPartIds: detail.parts.map((part) => part.childAudienceId)
    })
  }

  const handleSave = async () => {
    if (!facultyId) {
      setError('Сначала выберите факультет')
      return
    }

    setIsSaving(true)
    setError('')
    setMessage('')

    try {
      const saved = await saveAudienceAction({
        id: editor.id,
        name: editor.name,
        type: editor.type,
        facultyId,
        sourceGroupId: editor.sourceGroup?.groupId ?? null,
        sourceGroupName: editor.sourceGroup?.groupName ?? null,
        baseGroupId: editor.sourceGroup?.groupId ?? null,
        note: editor.note,
        memberIds: editor.type === 'group' ? [] : editor.selectedMemberIds,
        partAudienceIds: editor.type === 'stream' || editor.type === 'virtual' ? editor.selectedPartIds : []
      })

      hydrateEditor(saved)
      setSelectedId(saved.id)
      setMessage(editor.id ? 'Состав обновлен' : 'Состав создан')
      loadAudiences(true)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Не удалось сохранить состав')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!editor.id) return

    setIsSaving(true)
    setError('')
    setMessage('')

    try {
      await deleteAudienceAction(editor.id)
      setMessage('Состав удален')
      setSelectedId(null)
      setEditor(EMPTY_EDITOR)
      loadAudiences(false)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Не удалось удалить состав')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <Link href="/schedule/series" className="text-gray-600 hover:text-gray-900">← К сериям занятий</Link>
            <h1 className="mt-2 text-3xl font-bold text-gray-900">Составы Audience</h1>
            <p className="text-sm text-gray-600">Факультет: {facultyName || 'не выбран'}</p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 rounded-md bg-indigo-600 text-white hover:bg-indigo-700"
          >
            Новый состав
          </button>
        </div>

        {error ? <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
        {message ? <div className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{message}</div> : null}

        <div className="grid gap-4 lg:grid-cols-[360px,1fr]">
          <section className="rounded-lg bg-white p-4 shadow-md space-y-4">
            <div className="flex gap-2">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Поиск по названию"
                className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => loadAudiences(true)}
                className="rounded-md bg-gray-700 px-3 py-2 text-sm text-white hover:bg-gray-800"
              >
                Найти
              </button>
            </div>
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as AudienceType | 'all')}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              {AUDIENCE_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>

            <div className="space-y-2 max-h-[70vh] overflow-y-auto">
              {isLoading ? <div className="text-sm text-gray-500">Загрузка составов…</div> : null}
              {!isLoading && items.length === 0 ? <div className="text-sm text-gray-500">Составы пока не созданы</div> : null}
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openExisting(item.id)}
                  className={`w-full rounded-lg border px-3 py-3 text-left ${selectedId === item.id ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 bg-white hover:border-gray-300'}`}
                >
                  <div className="font-medium text-gray-900">{item.name}</div>
                  <div className="text-xs text-gray-500">{typeLabel(item.type)} • {item.memberCount ?? 0} чел.</div>
                  {item.groups.length ? (
                    <div className="mt-2 text-xs text-gray-600">{item.groups.map((group) => group.groupName).join(', ')}</div>
                  ) : null}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-lg bg-white p-4 shadow-md space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1 text-sm text-gray-700">
                <span>Название</span>
                <input
                  value={editor.name}
                  onChange={(event) => setEditor((prev) => ({ ...prev, name: event.target.value }))}
                  className="w-full rounded-md border border-gray-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1 text-sm text-gray-700">
                <span>Тип</span>
                <select
                  value={editor.type}
                  onChange={(event) => setEditor((prev) => ({ ...prev, type: event.target.value as AudienceType, selectedPartIds: [], selectedMemberIds: prev.type !== event.target.value ? [] : prev.selectedMemberIds }))}
                  className="w-full rounded-md border border-gray-300 px-3 py-2"
                >
                  {AUDIENCE_TYPE_OPTIONS.filter((option) => option.value !== 'all').map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-sm text-gray-700">
              <span>Описание</span>
              <textarea
                value={editor.note}
                onChange={(event) => setEditor((prev) => ({ ...prev, note: event.target.value }))}
                rows={3}
                className="w-full rounded-md border border-gray-300 px-3 py-2"
              />
            </label>

            {(editor.type === 'group' || editor.type === 'subgroup' || editor.type === 'virtual') ? (
              <div className="rounded-md border border-gray-200 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-gray-900">Базовая группа</div>
                    <div className="text-xs text-gray-500">Нужна для group/subgroup и опционально для virtual</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsGroupPickerOpen(true)}
                    disabled={!facultyId}
                    className="rounded-md bg-gray-700 px-3 py-2 text-sm text-white hover:bg-gray-800 disabled:bg-gray-300"
                  >
                    Выбрать группу
                  </button>
                </div>
                <div className="mt-2 text-sm text-gray-700">
                  {editor.sourceGroup ? `${editor.sourceGroup.groupName}${editor.sourceGroup.studentCount != null ? ` • ${editor.sourceGroup.studentCount} чел.` : ''}` : 'Группа не выбрана'}
                </div>
              </div>
            ) : null}

            {(editor.type === 'subgroup' || editor.type === 'virtual') && editor.sourceGroup ? (
              <div className="rounded-md border border-gray-200 p-3">
                <div className="mb-2 text-sm font-medium text-gray-900">Студенты базовой группы</div>
                <div className="max-h-56 overflow-y-auto space-y-2">
                  {groupMembers.map((student) => {
                    const checked = editor.selectedMemberIds.includes(student.entrantId)
                    return (
                      <label key={student.entrantId} className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => {
                            setEditor((prev) => ({
                              ...prev,
                              selectedMemberIds: event.target.checked
                                ? [...prev.selectedMemberIds, student.entrantId]
                                : prev.selectedMemberIds.filter((id) => id !== student.entrantId)
                            }))
                          }}
                        />
                        <span>{student.label}</span>
                      </label>
                    )
                  })}
                  {groupMembers.length === 0 ? <div className="text-sm text-gray-500">Студенты для группы не найдены</div> : null}
                </div>
              </div>
            ) : null}

            {(editor.type === 'stream' || editor.type === 'virtual') ? (
              <div className="rounded-md border border-gray-200 p-3">
                <div className="mb-2 text-sm font-medium text-gray-900">Дочерние составы</div>
                <div className="max-h-56 overflow-y-auto space-y-2">
                  {compatibleChildAudiences.map((item) => (
                    <label key={item.id} className="flex items-center gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={editor.selectedPartIds.includes(item.id)}
                        onChange={(event) => {
                          setEditor((prev) => ({
                            ...prev,
                            selectedPartIds: event.target.checked
                              ? [...prev.selectedPartIds, item.id]
                              : prev.selectedPartIds.filter((id) => id !== item.id)
                          }))
                        }}
                      />
                      <span>{item.name}</span>
                      <span className="text-xs text-gray-500">{typeLabel(item.type)} • {item.memberCount ?? 0} чел.</span>
                    </label>
                  ))}
                  {compatibleChildAudiences.length === 0 ? <div className="text-sm text-gray-500">Нет других составов для включения</div> : null}
                </div>
              </div>
            ) : null}

            <div className="rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-700">
              Итоговая численность: <span className="font-semibold text-gray-900">{computedMemberCount}</span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="rounded-md bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700 disabled:bg-indigo-300"
              >
                {isSaving ? 'Сохранение…' : editor.id ? 'Сохранить изменения' : 'Создать состав'}
              </button>
              {editor.id ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isSaving}
                  className="rounded-md bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:bg-red-300"
                >
                  Удалить
                </button>
              ) : null}
            </div>
          </section>
        </div>
      </div>

      <SourceGroupPicker
        isOpen={isGroupPickerOpen}
        onClose={() => setIsGroupPickerOpen(false)}
        facultyId={facultyId || undefined}
        onSelect={(group) => {
          setEditor((prev) => ({ ...prev, sourceGroup: group, selectedMemberIds: prev.type === 'group' ? [] : prev.selectedMemberIds }))
          setIsGroupPickerOpen(false)
        }}
      />
    </div>
  )
}
