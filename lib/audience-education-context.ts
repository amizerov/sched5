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
  const pieces = [
    plan.planName ?? `план ID ${plan.planId}`,
    plan.subplanName ? `подплан ${plan.subplanName}` : plan.subplanId ? `подплан ID ${plan.subplanId}` : null
  ].filter(Boolean)
  return pieces.join(', ')
}

function statusWarnings(
  plans: AudienceEducationContextPlan[],
  status: AudienceEducationContextStatus,
  values: AudienceEducationContextValue[],
  kind: 'form' | 'level'
): string[] {
  if (plans.length === 0) {
    return ['Не удалось определить учебный контекст состава: нет связей с учебными планами, подпланами, группами или дочерними составами.']
  }

  const title = kind === 'form' ? 'форма обучения' : 'уровень образования'
  if (status === 'mixed') {
    return [`Состав смешанный: ${title} имеет несколько значений (${values.map((value) => value.name).join(', ')}). В кэше состава будет NULL.`]
  }
  if (status === 'unknown') {
    const unresolved = plans
      .filter((plan) => kind === 'form' ? !plan.formId : !plan.levelId)
      .slice(0, 5)
      .map(compactPlanLabel)
    return [
      `Не удалось однозначно определить ${title} по учебным планам. В кэше состава будет NULL.`,
      ...unresolved.map((label) => `Не распознан контекст: ${label}.`)
    ]
  }
  return []
}

export function buildDerivedAudienceEducationContext(rows: AudienceEducationContextRow[]): DerivedAudienceEducationContext {
  const seen = new Set<string>()
  const plans: AudienceEducationContextPlan[] = []

  for (const row of rows) {
    const sourceType = row.source_type
    const audienceId = positiveId(row.audience_id)
    const nfirm = positiveId(row.nfirm)
    const planId = positiveId(row.plan_id)
    if (!audienceId || !nfirm || !planId) continue

    const sourceId = positiveId(row.source_id)
    const subplanId = positiveId(row.subplan_id)
    const formId = positiveId(row.education_form_id)
    const levelId = positiveId(row.education_level_id)
    const key = [
      sourceType,
      sourceId ?? 0,
      audienceId,
      nfirm,
      planId,
      subplanId ?? 0,
      formId ?? 0,
      levelId ?? 0
    ].join(':')
    if (seen.has(key)) continue
    seen.add(key)

    plans.push({
      sourceType,
      sourceId,
      audienceId,
      nfirm,
      planId,
      planName: trimmed(row.plan_name),
      subplanId,
      subplanName: trimmed(row.subplan_name),
      formId,
      formName: trimmed(row.education_form_name),
      levelId,
      levelName: trimmed(row.education_level_name)
    })
  }

  const forms = uniqueValues(plans, 'formId', 'formName')
  const levels = uniqueValues(plans, 'levelId', 'levelName')
  const formStatus = resolveStatus(plans, forms, 'formId')
  const levelStatus = resolveStatus(plans, levels, 'levelId')
  const educationFormId = formStatus === 'single' ? forms[0]?.id ?? null : null
  const educationLevelId = levelStatus === 'single' ? levels[0]?.id ?? null : null
  const warnings = [
    ...statusWarnings(plans, formStatus, forms, 'form'),
    ...statusWarnings(plans, levelStatus, levels, 'level')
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
