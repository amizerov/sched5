import type { AudienceSummary } from './audienceTypes'

type SearchableAudience = Pick<AudienceSummary, 'name' | 'shortName' | 'parentAudienceName'>

function normalize(value: string | null | undefined): string {
  return (value ?? '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е')
    .replace(/[\s_\p{Dash_Punctuation}]+/gu, ' ').trim()
}

export function searchSavedAudiences<T extends { audience: SearchableAudience }>(items: T[], value: string): T[] {
  const query = normalize(value)
  if (!query) return items
  const terms = query.split(' ')

  return items
    .flatMap((item) => {
      const { name, shortName, parentAudienceName } = item.audience
      const names = [normalize(name), normalize(shortName)]
      const parent = normalize(parentAudienceName)
      const text = [...names, parent].join(' ')
      if (!terms.every((term) => text.includes(term))) return []

      let rank = 3
      if (parent === query) rank = 2
      if (names.some((entry) => entry.startsWith(query))) rank = 1
      if (names.includes(query)) rank = 0
      return [{ item, rank }]
    })
    .sort((left, right) => left.rank - right.rank)
    .map(({ item }) => item)
}
