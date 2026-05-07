'use client'

import { useEffect, useState } from 'react'
import PickerBase, { type PickerItem } from './PickerBase'
import { searchAudienceSourceGroupsAction } from '@/app/schedule/audiences/actions'
import type { SourceGroupSummary } from '../../lib/audienceTypes'

type SourceGroupPickerProps = {
  isOpen: boolean
  onClose: () => void
  onSelect: (group: SourceGroupSummary) => void
  facultyId?: number
}

export default function SourceGroupPicker({ isOpen, onClose, onSelect, facultyId }: SourceGroupPickerProps) {
  const [groups, setGroups] = useState<SourceGroupSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen || !facultyId) return

    let cancelled = false
    setLoading(true)
    setError('')

    searchAudienceSourceGroupsAction({ facultyId, limit: 80 })
      .then((result) => {
        if (!cancelled) setGroups(result)
      })
      .catch((loadError) => {
        if (!cancelled) {
          setGroups([])
          setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить группы')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [facultyId, isOpen])

  const items: PickerItem[] = groups.map((group) => ({
    id: group.groupId,
    label: group.groupName,
    value: group.groupId,
    subtitle: [group.subPlanName, group.planName, group.studentCount != null ? `${group.studentCount} студ.` : null]
      .filter(Boolean)
      .join(', ')
  }))

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title="Выберите базовую группу"
      items={items}
      onSelect={(item) => {
        const selected = groups.find((group) => group.groupId === Number(item.value))
        if (selected) onSelect(selected)
      }}
      storageKey="sourceGroupPicker"
      searchPlaceholder="Поиск группы"
      defaultSize={{ width: 620, height: 560 }}
      loading={loading}
      error={error}
      emptyText="Группы не найдены"
    />
  )
}
