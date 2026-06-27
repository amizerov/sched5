'use client'

import { useEffect, useMemo, useState } from 'react'
import SourceGroupPicker from './SourceGroupPicker'
import {
  createAudienceFromGroupAction,
  createAudienceFromGroupsAction,
  createAudienceManualAction,
  listAudiencesAction,
  suggestAudiencesFromPlanAction
} from '@/app/schedule/audiences/actions'
import type { AudiencePlanSuggestion, AudienceSummary, AudienceType, SourceGroupSummary } from '../../lib/audienceTypes'

type AudiencePickerProps = {
  isOpen: boolean
  onClose: () => void
  onSelect: (audience: AudienceSummary) => void
  facultyId?: number
  subjectId?: number
  lessonType?: string
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}

type PickerTab = 'existing' | 'plan' | 'create'
type CreateMode = 'group' | 'groups' | 'manual'
type SourcePickerMode = 'single-group' | 'multi-group'

function typeLabel(type: AudienceType): string {
  switch (type) {
    case 'group':
      return 'Академическая группа'
    case 'subgroup':
      return 'Подгруппа'
    case 'stream':
      return 'Поток'
    case 'virtual':
      return 'Произвольный состав'
    default:
      return type
  }
}

function originLabel(audience: AudienceSummary): string {
  if (audience.groups.length > 1) return 'агрегированный состав'

  const groupSource = audience.sources.find((source) => source.sourceEntity === 'group')
  if (groupSource) return 'из группы'

  if (audience.sourceSystem === 'manual') return 'создан вручную'
  if (audience.sourceSystem === 'newstud' && audience.baseGroupId) return 'из группы'
  if (audience.isSystem) return 'системный'

  return 'происхождение не указано'
}

function suggestionOriginLabel(suggestion: AudiencePlanSuggestion): string {
  return [
    suggestion.subPlanName ? `подплан: ${suggestion.subPlanName}` : null,
    suggestion.planName ? `план: ${suggestion.planName}` : null,
    suggestion.yearEnter != null ? `набор ${suggestion.yearEnter}` : null,
    suggestion.numTerm != null ? `семестр ${suggestion.numTerm}` : null
  ]
    .filter(Boolean)
    .join(', ')
}

function sortExistingAudiences(audiences: AudienceSummary[], lessonType?: string): AudienceSummary[] {
  const isLecture = String(lessonType ?? '').trim().toLowerCase() === 'лекция'

  return [...audiences].sort((left, right) => {
    if (isLecture) {
      const streamDelta = Number(right.type === 'stream') - Number(left.type === 'stream')
      if (streamDelta !== 0) return streamDelta

      const sizeDelta = (right.memberCount ?? 0) - (left.memberCount ?? 0)
      if (sizeDelta !== 0) return sizeDelta

      const groupsDelta = right.groups.length - left.groups.length
      if (groupsDelta !== 0) return groupsDelta
    }

    return left.name.localeCompare(right.name, 'ru')
  })
}

export default function AudiencePicker(props: AudiencePickerProps) {
  const { isOpen, onClose, onSelect, facultyId, subjectId, lessonType, planId, subPlanId, yearEnter, numTerm } = props

  const [activeTab, setActiveTab] = useState<PickerTab>('existing')
  const [createMode, setCreateMode] = useState<CreateMode>('group')
  const [sourcePickerMode, setSourcePickerMode] = useState<SourcePickerMode>('single-group')
  const [isSourceGroupPickerOpen, setIsSourceGroupPickerOpen] = useState(false)

  const [existingAudiences, setExistingAudiences] = useState<AudienceSummary[]>([])
  const [planSuggestions, setPlanSuggestions] = useState<AudiencePlanSuggestion[]>([])
  const [existingLoading, setExistingLoading] = useState(false)
  const [planLoading, setPlanLoading] = useState(false)
  const [existingError, setExistingError] = useState('')
  const [planError, setPlanError] = useState('')
  const [createError, setCreateError] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  const [existingSearch, setExistingSearch] = useState('')
  const [planSearch, setPlanSearch] = useState('')

  const [selectedGroup, setSelectedGroup] = useState<SourceGroupSummary | null>(null)
  const [selectedGroups, setSelectedGroups] = useState<SourceGroupSummary[]>([])
  const [multiName, setMultiName] = useState('')
  const [multiNote, setMultiNote] = useState('')
  const [manualName, setManualName] = useState('')
  const [manualType, setManualType] = useState<'stream' | 'virtual'>('virtual')
  const [manualExpectedCount, setManualExpectedCount] = useState('')
  const [manualNote, setManualNote] = useState('')

  useEffect(() => {
    if (!isOpen || !facultyId) return

    let cancelled = false
    setActiveTab('existing')
    setCreateError('')
    setExistingError('')
    setPlanError('')
    setExistingSearch('')
    setPlanSearch('')

    setExistingLoading(true)
    listAudiencesAction({ facultyId, type: 'all', query: null })
      .then((result) => {
        if (!cancelled) setExistingAudiences(sortExistingAudiences(result, lessonType))
      })
      .catch((loadError) => {
        if (!cancelled) {
          setExistingAudiences([])
          setExistingError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить сохраненные составы')
        }
      })
      .finally(() => {
        if (!cancelled) setExistingLoading(false)
      })

    setPlanLoading(true)
    suggestAudiencesFromPlanAction({
      facultyId,
      subjectId,
      planId,
      subPlanId,
      yearEnter,
      numTerm
    })
      .then((result) => {
        if (!cancelled) setPlanSuggestions(result)
      })
      .catch((loadError) => {
        if (!cancelled) {
          setPlanSuggestions([])
          setPlanError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить рекомендации из плана')
        }
      })
      .finally(() => {
        if (!cancelled) setPlanLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [facultyId, isOpen, lessonType, numTerm, planId, subPlanId, subjectId, yearEnter])

  useEffect(() => {
    if (!isOpen) return

    setCreateMode('group')
    setSelectedGroup(null)
    setSelectedGroups([])
    setMultiName('')
    setMultiNote('')
    setManualName('')
    setManualType('virtual')
    setManualExpectedCount('')
    setManualNote('')
  }, [isOpen])

  const filteredExisting = useMemo(() => {
    const query = existingSearch.trim().toLowerCase()
    if (!query) return existingAudiences

    return existingAudiences.filter((audience) => {
      const haystack = [
        audience.name,
        typeLabel(audience.type),
        originLabel(audience),
        audience.groups.map((group) => group.groupName).join(', ')
      ]
        .join(' ')
        .toLowerCase()

      return haystack.includes(query)
    })
  }, [existingAudiences, existingSearch])

  const filteredSuggestions = useMemo(() => {
    const query = planSearch.trim().toLowerCase()
    if (!query) return planSuggestions

    return planSuggestions.filter((suggestion) => {
      const haystack = [suggestion.groupName, suggestionOriginLabel(suggestion)].join(' ').toLowerCase()
      return haystack.includes(query)
    })
  }, [planSearch, planSuggestions])

  const handleCreateFromGroup = async () => {
    if (!facultyId || !selectedGroup) {
      setCreateError('Выберите исходную группу')
      return
    }

    setIsCreating(true)
    setCreateError('')

    try {
      const created = await createAudienceFromGroupAction({
        facultyId,
        groupId: selectedGroup.groupId,
        groupName: selectedGroup.groupName,
        studentCount: selectedGroup.studentCount ?? null
      })
      onSelect(created)
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Не удалось создать состав из группы')
    } finally {
      setIsCreating(false)
    }
  }

  const handleCreateFromGroups = async () => {
    if (!facultyId) {
      setCreateError('Сначала выберите факультет')
      return
    }

    if (selectedGroups.length < 2) {
      setCreateError('Для потока нужно выбрать минимум две группы')
      return
    }

    setIsCreating(true)
    setCreateError('')

    try {
      const created = await createAudienceFromGroupsAction({
        facultyId,
        name: multiName,
        note: multiNote,
        groups: selectedGroups.map((group) => ({
          groupId: group.groupId,
          groupName: group.groupName,
          studentCount: group.studentCount ?? null
        }))
      })
      onSelect(created)
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Не удалось создать поток из групп')
    } finally {
      setIsCreating(false)
    }
  }

  const handleCreateManual = async () => {
    if (!facultyId) {
      setCreateError('Сначала выберите факультет')
      return
    }

    if (!manualName.trim()) {
      setCreateError('Введите название состава')
      return
    }

    setIsCreating(true)
    setCreateError('')

    try {
      const created = await createAudienceManualAction({
        facultyId,
        name: manualName,
        note: manualNote,
        type: manualType,
        expectedCount: manualExpectedCount.trim() ? Number(manualExpectedCount) : null
      })
      onSelect(created)
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Не удалось создать состав вручную')
    } finally {
      setIsCreating(false)
    }
  }

  const handleSelectSuggestion = async (suggestion: AudiencePlanSuggestion) => {
    if (!facultyId) return

    setIsCreating(true)
    setCreateError('')

    try {
      const created = await createAudienceFromGroupAction({
        facultyId,
        groupId: suggestion.groupId,
        groupName: suggestion.groupName,
        studentCount: suggestion.memberCount
      })
      onSelect(created)
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Не удалось материализовать рекомендацию в состав')
    } finally {
      setIsCreating(false)
    }
  }

  if (!isOpen) return null

  return (
    <>
      <div className="fixed inset-0 z-50">
        <div className="absolute inset-0 bg-black/20" onClick={onClose} />
        <div className="absolute left-1/2 top-1/2 z-10 flex h-[min(86vh,760px)] w-[min(96vw,980px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-5 py-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Выбор состава для серии</h3>
              <p className="mt-1 text-sm text-gray-600">Сначала выбирайте сохраненные составы. Плановые варианты остаются только рекомендациями.</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-md text-xl text-gray-500 hover:bg-gray-200 hover:text-gray-800"
            >
              ×
            </button>
          </div>

          <div className="border-b border-gray-200 px-5 pt-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('existing')}
                className={`rounded-t-lg px-4 py-2 text-sm font-medium ${activeTab === 'existing' ? 'bg-white text-gray-900 border border-gray-200 border-b-white' : 'text-gray-600 hover:text-gray-900'}`}
              >
                Существующие составы
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('plan')}
                className={`rounded-t-lg px-4 py-2 text-sm font-medium ${activeTab === 'plan' ? 'bg-white text-gray-900 border border-gray-200 border-b-white' : 'text-gray-600 hover:text-gray-900'}`}
              >
                Предложения из плана
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className={`rounded-t-lg px-4 py-2 text-sm font-medium ${activeTab === 'create' ? 'bg-white text-gray-900 border border-gray-200 border-b-white' : 'text-gray-600 hover:text-gray-900'}`}
              >
                Создать состав
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {createError ? (
              <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{createError}</div>
            ) : null}

            {activeTab === 'existing' ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={existingSearch}
                    onChange={(event) => setExistingSearch(event.target.value)}
                    placeholder="Поиск по названию, типу, происхождению"
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {existingLoading ? <div className="py-10 text-center text-sm text-gray-500">Загрузка сохраненных составов…</div> : null}
                {existingError ? <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{existingError}</div> : null}
                {!existingLoading && !existingError && filteredExisting.length === 0 ? (
                  <div className="py-10 text-center text-sm text-gray-500">Сохраненные составы не найдены</div>
                ) : null}

                <div className="space-y-3">
                  {filteredExisting.map((audience) => {
                    const groupsCount = audience.groups.length
                    const groupsLabel = groupsCount > 1 ? `${groupsCount} групп` : groupsCount === 1 ? '1 группа' : null

                    return (
                      <button
                        key={audience.id}
                        type="button"
                        onClick={() => onSelect(audience)}
                        className="w-full rounded-xl border border-gray-200 bg-white px-4 py-4 text-left transition-colors hover:border-blue-300 hover:bg-blue-50"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <div className="text-base font-semibold text-gray-900">{audience.name}</div>
                            <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-700">
                              <span className="rounded-full bg-gray-100 px-2.5 py-1">{typeLabel(audience.type)}</span>
                              <span className="rounded-full bg-gray-100 px-2.5 py-1">{audience.actualMemberCount && audience.actualMemberCount > 0 ? `${audience.actualMemberCount} чел.` : `≈ ${audience.expectedCount ?? audience.memberCount ?? 0} чел.`}</span>
                              {groupsLabel ? <span className="rounded-full bg-gray-100 px-2.5 py-1">{groupsLabel}</span> : null}
                              <span className="rounded-full bg-gray-100 px-2.5 py-1">{originLabel(audience)}</span>
                            </div>
                            {groupsCount > 0 ? (
                              <div className="mt-3 text-sm text-gray-600">
                                Группы: {audience.groups.map((group) => group.groupName).join(', ')}
                              </div>
                            ) : null}
                          </div>
                          <span className="text-sm font-medium text-blue-700">Выбрать</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {activeTab === 'plan' ? (
              <div className="space-y-4">
                <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  Здесь показываются только рекомендации из плана. Они станут полноценными составами после создания.
                </div>

                <input
                  type="text"
                  value={planSearch}
                  onChange={(event) => setPlanSearch(event.target.value)}
                  placeholder="Поиск по группе, плану или подплану"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />

                {planLoading ? <div className="py-10 text-center text-sm text-gray-500">Загрузка рекомендаций…</div> : null}
                {planError ? <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{planError}</div> : null}
                {!planLoading && !planError && filteredSuggestions.length === 0 ? (
                  <div className="py-10 text-center text-sm text-gray-500">Подходящих рекомендаций из плана не найдено</div>
                ) : null}

                <div className="space-y-3">
                  {filteredSuggestions.map((suggestion) => (
                    <div key={suggestion.groupId} className="rounded-xl border border-amber-200 bg-white px-4 py-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="text-base font-semibold text-gray-900">{suggestion.groupName}</div>
                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900">recommendation</span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-700">
                            <span className="rounded-full bg-gray-100 px-2.5 py-1">Академическая группа</span>
                            <span className="rounded-full bg-gray-100 px-2.5 py-1">{suggestion.memberCount ?? 0} чел.</span>
                          </div>
                          <div className="mt-3 text-sm text-gray-600">
                            {suggestionOriginLabel(suggestion) || 'Источник: учебный план'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectSuggestion(suggestion)}
                          disabled={isCreating}
                          className="rounded-md bg-amber-600 px-3 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:bg-amber-300"
                        >
                          {isCreating ? 'Создание…' : 'Создать и выбрать'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {activeTab === 'create' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateMode('group')}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium ${createMode === 'group' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                  >
                    Из одной группы
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateMode('groups')}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium ${createMode === 'groups' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                  >
                    Из нескольких групп
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateMode('manual')}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium ${createMode === 'manual' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                  >
                    Вручную
                  </button>
                </div>

                {createMode === 'group' ? (
                  <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
                    <div>
                      <div className="text-sm font-medium text-gray-900">Создать из одной группы</div>
                      <div className="mt-1 text-sm text-gray-600">Будет создана академическая группа и сразу выбрана для текущей серии.</div>
                    </div>
                    <div className="rounded-md border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700">
                      {selectedGroup ? `${selectedGroup.groupName}${selectedGroup.studentCount != null ? ` • ${selectedGroup.studentCount} чел.` : ''}` : 'Группа пока не выбрана'}
                    </div>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSourcePickerMode('single-group')
                          setIsSourceGroupPickerOpen(true)
                        }}
                        className="rounded-md bg-gray-700 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
                      >
                        Выбрать группу
                      </button>
                      <button
                        type="button"
                        onClick={handleCreateFromGroup}
                        disabled={!selectedGroup || isCreating}
                        className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
                      >
                        {isCreating ? 'Создание…' : 'Создать и выбрать'}
                      </button>
                    </div>
                  </div>
                ) : null}

                {createMode === 'groups' ? (
                  <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
                    <div>
                      <div className="text-sm font-medium text-gray-900">Создать поток из нескольких групп</div>
                      <div className="mt-1 text-sm text-gray-600">Будет создан поток из выбранных академических групп.</div>
                    </div>

                    <label className="block text-sm text-gray-700">
                      <span className="mb-1 block">Название потока</span>
                      <input
                        type="text"
                        value={multiName}
                        onChange={(event) => setMultiName(event.target.value)}
                        placeholder="Например: Лекция, 2 курс, поток 1"
                        className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </label>

                    <label className="block text-sm text-gray-700">
                      <span className="mb-1 block">Комментарий</span>
                      <textarea
                        value={multiNote}
                        onChange={(event) => setMultiNote(event.target.value)}
                        rows={3}
                        className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </label>

                    <div className="rounded-md border border-gray-200 bg-white p-3">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div className="text-sm font-medium text-gray-900">Выбранные группы</div>
                        <button
                          type="button"
                          onClick={() => {
                            setSourcePickerMode('multi-group')
                            setIsSourceGroupPickerOpen(true)
                          }}
                          className="rounded-md bg-gray-700 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800"
                        >
                          Добавить группу
                        </button>
                      </div>

                      {selectedGroups.length === 0 ? <div className="text-sm text-gray-500">Нужно выбрать минимум две группы</div> : null}
                      <div className="flex flex-wrap gap-2">
                        {selectedGroups.map((group) => (
                          <span key={group.groupId} className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-800">
                            {group.groupName}{group.studentCount != null ? ` (${group.studentCount})` : ''}
                            <button
                              type="button"
                              onClick={() => setSelectedGroups((current) => current.filter((item) => item.groupId !== group.groupId))}
                              className="text-gray-500 hover:text-gray-800"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCreateFromGroups}
                      disabled={selectedGroups.length < 2 || isCreating}
                      className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
                    >
                      {isCreating ? 'Создание…' : 'Создать поток и выбрать'}
                    </button>
                  </div>
                ) : null}

                {createMode === 'manual' ? (
                  <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
                    <div>
                      <div className="text-sm font-medium text-gray-900">Создать вручную</div>
                      <div className="mt-1 text-sm text-gray-600">Подходит для внешних слушателей и временных наборов с известной численностью.</div>
                    </div>

                    <label className="block text-sm text-gray-700">
                      <span className="mb-1 block">Название состава</span>
                      <input
                        type="text"
                        value={manualName}
                        onChange={(event) => setManualName(event.target.value)}
                        placeholder="Например: Внешние слушатели"
                        className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </label>

                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="block text-sm text-gray-700">
                        <span className="mb-1 block">Тип</span>
                        <select
                          value={manualType}
                          onChange={(event) => setManualType(event.target.value as 'stream' | 'virtual')}
                          className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="virtual">Произвольный состав</option>
                          <option value="stream">Поток</option>
                        </select>
                      </label>

                      <label className="block text-sm text-gray-700">
                        <span className="mb-1 block">Ожидаемая численность</span>
                        <input
                          type="number"
                          min="0"
                          value={manualExpectedCount}
                          onChange={(event) => setManualExpectedCount(event.target.value)}
                          placeholder="Необязательно"
                          className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </label>
                    </div>

                    <label className="block text-sm text-gray-700">
                      <span className="mb-1 block">Комментарий</span>
                      <textarea
                        value={manualNote}
                        onChange={(event) => setManualNote(event.target.value)}
                        rows={3}
                        className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={handleCreateManual}
                      disabled={isCreating || !manualName.trim()}
                      className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
                    >
                      {isCreating ? 'Создание…' : 'Создать и выбрать'}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <SourceGroupPicker
        isOpen={isSourceGroupPickerOpen}
        onClose={() => setIsSourceGroupPickerOpen(false)}
        facultyId={facultyId}
        onSelect={(group) => {
          if (sourcePickerMode === 'single-group') {
            setSelectedGroup(group)
          } else {
            setSelectedGroups((current) => {
              if (current.some((item) => item.groupId === group.groupId)) return current
              return [...current, group]
            })
          }
          setIsSourceGroupPickerOpen(false)
        }}
      />
    </>
  )
}
