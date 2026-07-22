import sql from 'mssql'
import { classifyPlanLoadResolution, getPlanLoadCreationError } from './plan-load-resolution'
export { selectPlanLoadsRequiringValidation } from './plan-load-validation-selection'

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
    if (identities.has(identity)) return 'В составе серии одна плановая нагрузка указана несколько раз.'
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
      return `Период действия компоненты ${componentId} не соответствует серии.`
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
  input: { educPlanId: number; planLoads: PlanLoadValidationInput[] }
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
      audienceId="${escapeXmlAttribute(nullableId(load.audienceId))}"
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
        year_enter INT NOT NULL,
        audience_id INT NOT NULL
      );

      DECLARE @document XML = CONVERT(XML, @plan_loads_xml);
      INSERT INTO @Incoming (row_number, nfirm, sub_plan_id, comp_term_id, year_enter, audience_id)
      SELECT
        CONVERT(INT, node.value('(@rowNumber)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@nfirm)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@subPlanId)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@compTermId)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@yearEnter)[1]', 'NVARCHAR(20)')),
        CONVERT(INT, node.value('(@audienceId)[1]', 'NVARCHAR(20)'))
      FROM @document.nodes('/loads/load') AS payload(node);

      ;WITH LastStatus AS
      (
        SELECT
          incoming.row_number,
          statusRow.NFirm,
          statusRow.FK_Entrant,
          statusRow.FK_Status_Type,
          ROW_NUMBER() OVER
          (
            PARTITION BY incoming.row_number, statusRow.NFirm, statusRow.FK_Entrant
            ORDER BY statusRow.Status_Date DESC, statusRow.PrK_Status DESC
          ) AS rn
        FROM @Incoming AS incoming
        INNER JOIN newstud.dbo.Status AS statusRow
          ON statusRow.NFirm = incoming.nfirm
      ),
      TargetStudents AS
      (
        SELECT DISTINCT incoming.row_number, entrant.PrK_Entrant AS student_id
        FROM @Incoming AS incoming
        INNER JOIN newstud.dbo.Sub_Plan AS subPlan
          ON subPlan.NFirm = incoming.nfirm
         AND subPlan.PrK_Sub_Plan = incoming.sub_plan_id
         AND subPlan.FK_Plan = @educ_plan_id
         AND ISNULL(subPlan.IsExt, 0) <> 55
        INNER JOIN newstud.dbo.Plan_Year_Enter AS planYear
          ON planYear.NFirm = incoming.nfirm
         AND planYear.FK_Plan = @educ_plan_id
         AND planYear.Year_Enter = incoming.year_enter
        INNER JOIN newstud.dbo.Group_Stud AS studentGroup
          ON studentGroup.NFirm = planYear.NFirm
         AND studentGroup.FK_Plan_Year = planYear.PrK_Plan_Year
        INNER JOIN newstud.dbo.Entrant AS entrant
          ON entrant.NFirm = studentGroup.NFirm
         AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
         AND entrant.Owner_Group = studentGroup.Owner
        INNER JOIN LastStatus AS activeStatus
          ON activeStatus.row_number = incoming.row_number
         AND activeStatus.NFirm = entrant.NFirm
         AND activeStatus.FK_Entrant = entrant.PrK_Entrant
         AND activeStatus.rn = 1
         AND activeStatus.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
        WHERE subPlan.Sub_Plan_Num = 0
           OR studentGroup.FK_Sub_Plan = incoming.sub_plan_id
           OR EXISTS
           (
             SELECT 1
             FROM newstud.dbo.Entrant_Subplan AS entrantSubPlan
             WHERE entrantSubPlan.Nfirm = incoming.nfirm
               AND entrantSubPlan.FK_Entrant = entrant.PrK_Entrant
               AND entrantSubPlan.FK_Sub_Plan = incoming.sub_plan_id
           )
      ),
      AudienceStudents AS
      (
        SELECT DISTINCT incoming.row_number, member.student_id
        FROM @Incoming AS incoming
        INNER JOIN msu_sched.dbo.AudienceMember AS member
          ON member.audience_id = incoming.audience_id
         AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
         AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

        UNION

        SELECT DISTINCT incoming.row_number, childMember.student_id
        FROM @Incoming AS incoming
        INNER JOIN msu_sched.dbo.AudiencePart AS part
          ON part.parent_audience_id = incoming.audience_id
        INNER JOIN msu_sched.dbo.AudienceMember AS childMember
          ON childMember.audience_id = part.child_audience_id
         AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
         AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
      )
      SELECT
        incoming.row_number,
        incoming.comp_term_id,
        incoming.audience_id,
        audience.[Name] AS audience_name,
        audience.is_active,
        CASE WHEN EXISTS
        (
          SELECT 1
          FROM msu_sched.dbo.AudiencePlan AS planLink
          WHERE planLink.audience_id = incoming.audience_id
            AND planLink.nfirm = incoming.nfirm
            AND planLink.plan_id = @educ_plan_id
        ) THEN 1 ELSE 0 END AS has_plan_link,
        CASE WHEN EXISTS
        (
          SELECT 1
          FROM msu_sched.dbo.AudienceSubplan AS subplanLink
          WHERE subplanLink.audience_id = incoming.audience_id
            AND subplanLink.nfirm = incoming.nfirm
            AND subplanLink.subplan_id = incoming.sub_plan_id
        ) THEN 1 ELSE 0 END AS has_subplan_link,
        (SELECT COUNT(*) FROM TargetStudents AS target WHERE target.row_number = incoming.row_number) AS target_count,
        (SELECT COUNT(*) FROM AudienceStudents AS member WHERE member.row_number = incoming.row_number) AS audience_count,
        (
          SELECT COUNT(*)
          FROM AudienceStudents AS member
          INNER JOIN TargetStudents AS target
            ON target.row_number = incoming.row_number
           AND target.student_id = member.student_id
          WHERE member.row_number = incoming.row_number
        ) AS intersection_count,
        (
          SELECT COUNT(*)
          FROM msu_sched.dbo.AudienceSubplan AS subplanLink
          WHERE subplanLink.audience_id = incoming.audience_id
            AND subplanLink.nfirm = incoming.nfirm
            AND NOT EXISTS
            (
              SELECT 1
              FROM @Incoming AS allowedLoad
              WHERE allowedLoad.audience_id = incoming.audience_id
                AND allowedLoad.nfirm = subplanLink.nfirm
                AND allowedLoad.sub_plan_id = subplanLink.subplan_id
            )
            /* Нулевой подплан хранит контекст всего плана и не обязан иметь нагрузку дисциплины. */
            AND NOT EXISTS
            (
              SELECT 1
              FROM newstud.dbo.Sub_Plan AS planContextSubplan
              WHERE planContextSubplan.NFirm = subplanLink.nfirm
                AND planContextSubplan.PrK_Sub_Plan = subplanLink.subplan_id
                AND planContextSubplan.FK_Plan = @educ_plan_id
                AND planContextSubplan.Sub_Plan_Num = 0
                AND ISNULL(planContextSubplan.IsExt, 0) <> 55
            )
        ) AS extra_subplan_count,
        (
          SELECT COUNT(*)
          FROM AudienceStudents AS member
          WHERE member.row_number = incoming.row_number
            AND NOT EXISTS
            (
              SELECT 1
              FROM TargetStudents AS target
              INNER JOIN @Incoming AS targetLoad
                ON targetLoad.row_number = target.row_number
               AND targetLoad.audience_id = incoming.audience_id
              WHERE target.student_id = member.student_id
            )
        ) AS invalid_count,
        STUFF
        (
          (
            SELECT N',' + CONVERT(NVARCHAR(20), member.student_id)
            FROM AudienceStudents AS member
            WHERE member.row_number = incoming.row_number
              AND NOT EXISTS
              (
                SELECT 1
                FROM TargetStudents AS target
                INNER JOIN @Incoming AS targetLoad
                  ON targetLoad.row_number = target.row_number
                 AND targetLoad.audience_id = incoming.audience_id
                WHERE target.student_id = member.student_id
              )
            ORDER BY member.student_id
            FOR XML PATH(''), TYPE
          ).value('.', 'nvarchar(max)'),
          1, 1, N''
        ) AS invalid_student_ids
      FROM @Incoming AS incoming
      LEFT JOIN msu_sched.dbo.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
        ON audience.id = incoming.audience_id
      ORDER BY incoming.row_number;
    `)

  for (const row of result.recordset ?? []) {
    const compTermId = Number(row.comp_term_id)
    const audienceName = String(row.audience_name ?? `#${row.audience_id}`).trim()
    if (row.audience_name == null || Number(row.is_active ?? 1) !== 1) {
      return `Состав «${audienceName}» для компоненты ${compTermId} не существует или неактивен.`
    }
    if (Number(row.has_plan_link) !== 1 || Number(row.has_subplan_link) !== 1) {
      return `Состав «${audienceName}» не связан с планом или подпланом компоненты ${compTermId}.`
    }
    if (Number(row.audience_count) <= 0) {
      return `В составе «${audienceName}» для компоненты ${compTermId} нет участников.`
    }
    if (Number(row.target_count) <= 0) {
      return `Для компоненты ${compTermId} не найдены активные целевые студенты.`
    }
    if (Number(row.intersection_count) <= 0) {
      return `В составе «${audienceName}» нет слушателей подплана компоненты ${compTermId}.`
    }
    if (Number(row.invalid_count) > 0 && Number(row.extra_subplan_count) === 0) {
      if (process.env.NODE_ENV !== 'production') {
        console.error('[plan-load-audience-validation] invalid students', {
          compTermId,
          audienceId: Number(row.audience_id),
          invalidStudentIds: String(row.invalid_student_ids ?? '').split(',').filter(Boolean).map(Number)
        })
      }
      return `Состав «${audienceName}» содержит ${Number(row.invalid_count)} участник(а/ов), не относящихся к подпланам этой серии.`
    }
  }

  return null
}
