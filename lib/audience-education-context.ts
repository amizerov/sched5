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

  const planContext = new Map<string, {
    formId: number | null
    formName: string | null
    levelId: number | null
    levelName: string | null
  }>()

  for (const item of normalizedRows) {
    if (!item.nfirm || !item.planId) continue
    const key = `${item.nfirm}:${item.planId}`
    const current = planContext.get(key) ?? {
      formId: null,
      formName: null,
      levelId: null,
      levelName: null
    }

    if (item.formId) {
      if (current.formId && current.formId !== item.formId) current.formId = null
      else {
        current.formId = item.formId
        current.formName = trimmed(item.row.education_form_name)
      }
    }
    if (item.levelId) {
      if (current.levelId && current.levelId !== item.levelId) current.levelId = null
      else {
        current.levelId = item.levelId
        current.levelName = trimmed(item.row.education_level_name)
      }
    }

    planContext.set(key, current)
  }

  const seen = new Set<string>()
  const plans: AudienceEducationContextPlan[] = []

  for (const item of normalizedRows) {
    const { row, audienceId, nfirm, planId, sourceId, subplanId } = item
    if (!audienceId || !nfirm || !planId) continue

    const inherited = planContext.get(`${nfirm}:${planId}`)
    const formId = item.formId ?? inherited?.formId ?? null
    const levelId = item.levelId ?? inherited?.levelId ?? null
    const formName = trimmed(row.education_form_name) ?? inherited?.formName ?? null
    const levelName = trimmed(row.education_level_name) ?? inherited?.levelName ?? null
    const key = [
      row.source_type,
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
      sourceType: row.source_type,
      sourceId,
      audienceId,
      nfirm,
      planId,
      planName: trimmed(row.plan_name),
      subplanId,
      subplanName: trimmed(row.subplan_name),
      formId,
      formName,
      levelId,
      levelName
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
