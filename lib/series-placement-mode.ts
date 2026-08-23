export type SeriesPlacementMode = 'pair' | 'free'

export function normalizeSeriesPlacementMode(value: unknown): SeriesPlacementMode | null {
  return value === 'pair' || value === 'free' ? value : null
}
