export type PlanLoadFocus = { compTermId: number; classTypeId: number }

export type PlanFlowsSelection = {
  educPlanId: number
  kurs: number
  linkedSeriesId?: number
  facultyId?: number
  focus?: PlanLoadFocus
}

export type SeriesPlanNavigation = {
  plansHref: string | null
  options: Array<{ href: string; label: string }>
}

export type SeriesNavigationLoad = PlanLoadFocus & {
  educPlanId: number
  educPlanName?: string | null
  nfirm: number
  numTerm: number
  yearEnter: number
}

function positiveInt(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

function planSelectionParams(selection: PlanFlowsSelection): URLSearchParams {
  const params = new URLSearchParams({ planId: String(selection.educPlanId), kurs: String(selection.kurs) })
  if (selection.linkedSeriesId && selection.facultyId) {
    params.set('seriesId', String(selection.linkedSeriesId))
    params.set('nfirm', String(selection.facultyId))
  }
  if (selection.focus) {
    params.set('compTermId', String(selection.focus.compTermId))
    params.set('classTypeId', String(selection.focus.classTypeId))
  }
  return params
}

export function buildPlanFlowsHref(timetableId: number, selection: PlanFlowsSelection): string {
  return `/schedule/timetable/${timetableId}/flows?${planSelectionParams(selection)}`
}

export function buildSeriesEditorFromPlanHref(seriesId: number, selection: PlanFlowsSelection): string {
  const params = planSelectionParams(selection)
  params.set('from', 'plan-flow')
  return `/schedule/series/${seriesId}?${params}`
}

export function parsePlanFlowsSelection(query: Record<string, unknown>): PlanFlowsSelection | null {
  const educPlanId = positiveInt(query.planId)
  const kurs = positiveInt(query.kurs)
  const linkedSeriesId = positiveInt(query.seriesId)
  const facultyId = positiveInt(query.nfirm)
  if (!educPlanId || !kurs || (query.seriesId !== undefined || query.nfirm !== undefined) && (!linkedSeriesId || !facultyId)) return null
  const compTermId = positiveInt(query.compTermId)
  const classTypeId = positiveInt(query.classTypeId)
  return {
    educPlanId, kurs,
    ...(linkedSeriesId && facultyId ? { linkedSeriesId, facultyId } : {}),
    ...(compTermId && classTypeId ? { focus: { compTermId, classTypeId } } : {})
  }
}

export function resolveSeriesPlanNavigation(
  series: {
    id: string
    timetableId?: number | null
    educPlanId?: number | null
    educPlanName?: string | null
    kursNumber?: number | null
    academicYearStart?: number | null
    timetableAcademicYearStart?: number | null
    semestr?: number | null
    navigationLoads?: SeriesNavigationLoad[]
  },
  origin?: PlanFlowsSelection
): SeriesPlanNavigation {
  const timetableId = positiveInt(series.timetableId)
  const seriesId = positiveInt(series.id)
  if (!timetableId) return { plansHref: null, options: [] }
  const plansHref = `/schedule/timetable/${timetableId}`
  const options = new Map<string, { selection: PlanFlowsSelection; label: string; loads: SeriesNavigationLoad[] }>()
  const links = series.navigationLoads ?? []
  const academicYearStart = series.timetableAcademicYearStart ?? series.academicYearStart
  for (const load of links) {
    if (!seriesId || !positiveInt(load.educPlanId) || !positiveInt(load.nfirm) || !positiveInt(load.numTerm)
      || !positiveInt(load.yearEnter) || !academicYearStart || (series.semestr !== 1 && series.semestr !== 2)) continue
    const kurs = Math.ceil(load.numTerm / 2)
    if (load.numTerm !== (kurs - 1) * 2 + series.semestr || load.yearEnter !== academicYearStart - kurs + 1) continue
    const key = `${load.nfirm}:${load.educPlanId}:${kurs}`
    const existing = options.get(key)
    if (existing) {
      existing.loads.push(load)
    } else {
      options.set(key, {
        selection: { educPlanId: load.educPlanId, kurs, linkedSeriesId: seriesId, facultyId: load.nfirm },
        label: `${load.educPlanName || `Учебный план №${load.educPlanId}`} · ${kurs}-й курс`,
        loads: [load]
      })
    }
  }
  if (!links.length && series.educPlanId && series.kursNumber) {
    options.set('saved', {
      selection: { educPlanId: series.educPlanId, kurs: series.kursNumber },
      label: series.educPlanName || `Учебный план №${series.educPlanId}`,
      loads: []
    })
  }
  const candidates = Array.from(options.values())
  const original = origin?.focus && candidates.filter((item) =>
    item.selection.educPlanId === origin.educPlanId && item.selection.kurs === origin.kurs
    && (!origin.facultyId || item.selection.facultyId === origin.facultyId)
    && item.loads.some((load) => load.compTermId === origin.focus?.compTermId && load.classTypeId === origin.focus?.classTypeId)
  )
  const selected = original?.length === 1 ? original : candidates
  return {
    plansHref,
    options: selected.map(({ selection, label, loads }) => {
      const source = original?.length === 1 && origin?.focus
        ? loads.find((load) => load.compTermId === origin.focus?.compTermId && load.classTypeId === origin.focus?.classTypeId)
        : undefined
      const focus = source ?? (loads.length === 1 ? loads[0] : undefined)
      return { label, href: buildPlanFlowsHref(timetableId, { ...selection, focus }) }
    })
  }
}
