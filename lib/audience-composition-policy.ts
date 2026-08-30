import type { AudienceType } from './audienceTypes'

export type AudiencePartCandidate = {
  id: number
  type: AudienceType | string | null
  isActive: boolean
}

export function validateAudiencePartSelection(args: {
  parentAudienceId: number | null
  requestedChildIds: number[]
  children: AudiencePartCandidate[]
}): string | null {
  const requested = args.requestedChildIds
    .map(Number)
    .filter((value) => Number.isInteger(value) && value > 0)
  const unique = new Set(requested)

  if (requested.length !== unique.size) {
    return 'Один и тот же дочерний состав нельзя добавить в поток дважды'
  }
  if (args.parentAudienceId != null && unique.has(args.parentAudienceId)) {
    return 'Состав не может содержать сам себя'
  }

  const childrenById = new Map(args.children.map((child) => [Number(child.id), child]))
  for (const childId of unique) {
    const child = childrenById.get(childId)
    if (!child || child.type == null) return `Дочерний состав ID ${childId} не найден`
    if (!child.isActive) return `Дочерний состав ID ${childId} неактивен`
    if (child.type !== 'group') return 'На текущем этапе поток может содержать только учебные группы'
  }

  return null
}
