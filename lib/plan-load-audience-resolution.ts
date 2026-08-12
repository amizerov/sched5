import sql from 'mssql'
import type { CommonSeriesPlanLoadInput } from './plan-flow-types'
import { validatePlanLoadAudienceAssignments } from './plan-load-validation'

type QueryExecutor = sql.ConnectionPool | sql.Transaction

function positiveId(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : null
}

function escapeXmlAttribute(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Validates every selected composition and assigns a representative
 * composition to the technical PlanLoad link. The complete many-to-many
 * selection is stored in x_Series_Audience; PlanLoad keeps one representative
 * audience_id because its existing unique key allows only one row per load.
 */
export async function resolvePlanLoadAudienceAssignments(
  executor: QueryExecutor,
  input: {
    timetableId: number
    educPlanId: number
    planLoads: CommonSeriesPlanLoadInput[]
    diagnosticId?: string
  }
): Promise<CommonSeriesPlanLoadInput[]> {
  const timetableId = positiveId(input.timetableId)
  const educPlanId = positiveId(input.educPlanId)
  if (!timetableId || !educPlanId || !input.planLoads.length) return input.planLoads

  const sourceIds = Array.from(new Set(
    input.planLoads.flatMap((load) => load.sourceAudienceIds ?? [])
      .map(positiveId)
      .filter((id): id is number => id != null)
  ))
  if (!sourceIds.length) return input.planLoads

  const audiencePayload = `<audiences>${sourceIds
    .map((audienceId) => `<audience id="${escapeXmlAttribute(audienceId)}" />`)
    .join('')}</audiences>`
  const result = await executor.request()
    .input('timetable_id', sql.Int, timetableId)
    .input('audience_ids_xml', sql.NVarChar(sql.MAX), audiencePayload)
    .query(`
      SET NOCOUNT ON;

      DECLARE @AudienceIds TABLE (id INT NOT NULL PRIMARY KEY);
      DECLARE @document XML = CONVERT(XML, @audience_ids_xml);

      INSERT INTO @AudienceIds (id)
      SELECT DISTINCT CONVERT(INT, node.value('(@id)[1]', 'nvarchar(20)'))
      FROM @document.nodes('/audiences/audience') AS payload(node);

      SELECT
        audience.id AS audience_id,
        audience.[Name] AS audience_name,
        audience.is_active,
        audience.timetable_id
      FROM @AudienceIds AS selected
      LEFT JOIN msu_sched.dbo.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
        ON audience.id = selected.id
      ORDER BY selected.id;
    `)

  const rows = result.recordset ?? []
  if (rows.length !== sourceIds.length || rows.some((row: any) => row.audience_id == null || Number(row.is_active ?? 1) !== 1)) {
    throw new Error('Один или несколько выбранных составов не существуют или неактивны.')
  }
  if (rows.some((row: any) => Number(row.timetable_id) !== timetableId)) {
    throw new Error('Один или несколько выбранных составов относятся к другому расписанию.')
  }

  const expandedAssignments = input.planLoads.flatMap((load) => {
    const loadAudienceIds = Array.from(new Set(
      (load.sourceAudienceIds ?? [])
        .map(positiveId)
        .filter((id): id is number => id != null)
    )).sort((left, right) => left - right)
    return loadAudienceIds.map((audienceId) => ({
      ...load,
      audienceId,
      sourceAudienceIds: undefined
    }))
  })
  const assignmentsError = await validatePlanLoadAudienceAssignments(executor, {
    educPlanId,
    planLoads: expandedAssignments,
    diagnosticId: input.diagnosticId
  })
  if (assignmentsError) throw new Error(assignmentsError)

  return input.planLoads.flatMap((load) => {
    const loadAudienceIds = Array.from(new Set(
      (load.sourceAudienceIds ?? [])
        .map(positiveId)
        .filter((id): id is number => id != null)
    )).sort((left, right) => left - right)
    const resolvedAudienceId = loadAudienceIds[0] ?? positiveId(load.audienceId)
    if (resolvedAudienceId == null && !load.preserveWithoutAudience) return []
    return [{
      ...load,
      audienceId: resolvedAudienceId,
      sourceAudienceIds: undefined
    }]
  })
}
