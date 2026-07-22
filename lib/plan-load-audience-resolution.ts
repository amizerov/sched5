import sql from 'mssql'
import type { CommonSeriesPlanLoadInput } from './plan-flow-types'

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
 * Assigns one canonical composition to every PlanLoad of the series.
 *
 * The composition owns its NewStud groups and its many-to-many plan/subplan
 * links. PlanLoad links must not create per-subplan Audience copies: the
 * students of one load are calculated as an intersection at read time.
 */
export async function resolvePlanLoadAudienceAssignments(
  executor: QueryExecutor,
  input: {
    timetableId: number
    educPlanId: number
    planLoads: CommonSeriesPlanLoadInput[]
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
  if (sourceIds.length !== 1) {
    throw new Error('Для одной серии нужно выбрать один состав слушателей. Объедините нужные группы внутри состава.')
  }

  const audienceId = sourceIds[0]
  const sourceLoads = input.planLoads.filter((load) =>
    (load.sourceAudienceIds ?? []).some((id) => positiveId(id) === audienceId)
  )
  const payload = `<loads>${sourceLoads.map((load) => `
    <load nfirm="${escapeXmlAttribute(load.nfirm)}" subPlanId="${escapeXmlAttribute(load.subPlanId)}" />`
  ).join('')}</loads>`

  const result = await executor.request()
    .input('timetable_id', sql.Int, timetableId)
    .input('educ_plan_id', sql.Int, educPlanId)
    .input('audience_id', sql.Int, audienceId)
    .input('plan_loads_xml', sql.NVarChar(sql.MAX), payload)
    .query(`
      SET NOCOUNT ON;

      DECLARE @Incoming TABLE
      (
        nfirm INT NOT NULL,
        sub_plan_id INT NOT NULL,
        PRIMARY KEY (nfirm, sub_plan_id)
      );

      DECLARE @document XML = CONVERT(XML, @plan_loads_xml);
      INSERT INTO @Incoming (nfirm, sub_plan_id)
      SELECT DISTINCT
        CONVERT(INT, node.value('(@nfirm)[1]', 'nvarchar(20)')),
        CONVERT(INT, node.value('(@subPlanId)[1]', 'nvarchar(20)'))
      FROM @document.nodes('/loads/load') AS payload(node);

      SELECT
        audience.id AS audience_id,
        audience.[Name] AS audience_name,
        audience.is_active,
        audience.timetable_id,
        SUM(CASE WHEN planLink.audience_id IS NULL THEN 1 ELSE 0 END) AS missing_plan_links,
        SUM(CASE WHEN subplanLink.audience_id IS NULL THEN 1 ELSE 0 END) AS missing_subplan_links,
        (
          SELECT COUNT(*)
          FROM msu_sched.dbo.AudienceSubplan AS otherSubplan
          WHERE otherSubplan.audience_id = audience.id
            AND NOT EXISTS
            (
              SELECT 1
              FROM @Incoming AS selectedLoad
              WHERE selectedLoad.nfirm = otherSubplan.nfirm
                AND selectedLoad.sub_plan_id = otherSubplan.subplan_id
            )
            /*
             * Нулевой подплан — связь состава со всем учебным планом, а не
             * отдельная нагрузка дисциплины. Он допустим даже тогда, когда
             * выбранная дисциплина задана только в рабочих подпланах групп.
             */
            AND NOT EXISTS
            (
              SELECT 1
              FROM newstud.dbo.Sub_Plan AS planContextSubplan
              WHERE planContextSubplan.NFirm = otherSubplan.nfirm
                AND planContextSubplan.PrK_Sub_Plan = otherSubplan.subplan_id
                AND planContextSubplan.FK_Plan = @educ_plan_id
                AND planContextSubplan.Sub_Plan_Num = 0
                AND ISNULL(planContextSubplan.IsExt, 0) <> 55
            )
        ) AS extra_subplan_links
      FROM msu_sched.dbo.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
      CROSS JOIN @Incoming AS incoming
      LEFT JOIN msu_sched.dbo.AudiencePlan AS planLink
        ON planLink.audience_id = audience.id
       AND planLink.nfirm = incoming.nfirm
       AND planLink.plan_id = @educ_plan_id
      LEFT JOIN msu_sched.dbo.AudienceSubplan AS subplanLink
        ON subplanLink.audience_id = audience.id
       AND subplanLink.nfirm = incoming.nfirm
       AND subplanLink.subplan_id = incoming.sub_plan_id
      WHERE audience.id = @audience_id
        AND (audience.faculty_id IS NULL OR audience.faculty_id IN (SELECT nfirm FROM @Incoming))
      GROUP BY audience.id, audience.[Name], audience.is_active, audience.timetable_id;
    `)

  const row = result.recordset?.[0]
  if (!row || Number(row.is_active ?? 1) !== 1) {
    throw new Error('Выбранный состав не существует или неактивен.')
  }
  if (Number(row.timetable_id) !== timetableId) {
    throw new Error('Выбранный состав относится к другому расписанию.')
  }
  if (Number(row.missing_plan_links) > 0 || Number(row.missing_subplan_links) > 0) {
    throw new Error('Выбранный состав не связан со всеми планами и подпланами нагрузки серии.')
  }
  if (Number(row.extra_subplan_links) > 0) {
    throw new Error('Состав содержит группы подпланов, которые не входят в выбранные нагрузки серии.')
  }

  return input.planLoads.flatMap((load) => {
    const hasSource = (load.sourceAudienceIds ?? []).some((id) => positiveId(id) === audienceId)
    const resolvedAudienceId = hasSource ? audienceId : positiveId(load.audienceId)
    if (resolvedAudienceId == null && !load.preserveWithoutAudience) return []
    return [{
      ...load,
      audienceId: resolvedAudienceId,
      sourceAudienceIds: undefined
    }]
  })
}
