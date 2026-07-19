export function distinctPlanLoadAudienceIds(
  links: Iterable<{ audienceId?: number | null }>
): number[] {
  return Array.from(new Set(
    Array.from(links ?? [])
      .map((link) => Number(link.audienceId))
      .filter((audienceId) => Number.isFinite(audienceId) && audienceId > 0)
      .map(Math.trunc)
  )).sort((left, right) => left - right)
}

export function hasExactSeriesAudienceProjection(
  links: Iterable<{ audienceId?: number | null }>,
  seriesAudienceIds: Iterable<number>
): boolean {
  const expected = distinctPlanLoadAudienceIds(links)
  const actual = Array.from(new Set(
    Array.from(seriesAudienceIds ?? [])
      .map(Number)
      .filter((audienceId) => Number.isFinite(audienceId) && audienceId > 0)
      .map(Math.trunc)
  )).sort((left, right) => left - right)
  return expected.length === actual.length && expected.every((audienceId, index) => audienceId === actual[index])
}
