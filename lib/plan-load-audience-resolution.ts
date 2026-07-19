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
 * Resolves a user-selected series composition into explicit per-PlanLoad
 * audiences in one SQL batch. Each generated audience contains exactly the
 * intersection between the selected composition and that PlanLoad's targets.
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

  const loadsWithSources = input.planLoads.filter((load) => (load.sourceAudienceIds ?? []).some((id) => positiveId(id)))
  if (!loadsWithSources.length) return input.planLoads

  const payload = `<loads>${input.planLoads.map((load, rowNumber) => `
    <load rowNumber="${rowNumber}"
      nfirm="${escapeXmlAttribute(load.nfirm)}"
      subPlanId="${escapeXmlAttribute(load.subPlanId)}"
      compTermId="${escapeXmlAttribute(load.compTermId)}"
      subjectId="${escapeXmlAttribute(load.subjectId)}"
      classTypeId="${escapeXmlAttribute(load.classTypeId)}"
      yearEnter="${escapeXmlAttribute(load.yearEnter)}"
      numTerm="${escapeXmlAttribute(load.numTerm)}"
      preserve="${load.preserveWithoutAudience ? 1 : 0}"
      explicitAudienceId="${escapeXmlAttribute(positiveId(load.audienceId))}">
      ${(load.sourceAudienceIds ?? []).map((audienceId) => positiveId(audienceId)).filter(Boolean).map((audienceId) => (
        `<source audienceId="${audienceId}" />`
      )).join('')}
    </load>`).join('')}</loads>`

  const result = await executor.request()
    .input('timetable_id', sql.Int, timetableId)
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
        subject_id INT NOT NULL,
        class_type_id INT NOT NULL,
        year_enter INT NOT NULL,
        num_term INT NOT NULL,
        preserve_without_audience BIT NOT NULL,
        explicit_audience_id INT NULL
      );
      DECLARE @Sources TABLE
      (
        row_number INT NOT NULL,
        audience_id INT NOT NULL,
        PRIMARY KEY (row_number, audience_id)
      );

      DECLARE @document XML = CONVERT(XML, @plan_loads_xml);
      INSERT INTO @Incoming
      (
        row_number, nfirm, sub_plan_id, comp_term_id, subject_id, class_type_id,
        year_enter, num_term, preserve_without_audience, explicit_audience_id
      )
      SELECT
        CONVERT(INT, node.value('(@rowNumber)[1]', 'nvarchar(20)')),
        CONVERT(INT, node.value('(@nfirm)[1]', 'nvarchar(20)')),
        CONVERT(INT, node.value('(@subPlanId)[1]', 'nvarchar(20)')),
        CONVERT(INT, node.value('(@compTermId)[1]', 'nvarchar(20)')),
        CONVERT(INT, node.value('(@subjectId)[1]', 'nvarchar(20)')),
        CONVERT(INT, node.value('(@classTypeId)[1]', 'nvarchar(20)')),
        CONVERT(INT, node.value('(@yearEnter)[1]', 'nvarchar(20)')),
        CONVERT(INT, node.value('(@numTerm)[1]', 'nvarchar(20)')),
        CONVERT(BIT, node.value('(@preserve)[1]', 'nvarchar(1)')),
        CASE
          WHEN node.value('(@explicitAudienceId)[1]', 'nvarchar(20)') = N'' THEN NULL
          ELSE CONVERT(INT, node.value('(@explicitAudienceId)[1]', 'nvarchar(20)'))
        END
      FROM @document.nodes('/loads/load') AS payload(node);

      INSERT INTO @Sources (row_number, audience_id)
      SELECT
        CONVERT(INT, loadNode.value('(@rowNumber)[1]', 'nvarchar(20)')),
        CONVERT(INT, sourceNode.value('(@audienceId)[1]', 'nvarchar(20)'))
      FROM @document.nodes('/loads/load') AS loads(loadNode)
      CROSS APPLY loadNode.nodes('source') AS sources(sourceNode);

      IF EXISTS
      (
        SELECT 1
        FROM @Sources AS source
        INNER JOIN @Incoming AS incoming ON incoming.row_number = source.row_number
        LEFT JOIN msu_sched.dbo.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
          ON audience.id = source.audience_id
         AND ISNULL(audience.is_active, 1) = 1
         AND (audience.faculty_id = incoming.nfirm OR audience.faculty_id IS NULL)
         AND (audience.timetable_id = @timetable_id OR audience.timetable_id IS NULL)
        WHERE audience.id IS NULL
      )
      BEGIN
        RAISERROR(N'Один из выбранных составов не существует или неактивен.', 16, 1);
        RETURN;
      END;

      ;WITH LatestStatus AS
      (
        SELECT
          statusRow.NFirm,
          statusRow.FK_Entrant,
          statusRow.FK_Status_Type,
          ROW_NUMBER() OVER
          (
            PARTITION BY statusRow.NFirm, statusRow.FK_Entrant
            ORDER BY statusRow.Status_Date DESC, statusRow.PrK_Status DESC
          ) AS rn
        FROM newstud.dbo.Status AS statusRow
        WHERE EXISTS (SELECT 1 FROM @Incoming AS incoming WHERE incoming.nfirm = statusRow.NFirm)
      )
      SELECT DISTINCT incoming.row_number, entrant.PrK_Entrant AS student_id
      INTO #TargetStudents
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
      INNER JOIN LatestStatus AS activeStatus
        ON activeStatus.NFirm = entrant.NFirm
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
         );

      SELECT DISTINCT source.row_number, member.student_id
      INTO #SourceStudents
      FROM @Sources AS source
      INNER JOIN msu_sched.dbo.AudienceMember AS member
        ON member.audience_id = source.audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())
      UNION
      SELECT DISTINCT source.row_number, member.student_id
      FROM @Sources AS source
      INNER JOIN msu_sched.dbo.AudiencePart AS part ON part.parent_audience_id = source.audience_id
      INNER JOIN msu_sched.dbo.AudienceMember AS member
        ON member.audience_id = part.child_audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME());

      IF EXISTS
      (
        SELECT 1 FROM @Sources AS source
        WHERE NOT EXISTS (SELECT 1 FROM #SourceStudents AS member WHERE member.row_number = source.row_number)
      )
      BEGIN
        RAISERROR(N'В выбранном составе нет участников.', 16, 1);
        RETURN;
      END;

      SELECT source.row_number, source.student_id
      INTO #Intersection
      FROM #SourceStudents AS source
      INNER JOIN #TargetStudents AS target
        ON target.row_number = source.row_number
       AND target.student_id = source.student_id;

      SELECT
        incoming.row_number,
        N'pls:' + CONVERT(nvarchar(10), incoming.nfirm) + N':'
          + CONVERT(nvarchar(20), @timetable_id) + N':'
          + CONVERT(nvarchar(20), incoming.comp_term_id) + N':'
          + CONVERT(nvarchar(10), incoming.class_type_id) + N':'
          + LEFT(CONVERT(varchar(64), HASHBYTES('SHA2_256', ISNULL(studentSet.student_key, N'')), 2), 32) AS audience_code,
        studentSet.student_count
      INTO #Projection
      FROM @Incoming AS incoming
      CROSS APPLY
      (
        SELECT
          COUNT(*) AS student_count,
          STUFF
          (
            (
              SELECT N',' + CONVERT(nvarchar(20), member.student_id)
              FROM #Intersection AS member
              WHERE member.row_number = incoming.row_number
              ORDER BY member.student_id
              FOR XML PATH(''), TYPE
            ).value('.', 'nvarchar(max)'),
            1, 1, N''
          ) AS student_key
        FROM #Intersection AS countedMember
        WHERE countedMember.row_number = incoming.row_number
      ) AS studentSet
      WHERE EXISTS (SELECT 1 FROM @Sources AS source WHERE source.row_number = incoming.row_number)
        AND studentSet.student_count > 0;

      INSERT INTO msu_sched.dbo.Audience
      (
        [Name], [ShortName], [Code], [AudienceType], faculty_id, expected_count,
        scope_type, timetable_id, educplan_id, subplan_id, subject_id, num_term,
        year_enter, source_system, external_id, is_active, [Comment]
      )
      SELECT
        COALESCE(sourceNames.source_name, N'Состав') + N' · пп ' + CONVERT(nvarchar(20), incoming.sub_plan_id),
        COALESCE(sourceNames.source_name, N'Состав'),
        projection.audience_code,
        N'virtual', incoming.nfirm, projection.student_count,
        N'timetable', @timetable_id, @educ_plan_id, incoming.sub_plan_id,
        incoming.subject_id, incoming.num_term, incoming.year_enter,
        N'plan_load_split', CONVERT(nvarchar(20), incoming.comp_term_id), 1,
        N'Автоматическая проекция общего состава серии на целевых студентов плановой нагрузки.'
      FROM #Projection AS projection
      INNER JOIN @Incoming AS incoming ON incoming.row_number = projection.row_number
      OUTER APPLY
      (
        SELECT STUFF
        (
          (
            SELECT N' + ' + audience.[Name]
            FROM @Sources AS source
            INNER JOIN msu_sched.dbo.Audience AS audience ON audience.id = source.audience_id
            WHERE source.row_number = incoming.row_number
            ORDER BY audience.id
            FOR XML PATH(''), TYPE
          ).value('.', 'nvarchar(max)'),
          1, 3, N''
        ) AS source_name
      ) AS sourceNames
      WHERE NOT EXISTS
      (
        SELECT 1 FROM msu_sched.dbo.Audience AS existing WITH (UPDLOCK, HOLDLOCK)
        WHERE existing.[Code] = projection.audience_code
      );

      IF EXISTS
      (
        SELECT 1
        FROM #Projection AS projection
        LEFT JOIN msu_sched.dbo.Audience AS audience
          ON audience.[Code] = projection.audience_code
         AND audience.source_system = N'plan_load_split'
        WHERE audience.id IS NULL
      )
      BEGIN
        RAISERROR(N'Код технического состава уже занят другим объектом.', 16, 1);
        RETURN;
      END;

      UPDATE audience
      SET expected_count = projection.student_count,
          scope_type = N'timetable',
          timetable_id = @timetable_id,
          is_active = 1,
          updated_at = SYSDATETIME()
      FROM msu_sched.dbo.Audience AS audience
      INNER JOIN #Projection AS projection ON projection.audience_code = audience.[Code]
      WHERE audience.source_system = N'plan_load_split';

      DELETE member
      FROM msu_sched.dbo.AudienceMember AS member
      INNER JOIN msu_sched.dbo.Audience AS audience
        ON audience.id = member.audience_id
       AND audience.source_system = N'plan_load_split'
      INNER JOIN #Projection AS projection ON projection.audience_code = audience.[Code]
      WHERE NOT EXISTS
      (
        SELECT 1 FROM #Intersection AS intersectionRow
        WHERE intersectionRow.row_number = projection.row_number
          AND intersectionRow.student_id = member.student_id
      );

      INSERT INTO msu_sched.dbo.AudienceMember (audience_id, student_id, membership_type)
      SELECT audience.id, intersectionRow.student_id, N'plan_load_split'
      FROM #Projection AS projection
      INNER JOIN msu_sched.dbo.Audience AS audience
        ON audience.[Code] = projection.audience_code
       AND audience.source_system = N'plan_load_split'
      INNER JOIN #Intersection AS intersectionRow ON intersectionRow.row_number = projection.row_number
      WHERE NOT EXISTS
      (
        SELECT 1 FROM msu_sched.dbo.AudienceMember AS existing
        WHERE existing.audience_id = audience.id
          AND existing.student_id = intersectionRow.student_id
      );

      SELECT
        incoming.row_number,
        CASE
          WHEN EXISTS (SELECT 1 FROM @Sources AS source WHERE source.row_number = incoming.row_number)
            THEN projectionAudience.id
          ELSE incoming.explicit_audience_id
        END AS resolved_audience_id,
        CASE WHEN projection.row_number IS NULL THEN 0 ELSE projection.student_count END AS intersection_count,
        (SELECT COUNT(*) FROM #TargetStudents AS target WHERE target.row_number = incoming.row_number) AS target_count
      FROM @Incoming AS incoming
      LEFT JOIN #Projection AS projection ON projection.row_number = incoming.row_number
      LEFT JOIN msu_sched.dbo.Audience AS projectionAudience
        ON projectionAudience.[Code] = projection.audience_code
       AND projectionAudience.source_system = N'plan_load_split'
      ORDER BY incoming.row_number;
    `)

  const resolvedByRow = new Map<number, number | null>()
  for (const row of result.recordset ?? []) {
    resolvedByRow.set(Number(row.row_number), positiveId(row.resolved_audience_id))
  }

  return input.planLoads.flatMap((load, rowNumber) => {
    const hasSource = (load.sourceAudienceIds ?? []).some((id) => positiveId(id) != null)
    const audienceId = hasSource ? (resolvedByRow.get(rowNumber) ?? null) : positiveId(load.audienceId)
    if (hasSource && audienceId == null && !load.preserveWithoutAudience) return []
    return [{ ...load, audienceId, sourceAudienceIds: undefined }]
  })
}
