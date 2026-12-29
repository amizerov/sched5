import { readFileSync } from 'fs'
import path from 'path'
import sql from 'mssql'
import { classifyPlanLoadResolution, getPlanLoadCreationError } from './plan-load-resolution'
export { selectPlanLoadsRequiringValidation } from './plan-load-validation-selection'

const audienceAssignmentsSqlPath = path.join(
  process.cwd(),
  'sql',
  'validate_plan_load_audience_assignments.sql'
)
const productionAudienceAssignmentsSql = process.env.NODE_ENV === 'production'
  ? readFileSync(audienceAssignmentsSqlPath, 'utf8')
  : null

function getAudienceAssignmentsSql(): string {
  const sqlFile = productionAudienceAssignmentsSql
    ?? readFileSync(audienceAssignmentsSqlPath, 'utf8')
  const queryMarker = '-- APP_QUERY_BEGIN'
  const markerIndex = sqlFile.indexOf(queryMarker)
  if (markerIndex < 0) {
    throw new Error(`В ${path.basename(audienceAssignmentsSqlPath)} отсутствует маркер ${queryMarker}`)
  }
  return sqlFile.slice(markerIndex + queryMarker.length).trim()
}

export type PlanLoadValidationInput = {
  nfirm: number
  subPlanId: number
  compTermId: number
  codOrderId?: number | null
  subjectId: number
  classTypeId: number
  yearEnter: number
  numTerm: number
  hoursPerWeek: number
  weeksCount: number
  specialTreatmentId?: number | null
  audienceId?: number | null
}

type QueryExecutor = sql.ConnectionPool | sql.Transaction

function finiteNumber(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function sameNumber(left: unknown, right: unknown): boolean {
  const leftNumber = finiteNumber(left)
  const rightNumber = finiteNumber(right)
  return leftNumber != null && rightNumber != null && Math.abs(leftNumber - rightNumber) < 0.0001
}

function nullableId(value: unknown): number | null {
  const parsed = finiteNumber(value)
  return parsed != null && parsed > 0 ? Math.trunc(parsed) : null
}

function escapeXmlAttribute(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function planLoadIdentity(load: Pick<PlanLoadValidationInput, 'nfirm' | 'compTermId' | 'classTypeId'>): string {
  return `${Number(load.nfirm)}:${Number(load.compTermId)}:${Number(load.classTypeId)}`
}

/**
 * Reloads and validates every supplied load in one SQL batch. The caller should
 * pass its active transaction so validation and link mutation are atomic.
 */
export async function validatePlanLoadsForScheduling(
  executor: QueryExecutor,
  input: { educPlanId: number; planLoads: PlanLoadValidationInput[] }
): Promise<string | null> {
  if (!input.planLoads.length) return null

  const educPlanId = nullableId(input.educPlanId)
  if (!educPlanId) return 'Не удалось проверить плановые нагрузки: не указан учебный план.'

  const identities = new Set<string>()
  for (const load of input.planLoads) {
    const requiredPositive = [
      load.nfirm, load.subPlanId, load.compTermId, load.subjectId,
      load.classTypeId, load.yearEnter, load.numTerm, load.hoursPerWeek, load.weeksCount
    ]
    if (requiredPositive.some((value) => finiteNumber(value) == null || Number(value) <= 0)) {
      return 'Одна из плановых нагрузок заполнена не полностью.'
    }
    const identity = planLoadIdentity(load)
    if (identities.has(identity)) return 'В составе занятия одна плановая нагрузка указана несколько раз.'
    identities.add(identity)
  }

  const payload = `<loads>${input.planLoads.map((load, rowNumber) => `
    <load
      rowNumber="${rowNumber}"
      nfirm="${escapeXmlAttribute(load.nfirm)}"
      subPlanId="${escapeXmlAttribute(load.subPlanId)}"
      compTermId="${escapeXmlAttribute(load.compTermId)}"
      codOrderId="${escapeXmlAttribute(nullableId(load.codOrderId))}"
      subjectId="${escapeXmlAttribute(load.subjectId)}"
      classTypeId="${escapeXmlAttribute(load.classTypeId)}"
      yearEnter="${escapeXmlAttribute(load.yearEnter)}"
      numTerm="${escapeXmlAttribute(load.numTerm)}"
      hoursPerWeek="${escapeXmlAttribute(load.hoursPerWeek)}"
      weeksCount="${escapeXmlAttribute(load.weeksCount)}"
      checkSpecialTreatment="${Object.prototype.hasOwnProperty.call(load, 'specialTreatmentId') ? 1 : 0}"
      specialTreatmentId="${escapeXmlAttribute(nullableId(load.specialTreatmentId))}"
    />`).join('')}</loads>`

  const result = await executor.request()
    .input('educ_plan_id', sql.Int, educPlanId)
    .input('plan_loads_xml', sql.NVarChar(sql.MAX), payload)
    .query(`
      SET NOCOUNT ON;

      DECLARE @Incoming TABLE
      (
        row_number INT NOT NULL PRIMARY KEY,
        nfirm INT NOT NULL,
        sub_plan_id INT NOT NULL,
        comp_term_id INT NOT NULL,
        cod_order_id INT NULL,
        subject_id INT NOT NULL,
        class_type_id INT NOT NULL,
        year_enter INT NOT NULL,
        num_term INT NOT NULL,
        hours_per_week DECIMAL(10, 2) NOT NULL,
        weeks_count INT NOT NULL,
        check_special_treatment BIT NOT NULL,
        special_treatment_id INT NULL
      );

      DECLARE @document XML = CONVERT(XML, @plan_loads_xml);

      INSERT INTO @Incoming
      (
        row_number, nfirm, sub_plan_id, comp_term_id, cod_order_id,
        subject_id, class_type_id, year_enter, num_term,
        hours_per_week, weeks_count, check_special_treatment, special_treatment_id
      )
      SELECT
        CONVERT(INT, node.value('(@rowNumber)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@nfirm)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@subPlanId)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@compTermId)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, NULLIF(node.value('(@codOrderId)[1]', 'NVARCHAR(20)'), N'')),
        CONVERT(INT, node.value('(@subjectId)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@classTypeId)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@yearEnter)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@numTerm)[1]', 'NVARCHAR(20)')),
        CONVERT(DECIMAL(10, 2), node.value('(@hoursPerWeek)[1]', 'NVARCHAR(30)')),
        CONVERT(INT, node.value('(@weeksCount)[1]', 'NVARCHAR(20)')),
        CONVERT(BIT, node.value('(@checkSpecialTreatment)[1]', 'NVARCHAR(5)')),
        CONVERT(INT, NULLIF(node.value('(@specialTreatmentId)[1]', 'NVARCHAR(20)'), N''))
      FROM @document.nodes('/loads/load') AS payload(node);

      SELECT
        incoming.*,
        ct.PrK_Comp_Term AS actual_comp_term_id,
        ct.FK_Sub_Plan AS actual_sub_plan_id,
        ct.CodOrderID AS actual_cod_order_id,
        ct.Num_Term AS actual_num_term,
        ct.Beg_Act AS actual_beg_act,
        ct.End_Act AS actual_end_act,
        ct.Quan_Week AS actual_weeks_count,
        ct.Substitute AS actual_substitute,
        ct.Fk_Spec_Treat AS actual_special_treatment_id,
        CASE incoming.class_type_id
          WHEN 1 THEN ct.Lect_Load
          WHEN 2 THEN ct.Sem_Load
          WHEN 3 THEN ct.Lab_Load
          WHEN 4 THEN ct.Pract_Load
          ELSE NULL
        END AS actual_hours_per_week,
        sp.PrK_Sub_Plan AS actual_plan_sub_plan_id,
        sp.FK_Plan AS actual_sub_plan_plan_id,
        sp.IsExt AS actual_sub_plan_is_ext,
        sno.PrK_Subject_Order AS actual_subject_order_id,
        sno.FK_Plan AS actual_subject_plan_id,
        sno.FK_Subject_Name AS actual_subject_id,
        sno.Subst AS actual_subject_order_subst,
        sno.Sup_Property AS actual_sup_property
      FROM @Incoming AS incoming
      LEFT JOIN dbo.Comp_Term AS ct
        ON ct.NFirm = incoming.nfirm
       AND ct.PrK_Comp_Term = incoming.comp_term_id
      LEFT JOIN dbo.Sub_Plan AS sp
        ON sp.NFirm = incoming.nfirm
       AND sp.PrK_Sub_Plan = incoming.sub_plan_id
      LEFT JOIN dbo.Subject_Name_Order AS sno
        ON sno.NFirm = ct.NFirm
       AND sno.PrK_Subject_Order = ct.CodOrderID
      ORDER BY incoming.row_number;
    `)

  const rows = result.recordset ?? []
  if (rows.length !== input.planLoads.length) {
    return 'Не удалось проверить все плановые нагрузки.'
  }

  for (const row of rows) {
    const componentId = Number(row.comp_term_id)
    if (row.actual_comp_term_id == null) return `Компонента ${componentId} больше не существует в учебном плане.`
    if (Number(row.actual_sub_plan_id) !== Number(row.sub_plan_id)
      || row.actual_plan_sub_plan_id == null
      || Number(row.actual_sub_plan_plan_id) !== educPlanId
      || Number(row.actual_subject_plan_id) !== educPlanId
      || Number(row.actual_sub_plan_is_ext ?? 0) === 55) {
      return `Компонента ${componentId} не принадлежит выбранным плану и подплану.`
    }
    if (row.cod_order_id != null && Number(row.actual_cod_order_id) !== Number(row.cod_order_id)) {
      return `Строка учебного плана для компоненты ${componentId} изменилась. Обновите страницу.`
    }
    if (Number(row.actual_subject_id) !== Number(row.subject_id)) {
      return `Дисциплина компоненты ${componentId} изменилась. Обновите страницу.`
    }
    if (Number(row.actual_num_term) !== Number(row.num_term)
      || Number(row.actual_beg_act) > Number(row.year_enter)
      || (Number(row.actual_end_act) !== 0 && Number(row.actual_end_act) < Number(row.year_enter))) {
      return `Период действия компоненты ${componentId} не соответствует занятию.`
    }
    if (!sameNumber(row.actual_hours_per_week, row.hours_per_week)
      || Number(row.actual_weeks_count ?? 0) !== Number(row.weeks_count)) {
      return `Вид занятия, часы или недели компоненты ${componentId} изменились. Обновите страницу.`
    }
    if (Boolean(row.check_special_treatment)
      && nullableId(row.actual_special_treatment_id) !== nullableId(row.special_treatment_id)) {
      return `Параметры компоненты ${componentId} изменились. Обновите страницу.`
    }

    const creationError = getPlanLoadCreationError(classifyPlanLoadResolution({
      substitute: row.actual_substitute == null ? null : Number(row.actual_substitute),
      specialTreatmentId: row.actual_special_treatment_id == null ? null : Number(row.actual_special_treatment_id),
      subjectOrderSubst: row.actual_subject_order_subst == null ? null : Number(row.actual_subject_order_subst),
      supProperty: row.actual_sup_property == null ? null : Number(row.actual_sup_property),
      subjectId: row.actual_subject_id == null ? null : Number(row.actual_subject_id)
    }))
    if (creationError) return `${creationError} (компонента ${componentId}).`
  }

  return null
}

/**
 * Checks all explicit PlanLoad -> Audience assignments in one SQL batch.
 * One canonical audience may cover several PlanLoads/subplans. Every load uses
 * the intersection between that audience and its own target students. Null
 * assignments remain uncovered and are handled by the caller/UI.
 */
export async function validatePlanLoadAudienceAssignments(
  executor: QueryExecutor,
  input: { educPlanId: number; planLoads: PlanLoadValidationInput[]; diagnosticId?: string }
): Promise<string | null> {
  const assignedLoads = input.planLoads.filter((load) => nullableId(load.audienceId) != null)
  if (!assignedLoads.length) return null

  const educPlanId = nullableId(input.educPlanId)
  if (!educPlanId) return 'Не удалось проверить составы слушателей: не указан учебный план.'

  const payload = `<loads>${assignedLoads.map((load, rowNumber) => `
    <load
      rowNumber="${rowNumber}"
      nfirm="${escapeXmlAttribute(load.nfirm)}"
      subPlanId="${escapeXmlAttribute(load.subPlanId)}"
      compTermId="${escapeXmlAttribute(load.compTermId)}"
      yearEnter="${escapeXmlAttribute(load.yearEnter)}"
      numTerm="${escapeXmlAttribute(load.numTerm)}"
      audienceId="${escapeXmlAttribute(nullableId(load.audienceId))}"
    />`).join('')}</loads>`

  const queryStartedAt = Date.now()
  const queryLog = {
    diagnosticId: input.diagnosticId ?? null,
    sqlFile: path.basename(audienceAssignmentsSqlPath),
    educPlanId,
    assignedLoadCount: assignedLoads.length,
    assignments: assignedLoads.map((load, rowNumber) => ({
      rowNumber,
      nfirm: Number(load.nfirm),
      subPlanId: Number(load.subPlanId),
      compTermId: Number(load.compTermId),
      yearEnter: Number(load.yearEnter),
      numTerm: Number(load.numTerm),
      audienceId: nullableId(load.audienceId)
    }))
  }
  console.info('[series-save:sql] start validatePlanLoadAudienceAssignments', queryLog)

  let result: sql.IResult<any>
  try {
    result = await executor.request()
      .input('educ_plan_id', sql.Int, educPlanId)
      .input('plan_loads_xml', sql.NVarChar(sql.MAX), payload)
      .query(getAudienceAssignmentsSql())
  } catch (error) {
    console.error('[series-save:sql] error validatePlanLoadAudienceAssignments', {
      diagnosticId: queryLog.diagnosticId,
      sqlFile: queryLog.sqlFile,
      elapsedMs: Date.now() - queryStartedAt,
      errorName: error instanceof Error ? error.name : null,
      errorMessage: error instanceof Error ? error.message : String(error)
    })
    throw error
  }

  console.info('[series-save:sql] finish validatePlanLoadAudienceAssignments', {
    diagnosticId: queryLog.diagnosticId,
    sqlFile: queryLog.sqlFile,
    elapsedMs: Date.now() - queryStartedAt,
    rowCount: result.recordset?.length ?? 0
  })

  for (const row of result.recordset ?? []) {
    const compTermId = Number(row.comp_term_id)
    const audienceName = String(row.audience_name ?? `#${row.audience_id}`).trim()
    if (row.audience_name == null || Number(row.is_active ?? 1) !== 1) {
      return `Состав «${audienceName}» для компоненты ${compTermId} не существует или неактивен.`
    }
    if (row.audience_type === 'subgroup' && Number(row.has_valid_subgroup_parent) !== 1) {
      return `У подгруппы «${audienceName}» нет активной родительской группы в этом расписании.`
    }
    if (Number(row.has_plan_link) !== 1 || Number(row.has_subplan_link) !== 1) {
      return `Состав «${audienceName}» не связан с планом или подпланом компоненты ${compTermId}.`
    }
    if (
      Number(row.audience_year_enter) !== Number(assignedLoads[Number(row.row_number)]?.yearEnter)
      || Number(row.audience_num_term) !== Number(assignedLoads[Number(row.row_number)]?.numTerm)
    ) {
      return `Состав «${audienceName}» не соответствует году набора или семестру компоненты ${compTermId}.`
    }
    const isEmptyAudience = Number(row.audience_count) <= 0
    const isEmptyPlannedGroup = row.audience_type === 'group' && isEmptyAudience
    const isEmptyPlannedSubgroup = row.audience_type === 'subgroup'
      && isEmptyAudience
      && Number(row.expected_count) > 0
    const isEmptyPlannedStream = row.audience_type === 'stream'
      && isEmptyAudience
      && Number(row.has_group_parts) === 1
    if (isEmptyAudience && row.audience_type === 'stream' && Number(row.has_group_parts) !== 1) {
      return `В поток «${audienceName}» не добавлены группы.`
    }
    if (isEmptyAudience && !isEmptyPlannedGroup && !isEmptyPlannedSubgroup && !isEmptyPlannedStream) {
      return `В составе «${audienceName}» для компоненты ${compTermId} нет участников.`
    }
    if (isEmptyPlannedGroup || isEmptyPlannedSubgroup || isEmptyPlannedStream) continue
    if (Number(row.target_count) <= 0) {
      return `Для компоненты ${compTermId} не найдены активные целевые студенты.`
    }
    if (Number(row.intersection_count) <= 0) {
      return `В составе «${audienceName}» нет слушателей подплана компоненты ${compTermId}.`
    }
    if (Number(row.invalid_count) > 0) {
      if (process.env.NODE_ENV !== 'production') {
        console.error('[plan-load-audience-validation] invalid students', {
          compTermId,
          audienceId: Number(row.audience_id),
          invalidStudentIds: String(row.invalid_student_ids ?? '').split(',').filter(Boolean).map(Number)
        })
      }
      return `Состав «${audienceName}» содержит ${Number(row.invalid_count)} участник(а/ов), не относящихся к подпланам этого занятия.`
    }
  }

  return null
}
