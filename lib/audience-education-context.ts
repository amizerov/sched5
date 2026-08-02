import type {
  AudienceEducationContextPlan,
  AudienceEducationContextStatus,
  AudienceEducationContextValue,
  DerivedAudienceEducationContext
} from './audienceTypes'

export type AudienceEducationContextRow = {
  source_type: 'plan' | 'subplan' | 'group'
  source_id: number | null
  audience_id: number
  nfirm: number
  plan_id: number
  plan_name: string | null
  subplan_id: number | null
  subplan_name: string | null
  subplan_num?: number | null
  education_form_id: number | null
  education_form_name: string | null
  education_level_id: number | null
  education_level_name: string | null
}

function positiveId(value: unknown): number | null {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : null
}

function trimmed(value: unknown): string | null {
  const text = String(value ?? '').trim()
  return text ? text : null
}

function uniqueValues(
  plans: AudienceEducationContextPlan[],
  idKey: 'formId' | 'levelId',
  nameKey: 'formName' | 'levelName'
): AudienceEducationContextValue[] {
  const values = new Map<number, AudienceEducationContextValue>()
  for (const plan of plans) {
    const id = plan[idKey]
    if (!id) continue
    values.set(id, {
      id,
      name: plan[nameKey] ?? `ID ${id}`
    })
  }
  return Array.from(values.values()).sort((left, right) => left.name.localeCompare(right.name, 'ru'))
}

function resolveStatus(
  plans: AudienceEducationContextPlan[],
  values: AudienceEducationContextValue[],
  idKey: 'formId' | 'levelId'
): AudienceEducationContextStatus {
  if (plans.length === 0) return 'unknown'
  if (values.length > 1) return 'mixed'
  if (values.length === 1 && plans.every((plan) => Boolean(plan[idKey]))) return 'single'
  return 'unknown'
}

function compactPlanLabel(plan: AudienceEducationContextPlan): string {
  return plan.planName ?? `план ID ${plan.planId}`
}

function statusWarnings(
  plans: AudienceEducationContextPlan[],
  status: AudienceEducationContextStatus,
  values: AudienceEducationContextValue[],
  kind: 'form' | 'level'
): string[] {
  if (plans.length === 0) {
    return ['Не удалось определить учебный контекст состава: нет связей с учебными планами.']
  }

  const title = kind === 'form' ? 'форма обучения' : 'уровень образования'
  if (status === 'mixed') {
    return [`Состав смешанный: ${title} определяется несколькими значениями (${values.map((value) => value.name).join(', ')}). В кэше состава будет NULL.`]
  }
  if (status === 'unknown') {
    const unresolved = plans
      .filter((plan) => kind === 'form' ? !plan.formId : !plan.levelId)
      .slice(0, 5)
      .map(compactPlanLabel)
    return [
      `Не удалось определить ${title} по учебному плану. В кэше состава будет NULL.`,
      ...unresolved.map((label) => `В учебном плане не распознан контекст: ${label}.`)
    ]
  }
  return []
}

function levelSourcePlans(plans: AudienceEducationContextPlan[]): AudienceEducationContextPlan[] {
  const explicitSubplans = plans.filter((plan) => plan.sourceType === 'subplan')
  if (explicitSubplans.length) return explicitSubplans

  const groupSubplans = plans.filter((plan) => plan.sourceType === 'group')
  if (groupSubplans.length) return groupSubplans

  return plans.filter((plan) => plan.sourceType === 'plan')
}

export function buildDerivedAudienceEducationContext(rows: AudienceEducationContextRow[]): DerivedAudienceEducationContext {
  const normalizedRows = rows.map((row) => ({
    row,
    audienceId: positiveId(row.audience_id),
    nfirm: positiveId(row.nfirm),
    planId: positiveId(row.plan_id),
    sourceId: positiveId(row.source_id),
    subplanId: positiveId(row.subplan_id),
    formId: positiveId(row.education_form_id),
    levelId: positiveId(row.education_level_id)
  }))

  // Форма наследуется от учебного плана, а уровень образования должен отражать
  // фактические подпланы состава: явные AudienceSubplan, затем подпланы групп,
  // и только затем основной подплан плана как fallback.
  const planContext = new Map<string, {
    formId: number | null
    formName: string | null
    levelId: number | null
    levelName: string | null
    planName: string | null
    audienceId: number
    nfirm: number
    planId: number
  }>()

  for (const item of normalizedRows) {
    if (item.row.source_type !== 'plan') continue
    if (!item.audienceId || !item.nfirm || !item.planId) continue

    const key = `${item.nfirm}:${item.planId}`
    planContext.set(key, {
      formId: item.formId,
      formName: trimmed(item.row.education_form_name),
      levelId: item.levelId,
      levelName: trimmed(item.row.education_level_name),
      planName: trimmed(item.row.plan_name),
      audienceId: item.audienceId,
      nfirm: item.nfirm,
      planId: item.planId
    })
  }

  const seen = new Set<string>()
  const plans: AudienceEducationContextPlan[] = []

  for (const item of normalizedRows) {
    const { row, audienceId, nfirm, planId, sourceId, subplanId } = item
    if (!audienceId || !nfirm || !planId) continue

    const inherited = planContext.get(`${nfirm}:${planId}`)
    const formId = inherited?.formId ?? item.formId ?? null
    const levelId = row.source_type === 'plan' ? inherited?.levelId ?? item.levelId : item.levelId
    const formName = inherited?.formName ?? trimmed(row.education_form_name)
    const levelName = row.source_type === 'plan'
      ? inherited?.levelName ?? trimmed(row.education_level_name)
      : trimmed(row.education_level_name)
    const key = [
      row.source_type,
      sourceId ?? 0,
      audienceId,
      nfirm,
      planId,
      subplanId ?? 0
    ].join(':')
    if (seen.has(key)) continue
    seen.add(key)

    plans.push({
      sourceType: row.source_type,
      sourceId,
      audienceId,
      nfirm,
      planId,
      planName: inherited?.planName ?? trimmed(row.plan_name),
      subplanId,
      subplanName: trimmed(row.subplan_name),
      subplanNumber: row.subplan_num == null ? null : Number(row.subplan_num),
      formId,
      formName,
      levelId,
      levelName
    })
  }

  const formSources = plans
  const levelSources = levelSourcePlans(plans)
  const forms = uniqueValues(formSources, 'formId', 'formName')
  const levels = uniqueValues(levelSources, 'levelId', 'levelName')
  const formStatus = resolveStatus(formSources, forms, 'formId')
  const levelStatus = resolveStatus(levelSources, levels, 'levelId')
  const educationFormId = formStatus === 'single' ? forms[0]?.id ?? null : null
  const educationLevelId = levelStatus === 'single' ? levels[0]?.id ?? null : null
  const warnings = [
    ...statusWarnings(formSources, formStatus, forms, 'form'),
    ...statusWarnings(levelSources, levelStatus, levels, 'level')
  ]

  return {
    educationFormId,
    educationLevelId,
    formStatus,
    levelStatus,
    forms,
    levels,
    plans,
    warnings
  }
}
