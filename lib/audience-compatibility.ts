export type EducationDimension = {
  id?: number | null
  name?: string | null
}

export type SeriesAudienceEducationCompatibilityInput = {
  seriesLevel?: EducationDimension | null
  seriesForm?: EducationDimension | null
  audienceLevel?: EducationDimension | null
  audienceForm?: EducationDimension | null
  isSelected?: boolean
}

export type SeriesAudienceEducationCompatibility = {
  compatible: boolean
  label: string
  reasons: string[]
}

function positiveId(value: unknown): number | null {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : null
}

function label(value: EducationDimension | null | undefined, fallback: string): string {
  const name = String(value?.name ?? '').trim()
  if (name) return name
  const id = positiveId(value?.id)
  return id ? `ID ${id}` : fallback
}

function compareDimension(
  series: EducationDimension | null | undefined,
  audience: EducationDimension | null | undefined,
  seriesPrefix: string,
  audienceUnknown: string
): string | null {
  const seriesId = positiveId(series?.id)
  if (!seriesId) return null

  const audienceId = positiveId(audience?.id)
  const seriesLabel = label(series, 'не указано')
  if (!audienceId) {
    return `${seriesPrefix} — ${seriesLabel}, состав — ${audienceUnknown}`
  }

  if (audienceId !== seriesId) {
    return `${seriesPrefix} — ${seriesLabel}, состав — ${label(audience, `ID ${audienceId}`)}`
  }

  return null
}

export function evaluateSeriesAudienceEducationCompatibility(
  input: SeriesAudienceEducationCompatibilityInput
): SeriesAudienceEducationCompatibility {
  const reasons = [
    compareDimension(input.seriesLevel, input.audienceLevel, 'занятие', 'уровень не определён или смешанный'),
    compareDimension(input.seriesForm, input.audienceForm, 'форма занятия', 'форма не определена или смешанная')
  ].filter((reason): reason is string => Boolean(reason))

  if (reasons.length === 0) {
    return {
      compatible: true,
      label: input.isSelected ? 'текущий выбранный состав' : 'совместим с текущим занятием',
      reasons: []
    }
  }

  const reasonText = reasons.join('; ')
  return {
    compatible: false,
    label: input.isSelected ? `текущий состав несовместим: ${reasonText}` : reasonText,
    reasons
  }
}
